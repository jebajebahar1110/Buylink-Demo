'use strict';

const db = require('../../models');
const ledger = require('./supplierPaymentLedger.service');
const { fail, recordId, money } = require('./financeValues');

const PAYMENT_OPERATIONS = Object.freeze(['RESERVE', 'VERIFY', 'CANCEL_PENDING', 'REVERSE', 'RELEASE_VERIFIED']);
const methods = new Set(['BANK_TRANSFER', 'CHEQUE', 'CASH']);
const reserveFields = ['paymentNumber', 'paymentMethod', 'paymentDate'];
const transitionFields = ['paymentId', 'allocationId', 'reservationEventId', 'paymentNumber'];

function paymentFields(operation) {
  if (operation === 'RESERVE') return reserveFields;
  if (!PAYMENT_OPERATIONS.includes(operation)) return [];
  if (operation === 'VERIFY' || operation === 'REVERSE') return [...transitionFields, 'evidenceReviewed'];
  if (operation === 'CANCEL_PENDING') return [...transitionFields, 'notExternallyExecuted'];
  return [...transitionFields, 'reversalEventId'];
}

function parsePaymentFields(input, amountCents) {
  const { operation, paymentNumber } = input;
  if (!PAYMENT_OPERATIONS.includes(operation)) return {};
  if (typeof paymentNumber !== 'string' || !/^[A-Za-z0-9-]{1,60}$/.test(paymentNumber) ||
      paymentNumber.startsWith('TEST-ONLY-')) fail('Invalid payment reference.');
  money(ledger.formatMoney(amountCents)); // Existing payment and reversal DECIMAL(15, 2) range.
  if (operation === 'RESERVE') {
    const { paymentDate, paymentMethod } = input;
    if (!methods.has(paymentMethod) || typeof paymentDate !== 'string' ||
        !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(paymentDate) ||
        !Number.isFinite(Date.parse(paymentDate)) || new Date(paymentDate).toISOString().slice(0, 10) !== paymentDate) {
      fail('Invalid payment date or method.');
    }
    return { paymentNumber, paymentDate, paymentMethod };
  }
  const target = {
    paymentNumber, paymentId: recordId(input.paymentId), allocationId: recordId(input.allocationId),
    reservationEventId: recordId(input.reservationEventId)
  };
  if (operation === 'VERIFY' || operation === 'REVERSE') {
    if (input.evidenceReviewed !== true) fail('Confirm the Finance evidence was reviewed.');
    target.evidenceReviewed = true;
  } else if (operation === 'CANCEL_PENDING') {
    if (input.notExternallyExecuted !== true) fail('Finance must confirm the amount was not externally executed.');
    target.notExternallyExecuted = true;
  } else {
    target.reversalEventId = recordId(input.reversalEventId);
  }
  return target;
}

function paymentScope(payment, invoice) {
  return payment && String(payment.supplier_organization_id) === String(invoice.supplier_organization_id) &&
    payment.payment_status === 'PENDING' && payment.verified_at == null && payment.verified_by == null;
}

async function loadPaymentHistory(invoice, history, tx, { readOnly = false } = {}) {
  // The caller holds the ledger version, projections, PO and invoice. Acquire
  // all linked payments in ID order, then their allocations and reversal rows.
  const rows = await db.SupplierPaymentAllocations.findAll({
    where: { supplier_invoice_id: invoice.id }, transaction: tx
  });
  const paymentIds = [...new Set(rows.map(row => recordId(row.supplier_payment_transaction_id)))];
  const lock = readOnly ? {} : { lock: tx.LOCK.UPDATE };
  const payments = paymentIds.length ? await db.SupplierPaymentTransactions.findAll({
    where: { id: paymentIds }, order: [['id', 'ASC']], transaction: tx, ...lock
  }) : [];
  const allocations = paymentIds.length ? await db.SupplierPaymentAllocations.findAll({
    where: { supplier_payment_transaction_id: paymentIds }, order: [['id', 'ASC']], transaction: tx, ...lock
  }) : [];
  if (allocations.some(row => String(row.supplier_invoice_id) !== String(invoice.id))) {
    fail('Mixed-invoice or mixed-cohort payment is outside the ledger command scope.', 409);
  }

  const reservations = history.filter(event => event.event_type === 'RESERVE');
  const paymentById = new Map(payments.map(row => [String(row.id), row]));
  if (payments.length !== paymentIds.length || allocations.length !== rows.length ||
      allocations.length !== reservations.length || allocations.length !== payments.length ||
      allocations.some(row => {
        const payment = paymentById.get(String(row.supplier_payment_transaction_id));
        const matches = reservations.filter(event => String(event.allocation_id) === String(row.id));
        return !paymentScope(payment, invoice) || matches.length !== 1 ||
          !paymentIds.includes(String(row.supplier_payment_transaction_id)) ||
          String(matches[0].actor_user_id) !== String(payment.recorded_by) ||
          String(row.allocated_by) !== String(payment.recorded_by) ||
          ledger.parseMoney(String(payment.payment_amount)) !== ledger.parseMoney(String(row.allocated_amount)) ||
          BigInt(matches[0].amount_cents) !== ledger.parseMoney(String(row.allocated_amount));
      })) {
    fail('Existing payment allocations do not match ledger reservations.', 409);
  }

  const reversals = allocations.length ? await db.SupplierPaymentAllocationReversals.findAll({
    where: { supplier_payment_allocation_id: allocations.map(row => row.id) },
    order: [['id', 'ASC']], transaction: tx, ...lock
  }) : [];
  const reversed = history.filter(event => event.event_type === 'REVERSE');
  if (reversals.length !== reversed.length || reversals.some(row => {
    const matches = reversed.filter(event => String(event.reversal_id) === String(row.id));
    return matches.length !== 1 || String(matches[0].allocation_id) !== String(row.supplier_payment_allocation_id) ||
      String(matches[0].actor_user_id) !== String(row.reversed_by) ||
      matches[0].reason_code !== row.reversal_reason ||
      BigInt(matches[0].amount_cents) !== ledger.parseMoney(String(row.reversal_amount));
  })) fail('Existing reversal rows do not match ledger reversal events.', 409);

  return { allocations, reversals, paymentById };
}

