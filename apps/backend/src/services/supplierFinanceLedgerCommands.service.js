'use strict';

const db = require('../../models');
const ledger = require('./supplierPaymentLedger.service');
const { fail, recordId, quantity } = require('./financeValues');
const financeRead = require('./financeRead.service');
const supplierOperations = require('./supplierOperations.service');
const payments = require('./supplierFinanceLedgerPayments.service');

const reviewEvents = new Set(['AUTHORIZE', 'PLACE_HOLD', 'RESOLVE_HOLD']);
const auditActions = {
  AUTHORIZE: 'SUPPLIER_LEDGER_AUTHORIZED',
  PLACE_HOLD: 'SUPPLIER_LEDGER_HOLD_PLACED',
  RESOLVE_HOLD: 'SUPPLIER_LEDGER_HOLD_RESOLVED',
  RESERVE: 'SUPPLIER_LEDGER_RESERVED',
  VERIFY: 'SUPPLIER_LEDGER_VERIFIED',
  CANCEL_PENDING: 'SUPPLIER_LEDGER_PENDING_CANCELLED',
  REVERSE: 'SUPPLIER_LEDGER_REVERSED',
  RELEASE_VERIFIED: 'SUPPLIER_LEDGER_VERIFIED_RELEASED'
};
const projectionFields = [
  'authorized_cents', 'held_cents', 'active_pending_cents', 'active_verified_cents',
  'verified_gross_cents', 'reversed_cents', 'last_event_id', 'projection_version'
];

function financeContext(context, operation) {
  const permission = payments.PAYMENT_OPERATIONS.includes(operation)
    ? 'supplier_payments.manage' : 'supplier_invoices.verify';
  const { user, accessScope } = context || {};
  if (!user?.roles?.some(role => role.code === 'FINANCE_OFFICER') ||
      !user.permissions?.some(grant => grant.code === permission) ||
      !user.association_id || !accessScope?.associationId ||
      String(user.association_id) !== String(accessScope.associationId)) {
    fail('Finance operation permission and association scope are required.', 403);
  }
  return { actorId: recordId(user.id), associationId: recordId(accessScope.associationId) };
}

function requiredText(value, limit, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
    fail('Invalid ' + label + '.');
  }
  return value.trim();
}

function parseCommand(input) {
  const operation = input?.operation;
  if (!reviewEvents.has(operation) && !payments.PAYMENT_OPERATIONS.includes(operation)) {
    fail('Finance ledger command is disabled.', 400);
  }
  const allowed = ['operation', 'idempotencyKey', 'invoiceId', 'invoiceItemId',
    'amountCents', 'reason', 'evidenceRef', ...payments.paymentFields(operation)];
  if (operation === 'RESOLVE_HOLD') allowed.push('holdEventId');
  if (Object.keys(input).some(key => !allowed.includes(key))) fail('Unexpected command fields.');
  if (typeof input.idempotencyKey !== 'string' || !/^[!-~]{1,128}$/.test(input.idempotencyKey)) {
    fail('Invalid idempotency key.');
  }
  if (typeof input.amountCents !== 'string') fail('Amount must be a positive integer-cent string.');
  const amountCents = recordId(input.amountCents);
  return {
    operation, idempotencyKey: input.idempotencyKey,
    invoiceId: recordId(input.invoiceId), invoiceItemId: recordId(input.invoiceItemId),
    amountCents, reason: requiredText(input.reason, 64, 'Finance reason'),
    evidenceRef: operation === 'AUTHORIZE'
      ? recordId(input.evidenceRef)
      : requiredText(input.evidenceRef, 255, 'evidence reference'),
    holdEventId: operation === 'RESOLVE_HOLD' ? recordId(input.holdEventId) : null,
    ...payments.parsePaymentFields(input, amountCents)
  };
}

function transaction(work) {
  return db.sequelize.transaction({
    isolationLevel: db.Sequelize.Transaction.ISOLATION_LEVELS.READ_COMMITTED
  }, work);
}

