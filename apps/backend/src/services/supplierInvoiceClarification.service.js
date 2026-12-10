'use strict';

const db = require('../../models');
const ledger = require('./supplierPaymentLedger.service');
const commands = require('./supplierFinanceLedgerCommands.service');
const financeRead = require('./financeRead.service');
const { fail, recordId } = require('./financeValues');

const HOUR = 60 * 60 * 1000;
const SLA = 24 * HOUR;

function financeActor(req) {
  const user = req.user;
  if (!user?.roles?.some(role => role.code === 'FINANCE_OFFICER') ||
      !user.permissions?.some(permission => permission.code === 'supplier_invoices.verify') ||
      !user.association_id || String(user.association_id) !== String(req.accessScope?.associationId)) {
    fail('Finance invoice verification permission and association scope are required.', 403);
  }
  return { finance_user_id: recordId(user.id), supplier_user_id: null };
}

function supplierActor(req) {
  if (!req.supplierUser?.id || !req.supplierUser.supplier_organization_id) fail('Supplier scope is required.', 403);
  return { finance_user_id: null, supplier_user_id: recordId(req.supplierUser.id) };
}

function text(value, max, name) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail('Invalid ' + name + '.');
  return value.trim();
}

function key(req) {
  const value = req.get('Idempotency-Key');
  if (typeof value !== 'string' || !/^[!-~]{1,128}$/.test(value)) fail('An Idempotency-Key header is required.');
  return value;
}

function fields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(field => !allowed.includes(field))) fail('Unexpected clarification fields.');
}

function lineInputs(lines, create) {
  if (!Array.isArray(lines) || !lines.length) fail('Specify at least one disputed line.');
  const parsed = lines.map(line => {
    fields(line, create ? ['invoice_item_id', 'amount_cents', 'reason', 'evidence_ref'] : ['invoice_item_id', 'amount_cents']);
    if (typeof line.amount_cents !== 'string') fail('Amount must be a positive integer-cent string.');
    return {
      invoice_item_id: recordId(line.invoice_item_id), amount_cents: recordId(line.amount_cents),
      ...(create && { reason: text(line.reason, 64, 'reason'), evidence_ref: text(line.evidence_ref, 255, 'evidence reference') })
    };
  });
  if (new Set(parsed.map(line => line.invoice_item_id)).size !== parsed.length) fail('Duplicate invoice line.');
  return parsed.sort((a, b) => BigInt(a.invoice_item_id) < BigInt(b.invoice_item_id) ? -1 : 1);
}

function transaction(work, readOnly = false) {
  const isolation = db.Sequelize.Transaction.ISOLATION_LEVELS;
  return db.sequelize.transaction({
    isolationLevel: readOnly ? isolation.REPEATABLE_READ : isolation.READ_COMMITTED,
    ...(readOnly && { readOnly: true })
  }, work);
}

async function supplierInvoice(req, invoiceId, tx, lock) {
  const where = { id: invoiceId, supplier_organization_id: recordId(req.supplierUser.supplier_organization_id) };
  if (lock) {
    // Serialize all case mutations on the same ledger version before locking
    // the invoice or case. Finance additionally takes the ledger line and PO locks.
    const own = await db.SupplierInvoices.findOne({ where, transaction: tx });
    if (!own) fail('Invoice not found.', 404);
  }
  const version = await db.SupplierInvoiceLedgerVersions.findOne({
    where: { invoice_id: invoiceId }, transaction: tx, ...(lock && { lock })
  });
  const invoice = await db.SupplierInvoices.findOne({ where, transaction: tx, ...(lock && { lock }) });
  if (!invoice) fail('Invoice not found.', 404);
  if (!version || String(version.invoice_id) !== invoiceId) fail('Invoice is not enrolled in the Finance ledger.', 409);
  return invoice;
}

function current(invoice) {
  if (Number(invoice.is_current) !== 1 || invoice.invoice_status !== 'SUBMITTED' ||
      invoice.verified_total != null || invoice.verified_by != null || invoice.verified_at != null) {
    fail('Invoice version is not eligible for active clarification.', 409);
  }
}

