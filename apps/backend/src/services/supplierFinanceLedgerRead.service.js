'use strict';

const db = require('../../models');
const ledger = require('./supplierPaymentLedger.service');
const payments = require('./supplierFinanceLedgerPayments.service');
const { fail, format, recordId } = require('./financeValues');

async function findLedgerCohorts(invoices, transaction) {
  const ids = invoices.map(invoice => recordId(invoice.id));
  if (!ids.length) return new Map();
  const rows = await db.SupplierInvoiceLedgerVersions.findAll({
    where: { invoice_id: ids }, transaction
  });
  const cohorts = new Map();
  for (const row of rows) {
    const id = String(row.invoice_id);
    if (!ids.includes(id) || cohorts.has(id)) fail('Invoice ledger enrollment is inconsistent.', 409);
    cohorts.set(id, row);
  }
  return cohorts;
}

function summarize(history, balances) {
  const fields = {
    authorized_amount: 'authorized_cents',
    held_amount: 'held_cents',
    active_pending_reservations: 'active_pending_cents',
    active_verified_reservations: 'active_verified_cents',
    remaining_authorized_capacity: 'remaining_capacity_cents',
    gross_verified_amount: 'verified_gross_cents',
    effective_reversals: 'reversed_cents',
    net_recorded_verified_payment: 'net_recorded_cents'
  };
  const released = history.filter(event => event.event_type === 'RELEASE_VERIFIED')
    .reduce((amount, event) => amount + BigInt(event.amount_cents), 0n);
  const summary = Object.fromEntries(Object.entries(fields).map(([name, field]) =>
    [name, format(balances.reduce((amount, line) => amount + line[field], 0n), 2)]));
  return { ...summary, explicit_verified_releases: format(released, 2) };
}

// The invoice, membership and all evidence must be loaded in the same Finance
// read-only snapshot. An enrolled invoice never takes the legacy payment path.
async function readEnrolledLedger(invoice, membership, lines, transaction) {
  const invoiceId = recordId(invoice.id);
  if (!membership || String(membership.invoice_id) !== invoiceId) {
    fail('Invoice is not enrolled in the Finance ledger.', 409);
  }
  if (invoice.invoice_status !== 'SUBMITTED' || invoice.verified_total != null ||
      invoice.verified_by != null || invoice.verified_at != null) {
    fail('Enrolled invoice contains incompatible legacy verification state.', 409);
  }
  const [history, projections] = await Promise.all([
    db.SupplierPaymentLedgerEvents.findAll({
      where: { invoice_id: invoiceId }, order: [['id', 'ASC']], transaction
    }),
    db.SupplierInvoiceLineLedgerBalances.findAll({
      where: { invoice_id: invoiceId }, order: [['invoice_item_id', 'ASC']], transaction
    })
  ]);
  if (!lines.length || !history.length || !projections.length) {
    fail('Enrolled invoice has incomplete ledger evidence.', 409);
  }

  try {
    const paymentHistory = await payments.loadPaymentHistory(invoice, history, transaction, { readOnly: true });
    const balances = ledger.rebuildProjection({
      invoiceId,
      lines: lines.map(line => ({
        id: line.id, supplier_invoice_id: line.supplier_invoice_id,
        line_total_cents: ledger.parseMoney(String(line.line_total))
      })),
      ...payments.replayReferences(paymentHistory)
    }, history);
    ledger.assertProjectionParity(balances, projections);
    const summary = summarize(history, balances);
    return {
      ...summary,
      legacy_payment_recording_eligible: false,
      lines: balances.map(line => ({
        supplier_invoice_item_id: line.invoice_item_id,
        ...summarize(history.filter(event => String(event.invoice_item_id) === line.invoice_item_id), [line])
      }))
    };
  } catch (error) {
    if (error.statusCode || error.name?.startsWith('Sequelize')) throw error;
    fail('Enrolled invoice ledger is inconsistent.', 409);
  }
}

module.exports = { findLedgerCohorts, readEnrolledLedger };