async function lockInvoice(command, associationId, tx) {
  // Command key -> ledger version -> line projections by item ID -> PO -> invoice.
  // Legacy invoice paths take the PO before invoice rows and never take ledger locks.
  const lock = tx.LOCK.UPDATE;
  const version = await db.SupplierInvoiceLedgerVersions.findOne({
    where: { invoice_id: command.invoiceId }, transaction: tx, lock
  });
  if (!version || String(version.invoice_id) !== command.invoiceId) {
    fail('Invoice is not enrolled in the Finance ledger.', 409);
  }
  const projections = await db.SupplierInvoiceLineLedgerBalances.findAll({
    where: { invoice_id: command.invoiceId }, order: [['invoice_item_id', 'ASC']],
    transaction: tx, lock
  });
  const candidate = await db.SupplierInvoices.findByPk(command.invoiceId, { transaction: tx });
  if (!candidate) fail('Invoice not found.', 404);
  const poId = recordId(candidate.purchase_order_id);
  const scopedRequest = { params: { purchaseOrderId: poId }, accessScope: { associationId } };
  await financeRead.getScopedOrder(scopedRequest, tx);
  const order = await db.PurchaseOrders.findByPk(poId, { transaction: tx, lock });
  const invoice = await db.SupplierInvoices.findByPk(command.invoiceId, { transaction: tx, lock });
  const scopedOrder = await financeRead.getScopedOrder(scopedRequest, tx);
  if (!order || !invoice || String(invoice.id) !== command.invoiceId ||
      String(invoice.purchase_order_id) !== poId || String(order.id) !== poId || String(scopedOrder.id) !== poId ||
      String(order.supplier_organization_id) !== String(invoice.supplier_organization_id) ||
      String(scopedOrder.supplier_organization_id) !== String(invoice.supplier_organization_id)) {
    fail('Invoice not found.', 404);
  }
  return { invoice, order, projections };
}

function replayResult(row, actorId, payload) {
  if (String(row.actor_user_id) !== actorId) fail('Idempotency key belongs to another Finance actor.', 409);
  const replay = ledger.resolveReplay(row, payload);
  if (replay.result == null || replay.result.eventId == null) fail('Stored command result is incomplete.', 409);
  return replay.result;
}

function replayProjection(input, history, projections) {
  try {
    const result = ledger.rebuildProjection(input, history);
    ledger.assertProjectionParity(result, projections);
    return result;
  } catch (error) {
    fail('Finance ledger projection is inconsistent: ' + error.message, 409);
  }
}

async function verifyAuthorizationEvidence(command, invoice, line, tx) {
  // The reference is the existing submission/replacement audit row. Validate its
  // line snapshot and recheck receipt capacity under the already-held PO lock.
  const audit = await db.AuditLogs.findByPk(command.evidenceRef, { transaction: tx });
  let snapshot;
  try { snapshot = JSON.parse(audit?.new_values); } catch { /* An invalid snapshot is rejected below. */ }
  const poItemId = String(line.purchase_order_item_id);
  const matchingLines = Array.isArray(snapshot?.lines) ? snapshot.lines.filter(
    item => String(item.purchase_order_item_id) === poItemId
  ) : [];
  const [reviewed] = matchingLines;
  if (!audit || !['SUPPLIER_INVOICE_SUBMITTED', 'SUPPLIER_INVOICE_REPLACED'].includes(audit.action) ||
      audit.entity_type !== 'supplier_invoice' || String(audit.entity_id) !== command.invoiceId ||
      String(snapshot?.purchaseOrderId) !== String(invoice.purchase_order_id) ||
      String(snapshot?.supplierId) !== String(invoice.supplier_organization_id) ||
      snapshot?.header?.invoice_number !== invoice.invoice_number ||
      matchingLines.length !== 1 || String(reviewed.line_total) !== String(line.line_total) ||
      String(reviewed.unit_price) !== String(line.unit_price) ||
      String(reviewed.invoiced_quantity) !== String(line.invoiced_quantity)) {
    fail('Authorization evidence does not match the recorded invoice line.', 409);
  }

  const capacity = await supplierOperations.invoiceCapacity(String(invoice.purchase_order_id), String(invoice.supplier_organization_id), tx);
  const eligible = capacity.find(item => String(item.purchase_order_item_id) === poItemId);
  // Remaining capacity is clamped to zero by the legacy helper. Read gross usage
  // for this PO item so exhausted capacity can be distinguished from overbooking.
  const used = await db.SupplierInvoiceItems.findAll({
    where: { purchase_order_item_id: poItemId },
    include: [{
      model: db.SupplierInvoices, required: true,
      where: {
        purchase_order_id: invoice.purchase_order_id, supplier_organization_id: invoice.supplier_organization_id,
        is_current: true, invoice_status: { [db.Sequelize.Op.ne]: 'REJECTED' }
      }
    }],
    transaction: tx
  });
  const currentLine = used.some(item => String(item.id) === command.invoiceItemId &&
    String(item.supplier_invoice_id) === command.invoiceId);
  if (!eligible || !currentLine || String(eligible.unit_price) !== String(line.unit_price) ||
      used.reduce((total, item) => total + quantity(String(item.invoiced_quantity)), 0n) >
      quantity(String(eligible.eligible_quantity))) {
    fail('Authorization requires current approved receipt capacity and the issued PO rate.', 409);
  }
}