async function audit(id, actor, action, data, tx) {
  await db.AuditLogs.create({
    action, entity_type: 'supplier_invoice_clarification', entity_id: id, user_id: actor.finance_user_id,
    new_values: JSON.stringify({ ...data, supplier_user_id: actor.supplier_user_id })
  }, { transaction: tx });
}

async function create(req) {
  const actor = financeActor(req);
  const invoiceId = recordId(req.params.invoiceId);
  const body = req.body;
  fields(body, ['lines']);
  const lines = lineInputs(body.lines, true);
  const rawKey = key(req);
  const createKey = ledger.hashRequest(rawKey);
  const hash = ledger.hashRequest({ actor, key: rawKey, lines });
  return transaction(async tx => {
    const locked = await commands.lockClarificationInvoice(req, invoiceId, tx);
    const prior = await db.SupplierInvoiceClarifications.findOne({
      where: { invoice_id: invoiceId, create_key: createKey }, transaction: tx
    });
    if (prior) {
      if (prior.request_hash !== hash) fail('Idempotency key already used with different clarification details.', 409);
      return { id: String(prior.id), invoice_id: invoiceId };
    }
    current(locked.invoice);
    const row = await db.SupplierInvoiceClarifications.create({
      invoice_id: invoiceId, created_by: actor.finance_user_id,
      create_key: createKey, request_hash: hash, created_at: new Date()
    }, { transaction: tx });
    const id = recordId(row.id);
    for (const line of lines) {
      const matching = await db.SupplierInvoiceClarificationLines.findAll({
        where: {
          invoice_item_id: line.invoice_item_id, amount_cents: line.amount_cents,
          reason: line.reason, evidence_ref: line.evidence_ref
        }, transaction: tx
      });
      if (matching.some(entry => BigInt(entry.resolved_cents) < BigInt(entry.amount_cents))) {
        fail('A matching active dispute already exists for this invoice line.', 409);
      }
      const hold = await commands.applyClarificationReview(req, {
        operation: 'PLACE_HOLD', idempotencyKey: id + ':' + line.invoice_item_id,
        invoiceId, invoiceItemId: line.invoice_item_id, amountCents: line.amount_cents,
        reason: line.reason, evidenceRef: line.evidence_ref
      }, locked, tx);
      await db.SupplierInvoiceClarificationLines.create({
        clarification_id: id, ...line, hold_event_id: hold.eventId, resolved_cents: '0'
      }, { transaction: tx });
    }
    await audit(id, actor, 'SUPPLIER_CLARIFICATION_CREATED', { invoice_id: invoiceId, lines }, tx);
    return { id, invoice_id: invoiceId };
  });
}

async function caseFor(req, tx, supplier) {
  const invoiceId = recordId(req.params.invoiceId);
  const id = recordId(req.params.clarificationId);
  const lock = tx.LOCK.UPDATE;
  const locked = supplier ? { invoice: await supplierInvoice(req, invoiceId, tx, lock) }
    : await commands.lockClarificationInvoice(req, invoiceId, tx);
  const row = await db.SupplierInvoiceClarifications.findOne({
    where: { id, invoice_id: invoiceId }, transaction: tx, lock
  });
  if (!row) fail('Clarification not found.', 404);
  return { id, invoiceId, row, locked };
}

async function sendRecord(id, tx) {
  return db.SupplierInvoiceClarificationOutbox.findOne({
    where: { clarification_id: id, event_type: 'SEND' }, transaction: tx
  });
}

function active(state) {
  current(state.locked.invoice);
  if (state.row.closed_at) fail('Clarification is closed.', 409);
}

async function send(req) {
  const actor = financeActor(req);
  fields(req.body ?? {}, []);
  return transaction(async tx => {
    const state = await caseFor(req, tx, false);
    const existing = await sendRecord(state.id, tx);
    if (existing) return sendStatus(existing);
    active(state);
    const delivery = await db.SupplierInvoiceClarificationOutbox.create({
      clarification_id: state.id, event_type: 'SEND', created_at: new Date()
    }, { transaction: tx });
    await audit(state.id, actor, 'SUPPLIER_CLARIFICATION_QUEUED', { delivery_id: String(delivery.id) }, tx);
    return sendStatus(delivery);
  });
}