function replayReferences({ allocations, reversals }) {
  return {
    allocations: allocations.map(row => ({
      id: row.id, supplier_invoice_id: row.supplier_invoice_id,
      allocated_cents: ledger.parseMoney(String(row.allocated_amount))
    })),
    reversals: reversals.map(row => ({
      id: row.id, supplier_payment_allocation_id: row.supplier_payment_allocation_id,
      reversal_cents: ledger.parseMoney(String(row.reversal_amount))
    }))
  };
}

async function reserve(command, actorId, invoice, paymentHistory, balance, tx) {
  if (BigInt(command.amountCents) > balance.remaining_capacity_cents) {
    fail('Reservation exceeds authorized available line capacity.', 409);
  }
  const amount = ledger.formatMoney(command.amountCents);
  const now = new Date();
  let payment;
  try {
    payment = await db.SupplierPaymentTransactions.create({
      supplier_organization_id: invoice.supplier_organization_id, payment_number: command.paymentNumber,
      payment_amount: amount, payment_method: command.paymentMethod, payment_date: new Date(command.paymentDate),
      payment_status: 'PENDING', recorded_by: actorId, created_at: now, updated_at: now
    }, { transaction: tx });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') fail('Payment reference already exists.', 409);
    throw error;
  }
  const allocation = await db.SupplierPaymentAllocations.create({
    supplier_payment_transaction_id: recordId(payment.id), supplier_invoice_id: command.invoiceId,
    allocated_amount: amount, allocation_date: now, allocated_by: actorId, created_at: now, updated_at: now
  }, { transaction: tx });
  paymentHistory.allocations.push(allocation);
  return {
    paymentId: recordId(payment.id),
    links: { allocation_id: recordId(allocation.id) }
  };
}

function getReservation(command, history, paymentHistory) {
  const payment = paymentHistory.paymentById.get(command.paymentId);
  const allocation = paymentHistory.allocations.find(row => String(row.id) === command.allocationId);
  const reservation = history.find(event => String(event.id) === command.reservationEventId);
  if (!payment || payment.payment_number !== command.paymentNumber || !allocation ||
      String(allocation.supplier_payment_transaction_id) !== command.paymentId ||
      !reservation || reservation.event_type !== 'RESERVE' ||
      String(reservation.allocation_id) !== command.allocationId ||
      String(reservation.invoice_item_id) !== command.invoiceItemId) {
    fail('Payment evidence or reservation does not match the invoice line.', 409);
  }
  return reservation;
}

async function preparePaymentEvent(command, actorId, invoice, history, paymentHistory, balance, tx) {
  if (command.operation === 'RESERVE') return reserve(command, actorId, invoice, paymentHistory, balance, tx);
  const reservation = getReservation(command, history, paymentHistory);
  const transitions = history.filter(event => String(event.reservation_event_id) === command.reservationEventId);
  if (transitions.some(event => event.event_type === command.operation &&
      event.evidence_ref === command.evidenceRef)) {
    fail('Finance evidence was already used for this reservation operation.', 409);
  }
  const sum = type => transitions.filter(event => event.event_type === type)
    .reduce((total, event) => total + BigInt(event.amount_cents), 0n);
  const verified = sum('VERIFY');
  const pending = BigInt(reservation.amount_cents) - verified - sum('CANCEL_PENDING');
  const amount = BigInt(command.amountCents);
  const links = { allocation_id: command.allocationId, reservation_event_id: command.reservationEventId };

  switch (command.operation) {
    case 'VERIFY':
      if (amount !== pending) fail('Reviewed payment amount must match the active pending reservation.', 409);
      // Verification is ledger state. Retaining the staging header prevents the
      // unchanged legacy Supplier publication path from publishing new-cohort evidence.
      break;
    case 'CANCEL_PENDING':
      if (amount > pending) fail('Cancellation exceeds the active pending reservation.', 409);
      break;
    case 'REVERSE': {
      if (amount > verified - sum('REVERSE')) fail('Reversal exceeds the unreversed verified reservation.', 409);
      const now = new Date();
      const reversal = await db.SupplierPaymentAllocationReversals.create({
        supplier_payment_allocation_id: command.allocationId, reversal_amount: ledger.formatMoney(amount),
        reversal_reason: command.reason, reversed_by: actorId, reversed_at: now, created_at: now, updated_at: now
      }, { transaction: tx });
      paymentHistory.reversals.push(reversal);
      links.reversal_id = recordId(reversal.id);
      break;
    }
    case 'RELEASE_VERIFIED': {
      const reversal = transitions.find(event => String(event.id) === command.reversalEventId && event.event_type === 'REVERSE');
      const released = transitions.filter(event => event.event_type === 'RELEASE_VERIFIED' &&
        String(event.causal_event_id) === command.reversalEventId)
        .reduce((total, event) => total + BigInt(event.amount_cents), 0n);
      if (!reversal || amount > BigInt(reversal.amount_cents) - released) {
        fail('Release requires matching unreleased reversal evidence.', 409);
      }
      links.causal_event_id = command.reversalEventId;
      break;
    }
  }
  return { paymentId: command.paymentId, links };
}

module.exports = { PAYMENT_OPERATIONS, paymentFields, parsePaymentFields, loadPaymentHistory, replayReferences, preparePaymentEvent };