async function loadLedger(command, { invoice, projections }, tx) {
  const lines = await db.SupplierInvoiceItems.findAll({
    where: { supplier_invoice_id: command.invoiceId }, order: [['id', 'ASC']], transaction: tx
  });
  const line = lines.find(item => String(item.id) === command.invoiceItemId);
  if (!line) fail('Invoice line not found.', 404);
  const history = await db.SupplierPaymentLedgerEvents.findAll({
    where: { invoice_id: command.invoiceId }, order: [['id', 'ASC']], transaction: tx
  });
  const paymentHistory = await payments.loadPaymentHistory(invoice, history, tx);
  const input = {
    ...payments.replayReferences(paymentHistory),
    invoiceId: command.invoiceId,
    lines: lines.map(row => ({
      id: row.id, supplier_invoice_id: row.supplier_invoice_id,
      line_total_cents: ledger.parseMoney(String(row.line_total))
    }))
  };
  const before = replayProjection(input, history, projections)
    .find(row => row.invoice_item_id === command.invoiceItemId);
  return { line, history, paymentHistory, input, before };
}

async function replayCommand(row, command, actorId, associationId, payload, tx) {
  const result = replayResult(row, actorId, payload);
  const locked = await lockInvoice(command, associationId, tx);
  const { history } = await loadLedger(command, locked, tx);
  const events = history.filter(event => String(event.command_id) === String(row.id));
  const [event] = events;
  if (events.length !== 1 || Number(event.event_ordinal) !== 0 ||
      String(event.id) !== String(result.eventId) || String(row.id) !== String(result.commandId) ||
      result.operation !== command.operation || result.invoiceId !== command.invoiceId ||
      result.invoiceItemId !== command.invoiceItemId || event.event_type !== command.operation ||
      String(event.actor_user_id) !== actorId || String(event.invoice_item_id) !== command.invoiceItemId ||
      String(event.amount_cents) !== command.amountCents || event.reason_code !== command.reason ||
      event.evidence_ref !== command.evidenceRef) {
    fail('Stored command result does not match its ledger event.', 409);
  }
  return result;
}

async function appendCommand(command, actorId, claim, locked, tx) {
  const { invoice, order, projections } = locked;
  if (order.status !== 'ISSUED' || Number(invoice.is_current) !== 1 ||
      invoice.invoice_status !== 'SUBMITTED' || invoice.verified_total != null ||
      invoice.verified_at != null || invoice.verified_by != null) {
    fail('Invoice is not eligible for ledger-only Finance commands.', 409);
  }
  const { line, history, paymentHistory, input, before } = await loadLedger(command, locked, tx);
  if (['AUTHORIZE', 'PLACE_HOLD'].includes(command.operation) && BigInt(command.amountCents) > before.unreviewed_cents) {
    fail('Amount exceeds unreviewed invoice line cents.', 409);
  }
  if (command.operation === 'RESOLVE_HOLD') {
    const hold = history.find(event => String(event.id) === command.holdEventId &&
      event.event_type === 'PLACE_HOLD' && String(event.invoice_item_id) === command.invoiceItemId);
    const resolved = history.filter(event => event.event_type === 'RESOLVE_HOLD' &&
      String(event.causal_event_id) === command.holdEventId)
      .reduce((total, event) => total + BigInt(event.amount_cents), 0n);
    if (!hold || resolved + BigInt(command.amountCents) > BigInt(hold.amount_cents)) {
      fail('Resolution exceeds the unresolved hold on this invoice line.', 409);
    }
  }
  if (command.operation === 'AUTHORIZE') await verifyAuthorizationEvidence(command, invoice, line, tx);

  const payment = payments.PAYMENT_OPERATIONS.includes(command.operation)
    ? await payments.preparePaymentEvent(command, actorId, invoice, history, paymentHistory, before, tx)
    : null;
  const fields = {
    command_id: recordId(claim.id), event_ordinal: 0,
    invoice_id: command.invoiceId, invoice_item_id: command.invoiceItemId,
    event_type: command.operation, amount_cents: command.amountCents, actor_user_id: actorId,
    reason_code: command.reason, evidence_ref: command.evidenceRef,
    causal_event_id: command.holdEventId, occurred_at: new Date(), ...payment?.links
  };
  const event = await db.SupplierPaymentLedgerEvents.create(fields, { transaction: tx });
  const eventId = recordId(event.id);
  const after = ledger.rebuildProjection({ ...input, ...payments.replayReferences(paymentHistory) },
    [...history, { ...fields, id: eventId }])
    .find(row => row.invoice_item_id === command.invoiceItemId);
  const changes = Object.fromEntries(projectionFields.map(key => [key, after[key]?.toString() ?? null]));
  const projection = projections.find(row => String(row.invoice_item_id) === command.invoiceItemId);
  await projection.update(changes, { transaction: tx });

  const result = {
    commandId: fields.command_id, eventId, operation: command.operation,
    invoiceId: command.invoiceId, invoiceItemId: command.invoiceItemId,
    authorizedCents: after.authorized_cents.toString(), heldCents: after.held_cents.toString(),
    unreviewedCents: after.unreviewed_cents.toString(), remainingCapacityCents: after.remaining_capacity_cents.toString(),
    ...(payment && {
      paymentId: payment.paymentId, allocationId: fields.allocation_id,
      activePendingCents: after.active_pending_cents.toString(),
      activeVerifiedCents: after.active_verified_cents.toString(), netRecordedCents: after.net_recorded_cents.toString()
    })
  };
  await db.AuditLogs.create({
    action: auditActions[command.operation], entity_type: 'supplier_invoice', entity_id: command.invoiceId,
    user_id: actorId,
    new_values: JSON.stringify({
      ...result, amountCents: command.amountCents, holdEventId: command.holdEventId,
      reason: command.reason, evidenceRef: command.evidenceRef,
      ...(payment && {
        paymentNumber: command.paymentNumber, reservationEventId: fields.reservation_event_id ?? eventId,
        reversalEventId: command.reversalEventId, reversalId: fields.reversal_id,
        evidenceReviewed: command.evidenceReviewed, notExternallyExecuted: command.notExternallyExecuted
      })
    })
  }, { transaction: tx });
  await claim.update({ result }, { transaction: tx });
  return result;
}