function sendStatus(delivery) {
  return {
    delivery_id: String(delivery.id), state: delivery.acknowledged_at ? 'SENT' : 'AWAITING_ACKNOWLEDGEMENT',
    sent_at: delivery.acknowledged_at ?? null, due_at: delivery.due_at ?? null,
    acknowledged_by_supplier_user_id: delivery.acknowledged_by_supplier_user_id ?? null
  };
}

async function acknowledge(req) {
  const actor = supplierActor(req);
  fields(req.body ?? {}, []);
  return transaction(async tx => {
    const state = await caseFor(req, tx, true);
    const delivery = await sendRecord(state.id, tx);
    if (!delivery) fail('Clarification delivery not found.', 404);
    if (delivery.acknowledged_at) return sendStatus(delivery);
    active(state);
    const now = new Date();
    await delivery.update({
      acknowledged_at: now, acknowledged_by_supplier_user_id: actor.supplier_user_id,
      due_at: new Date(now.getTime() + SLA)
    }, { transaction: tx });
    const result = sendStatus(delivery);
    await audit(state.id, actor, 'SUPPLIER_CLARIFICATION_ACKNOWLEDGED', result, tx);
    return result;
  });
}

async function actionHistory(id, tx) {
  return db.SupplierInvoiceClarificationActions.findAll({
    where: { clarification_id: id }, order: [['id', 'ASC']], transaction: tx
  });
}

function responseState(actions) {
  const response = actions.filter(action => action.action_type === 'RESPONSE').at(-1);
  const decision = response && actions.filter(action => action.action_type === 'RESOLUTION' &&
    String(action.response_id) === String(response.id)).at(-1);
  return { response, decision: decision?.result.decision };
}

async function withAction(req, actionType, actor, supplier, payload, operation) {
  const rawKey = key(req);
  const actionKey = ledger.hashRequest(rawKey);
  const hash = ledger.hashRequest({ actor, key: rawKey, payload });
  return transaction(async tx => {
    const state = await caseFor(req, tx, supplier);
    const actions = await actionHistory(state.id, tx);
    const prior = actions.find(action => action.action_type === actionType && action.action_key === actionKey);
    if (prior) {
      if (prior.request_hash !== hash) fail('Idempotency key already used with different action details.', 409);
      return { id: String(prior.id), ...prior.result };
    }
    active(state);
    const sent = await sendRecord(state.id, tx);
    if (!sent?.acknowledged_at) fail('Clarification delivery has not been acknowledged.', 409);
    const result = await operation(state, actions, tx);
    const action = await db.SupplierInvoiceClarificationActions.create({
      clarification_id: state.id, action_type: actionType, action_key: actionKey,
      request_hash: hash, ...actor, response_id: payload.response_id ?? null, result, created_at: new Date()
    }, { transaction: tx });
    const reply = { id: String(action.id), ...result };
    await audit(state.id, actor, 'SUPPLIER_CLARIFICATION_' + actionType, reply, tx);
    return reply;
  });
}

async function respond(req) {
  const actor = supplierActor(req);
  fields(req.body, ['explanation', 'evidence_ref', 'corrected_invoice_supplied']);
  if (req.body.corrected_invoice_supplied === true) fail('Corrected invoice submission is unavailable for this workflow.', 409);
  if (req.body.corrected_invoice_supplied !== undefined && req.body.corrected_invoice_supplied !== false) {
    fail('Invalid corrected invoice indicator.');
  }
  const payload = {
    explanation: text(req.body.explanation, 4000, 'explanation'),
    evidence_ref: text(req.body.evidence_ref, 255, 'evidence reference'), corrected_invoice_supplied: false
  };
  return withAction(req, 'RESPONSE', actor, true, payload, async (_state, actions) => {
    const latest = responseState(actions);
    if (latest.response && latest.decision !== 'REJECT') {
      fail(latest.decision === 'REQUIRE_CORRECTION' ? 'Finance requires a corrected invoice.' : 'A Supplier response already exists.', 409);
    }
    return payload;
  });
}

async function resolve(req) {
  const actor = financeActor(req);
  fields(req.body, ['response_id', 'decision', 'reason', 'evidence_ref', 'lines']);
  const { decision } = req.body;
  if (!['ACCEPT', 'REJECT', 'REQUIRE_CORRECTION'].includes(decision)) fail('Invalid Finance decision.');
  if (decision !== 'ACCEPT' && req.body.lines !== undefined) fail('Only acceptance may resolve amounts.');
  const payload = {
    response_id: recordId(req.body.response_id), decision,
    reason: text(req.body.reason, 64, 'reason'), evidence_ref: text(req.body.evidence_ref, 255, 'evidence reference'),
    lines: decision === 'ACCEPT' ? lineInputs(req.body.lines, false) : []
  };
  return withAction(req, 'RESOLUTION', actor, false, payload, async (state, actions, tx) => {
    const latest = responseState(actions);
    if (!latest.response || String(latest.response.id) !== payload.response_id ||
        ['REJECT', 'REQUIRE_CORRECTION'].includes(latest.decision) ||
        (latest.decision === 'ACCEPT' && decision !== 'ACCEPT')) {
      fail('A currently reviewable Supplier response is required.', 409);
    }
    if (decision !== 'ACCEPT') return { ...payload, closed: false };
    const held = await db.SupplierInvoiceClarificationLines.findAll({
      where: { clarification_id: state.id }, order: [['invoice_item_id', 'ASC']], transaction: tx, lock: tx.LOCK.UPDATE
    });
    const resolved = [];
    for (const portion of payload.lines) {
      const entry = held.find(line => String(line.invoice_item_id) === portion.invoice_item_id);
      const total = entry && BigInt(entry.resolved_cents) + BigInt(portion.amount_cents);
      if (!entry || total > BigInt(entry.amount_cents)) fail('Amount exceeds the unresolved dispute.', 409);
      const result = await commands.applyClarificationReview(req, {
        operation: 'RESOLVE_HOLD',
        idempotencyKey: ledger.hashRequest({ id: state.id, actionKey: key(req), line: portion.invoice_item_id }),
        invoiceId: state.invoiceId, invoiceItemId: portion.invoice_item_id, amountCents: portion.amount_cents,
        holdEventId: recordId(entry.hold_event_id), reason: payload.reason, evidenceRef: payload.evidence_ref
      }, state.locked, tx);
      await entry.update({ resolved_cents: total.toString() }, { transaction: tx });
      resolved.push({ ...portion, event_id: result.eventId });
    }
    const closed = held.every(line => BigInt(line.resolved_cents) === BigInt(line.amount_cents));
    if (closed) await state.row.update({ closed_at: new Date() }, { transaction: tx });
    return { ...payload, lines: resolved, closed };
  });
}

function overdueStatus(row, invoice, delivery, actions, now) {
  if (row.closed_at || Number(invoice.is_current) !== 1 || invoice.invoice_status !== 'SUBMITTED' ||
      invoice.verified_total != null || invoice.verified_at != null || invoice.verified_by != null) return 'INACTIVE';
  if (!delivery?.acknowledged_at) return 'AWAITING_ACKNOWLEDGEMENT';
  const sentAt = new Date(delivery.acknowledged_at).getTime();
  const dueAt = new Date(delivery.due_at).getTime();
  if (!Number.isFinite(sentAt) || dueAt !== sentAt + SLA) fail('Clarification delivery timestamps are inconsistent.', 409);
  const latest = responseState(actions);
  if (latest.decision === 'ACCEPT') return 'FINANCE_RESOLUTION_PENDING';
  if (now.getTime() >= dueAt) return 'OVERDUE';
  return latest.response && !latest.decision ? 'FINANCE_REVIEW_PENDING' : 'AWAITING_RESPONSE';
}