// Unmounted. The context must be the authenticated request context, never a request body.
async function executeFinanceCommand(context, input) {
  const { actorId, associationId } = financeContext(context, input?.operation);
  const command = parseCommand(input);
  const key = { association_id: associationId, operation: command.operation, idempotency_key: command.idempotencyKey };
  const payload = { ...command, actorId, associationId };
  let claimConflict;
  try {
    return await transaction(async tx => {
      const prior = await db.SupplierPaymentLedgerCommands.findOne({ where: key, transaction: tx });
      if (prior) return replayCommand(prior, command, actorId, associationId, payload, tx);
      let claim;
      try {
        // The JSON result is required. This placeholder is transaction-local until the final update.
        claim = await db.SupplierPaymentLedgerCommands.create({
          ...key, request_hash: ledger.hashRequest(payload), actor_user_id: actorId,
          result: {}, created_at: new Date()
        }, { transaction: tx });
      } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') claimConflict = error;
        throw error;
      }
      const locked = await lockInvoice(command, associationId, tx);
      return appendCommand(command, actorId, claim, locked, tx);
    });
  } catch (error) {
    if (error !== claimConflict) throw error;
    return transaction(async tx => {
      const winner = await db.SupplierPaymentLedgerCommands.findOne({ where: key, transaction: tx });
      if (!winner) throw error;
      return replayCommand(winner, command, actorId, associationId, payload, tx);
    });
  }
}

async function lockClarificationInvoice(context, invoiceId, tx) {
  const { associationId } = financeContext(context, 'PLACE_HOLD');
  return lockInvoice({ invoiceId: recordId(invoiceId) }, associationId, tx);
}

async function applyClarificationReview(context, input, locked, tx) {
  const { actorId, associationId } = financeContext(context, input?.operation);
  const command = parseCommand(input);
  if (!['PLACE_HOLD', 'RESOLVE_HOLD'].includes(command.operation) ||
      String(locked.invoice.id) !== command.invoiceId) fail('Invalid clarification ledger operation.');
  // The outer clarification transaction serializes the case and ledger version.
  // These internal claims use a distinct namespace from standalone Finance commands.
  const claim = await db.SupplierPaymentLedgerCommands.create({
    association_id: associationId, operation: 'CLARIFICATION_' + command.operation,
    idempotency_key: command.idempotencyKey,
    request_hash: ledger.hashRequest({ ...command, actorId, associationId }),
    actor_user_id: actorId, result: {}, created_at: new Date()
  }, { transaction: tx });
  return appendCommand(command, actorId, claim, locked, tx);
}

module.exports = { executeFinanceCommand, lockClarificationInvoice, applyClarificationReview };