async function processOverdue(req) {
  const actor = financeActor(req);
  fields(req.body ?? {}, []);
  return transaction(async tx => {
    const state = await caseFor(req, tx, false);
    const delivery = await sendRecord(state.id, tx);
    const actions = await actionHistory(state.id, tx);
    const now = new Date();
    const status = overdueStatus(state.row, state.locked.invoice, delivery, actions, now);
    const queued = [];
    if (status === 'OVERDUE') {
      for (const eventType of ['REMINDER', 'ESCALATION']) {
        const where = { clarification_id: state.id, event_type: eventType };
        if (await db.SupplierInvoiceClarificationOutbox.findOne({ where, transaction: tx })) continue;
        await db.SupplierInvoiceClarificationOutbox.create({
          ...where, created_at: now, due_at: delivery.due_at
        }, { transaction: tx });
        queued.push(eventType);
      }
      if (queued.length) await audit(state.id, actor, 'SUPPLIER_CLARIFICATION_OVERDUE', { queued }, tx);
    }
    return { status, queued };
  });
}

async function list(req, supplier) {
  if (supplier) supplierActor(req);
  else financeActor(req);
  const invoiceId = recordId(req.params.invoiceId);
  return transaction(async tx => {
    let invoice;
    if (supplier) invoice = await supplierInvoice(req, invoiceId, tx);
    else {
      invoice = await db.SupplierInvoices.findByPk(invoiceId, { transaction: tx });
      if (!invoice) fail('Invoice not found.', 404);
      const order = await financeRead.getScopedOrder({
        params: { purchaseOrderId: recordId(invoice.purchase_order_id) }, accessScope: req.accessScope
      }, tx);
      if (String(order.supplier_organization_id) !== String(invoice.supplier_organization_id)) fail('Invoice not found.', 404);
      if (!await db.SupplierInvoiceLedgerVersions.findOne({ where: { invoice_id: invoiceId }, transaction: tx })) {
        fail('Invoice is not enrolled in the Finance ledger.', 409);
      }
    }
    const rows = await db.SupplierInvoiceClarifications.findAll({
      where: { invoice_id: invoiceId }, order: [['id', 'ASC']], transaction: tx
    });
    const result = [];
    const now = new Date();
    for (const row of rows) {
      const id = recordId(row.id);
      const delivery = await sendRecord(id, tx);
      if (supplier && !delivery) continue;
      const lines = await db.SupplierInvoiceClarificationLines.findAll({
        where: { clarification_id: id }, order: [['invoice_item_id', 'ASC']], transaction: tx
      });
      const actions = await actionHistory(id, tx);
      const outbox = supplier ? null : await db.SupplierInvoiceClarificationOutbox.findAll({
        where: { clarification_id: id }, order: [['id', 'ASC']], transaction: tx
      });
      result.push({
        id, invoice_id: invoiceId, created_at: row.created_at, closed_at: row.closed_at ?? null,
        delivery: delivery ? sendStatus(delivery) : null,
        status: overdueStatus(row, invoice, delivery, actions, now),
        ...(!supplier && { outbox: outbox.map(event => ({
          type: event.event_type, queued_at: event.created_at, acknowledged_at: event.acknowledged_at ?? null
        })) }),
        lines: lines.map(line => ({
          invoice_item_id: String(line.invoice_item_id), amount_cents: String(line.amount_cents),
          unresolved_cents: String(BigInt(line.amount_cents) - BigInt(line.resolved_cents)),
          reason: line.reason, evidence_ref: line.evidence_ref
        })),
        actions: actions.map(action => ({
          id: String(action.id), type: action.action_type, response_id: action.response_id,
          created_at: action.created_at, ...action.result
        }))
      });
    }
    return result;
  }, true);
}

module.exports = {
  create, send, acknowledge, respond, resolve, processOverdue,
  listFinance: req => list(req, false), listSupplier: req => list(req, true)
};

