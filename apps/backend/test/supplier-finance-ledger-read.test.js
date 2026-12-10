'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const ledger = require('../src/services/supplierPaymentLedger.service');
const { readEnrolledLedger } = require('../src/services/supplierFinanceLedgerRead.service');
const { compareInvoice } = require('../src/services/financeComparison.service');
const { listInvoices } = require('../src/services/financeRead.service');
const { recordPayment } = require('../src/services/supplierFinanceWorkflow.service');
const operations = require('../src/services/supplierOperations.service');
const { publishPayment } = require('../src/services/supplierPortal.service');

const req = { params: { purchaseOrderId: '9', invoiceId: '10' }, accessScope: { associationId: '2' } };
const invoice = {
  id: '10', purchase_order_id: '9', supplier_organization_id: '4', invoice_status: 'SUBMITTED',
  invoice_total: '15.00', is_current: true, verified_total: null, verified_by: null, verified_at: null
};
const line = {
  id: '11', supplier_invoice_id: '10', purchase_order_item_id: '6', invoiced_quantity: '1.500',
  unit_price: '10.00', line_total: '15.00'
};
const membership = { invoice_id: '10' };
const receipt = {
  id: '70', shop_receipt_id: '71', delivery_batch_item_id: '72', po_allocation_id: '91',
  quantity_accepted: '1.500', quantity_delivered: '1.750', shopReceipt: { shop_id: '88', delivery_batch_id: '73' },
  deliveryBatchItem: { po_allocation_id: '91', delivery_batch_id: '73' }
};

function event(id, event_type, amount_cents, links = {}) {
  return {
    id, command_id: id, event_ordinal: 0, event_type, amount_cents, invoice_id: '10',
    invoice_item_id: '11', actor_user_id: '7', reason_code: 'EVIDENCE', evidence_ref: 'ref-' + id, ...links
  };
}

const reservation = { allocation_id: '21', reservation_event_id: '3' };
const history = [
  event(1, 'AUTHORIZE', 1000), event(2, 'PLACE_HOLD', 200),
  event(3, 'RESERVE', 600, { allocation_id: '21' }),
  event(4, 'RESERVE', 100, { allocation_id: '22' }),
  event(5, 'VERIFY', 600, reservation),
  event(6, 'REVERSE', 150, { ...reservation, reversal_id: '41' }),
  event(7, 'REVERSE', 50, { ...reservation, reversal_id: '42' }),
  event(8, 'RELEASE_VERIFIED', 100, { ...reservation, causal_event_id: '6' }),
  event(9, 'RELEASE_VERIFIED', 25, { ...reservation, causal_event_id: '7' })
];
const allocations = [
  { id: '21', supplier_invoice_id: '10', supplier_payment_transaction_id: '31', allocated_amount: '6.00', allocated_by: '7' },
  { id: '22', supplier_invoice_id: '10', supplier_payment_transaction_id: '32', allocated_amount: '1.00', allocated_by: '7' }
];
const reversals = [
  { id: '41', supplier_payment_allocation_id: '21', reversal_amount: '1.50', reversal_reason: 'EVIDENCE', reversed_by: '7' },
  { id: '42', supplier_payment_allocation_id: '21', reversal_amount: '0.50', reversal_reason: 'EVIDENCE', reversed_by: '7' }
];

function fixture(t, options = {}) {
  const tx = {};
  const snap = args => {
    assert.equal(args.transaction, tx);
    assert.equal(args.lock, undefined);
  };
  const prefix = history.slice(0, options.prefix ?? history.length);
  const usedAllocations = allocations.filter(row => prefix.some(event =>
    event.event_type === 'RESERVE' && event.allocation_id === row.id));
  const usedReversals = reversals.filter(row => prefix.some(event => event.reversal_id === row.id));
  const projection = ledger.rebuildProjection({
    invoiceId: '10', lines: [{ ...line, line_total_cents: '1500' }],
    allocations: usedAllocations.map(row => ({ ...row, allocated_cents: ledger.parseMoney(row.allocated_amount) })),
    reversals: usedReversals.map(row => ({ ...row, reversal_cents: ledger.parseMoney(row.reversal_amount) }))
  }, prefix);
  t.mock.method(db.sequelize, 'transaction', async (args, work) => {
    assert.deepEqual(args, { readOnly: true, isolationLevel: 'REPEATABLE READ' });
    return work(tx);
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async args => {
    snap(args);
    return { id: '9', supplier_organization_id: '4' };
  });
  const listed = { ...invoice, SupplierInvoiceItems: [line] };
  t.mock.method(db.SupplierInvoices, 'findOne', async args => { snap(args); return invoice; });
  t.mock.method(db.SupplierInvoices, 'findAll', async args => {
    snap(args);
    return [{ ...listed, toJSON: () => listed }];
  });
  t.mock.method(db.SupplierInvoiceItems, 'findAll', async args => { snap(args); return [line]; });
  t.mock.method(db.PurchaseOrderItems, 'findAll', async args => {
    snap(args);
    return [{ id: '6', ordered_quantity: '2.000', unit_price: '10.00' }];
  });
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async args => {
    snap(args);
    return [{ id: '91', po_item_id: '6', shop_id: '88' }];
  });
  t.mock.method(db.ShopReceiptItems, 'findAll', async args => { snap(args); return [receipt]; });
  t.mock.method(db.POFinancialReconciliations, 'findAll', async args => { snap(args); return []; });
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findAll', async args => {
    snap(args);
    assert.deepEqual(args.where, { invoice_id: ['10'] });
    return [membership];
  });
  t.mock.method(db.SupplierPaymentLedgerEvents, 'findAll', async args => {
    snap(args);
    return options.events ?? prefix;
  });
  t.mock.method(db.SupplierInvoiceLineLedgerBalances, 'findAll', async args => {
    snap(args);
    return options.projections?.(projection) ?? projection;
  });
  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async args => {
    snap(args);
    assert.equal(args.include, undefined, 'must not use legacy payment query');
    return args.where.supplier_payment_transaction_id && options.mixed
      ? [...usedAllocations, { ...allocations[0], id: '99', supplier_invoice_id: '12' }]
      : usedAllocations;
  });
  t.mock.method(db.SupplierPaymentTransactions, 'findAll', async args => {
    snap(args);
    return usedAllocations.map(row => ({
      id: row.supplier_payment_transaction_id, supplier_organization_id: '4',
      payment_amount: row.allocated_amount, recorded_by: '7', payment_status: 'PENDING'
    }));
  });
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async args => { snap(args); return usedReversals; });
}

for (const [prefix, pending, active, gross, reversed, released, net, remaining] of [
  [4, '7.00', '0.00', '0.00', '0.00', '0.00', '0.00', '3.00'],
  [5, '1.00', '6.00', '6.00', '0.00', '0.00', '6.00', '3.00'],
  [7, '1.00', '6.00', '6.00', '2.00', '0.00', '4.00', '3.00'],
  [9, '1.00', '4.75', '6.00', '2.00', '1.25', '4.00', '4.25']
]) {
  test('Finance invoice and comparison reconcile exact ledger cents through event ' + prefix, async t => {
    fixture(t, { prefix });
    const comparison = await compareInvoice(req);
    const [listed] = await listInvoices(req);
    assert.equal(comparison.items[0].accepted_quantity, '1.500');
    assert.equal(comparison.items[0].received_quantity, '1.750');
    assert.equal(comparison.items[0].receipts[0].shop_receipt_item_id, '70');
    const expected = {
      authorized_amount: '10.00', held_amount: '2.00', active_pending_reservations: pending,
      active_verified_reservations: active, gross_verified_amount: gross, effective_reversals: reversed,
      explicit_verified_releases: released, net_recorded_verified_payment: net,
      remaining_authorized_capacity: remaining
    };
    assert.deepEqual(comparison.ledger_balances, {
      ...expected, legacy_payment_recording_eligible: false,
      lines: [{ supplier_invoice_item_id: '11', ...expected }]
    });
    assert.deepEqual(listed.ledger_balances, comparison.ledger_balances);
    assert.equal(comparison.payments.net_verified_allocations, net);
    assert.equal(comparison.payments.verified_invoice_less_net_allocations,
      ledger.formatMoney(1000n - ledger.parseMoney(net)));
    assert.equal(listed.invoice_status, 'SUBMITTED');
    assert.equal(listed.verified_total, null);
  });
}

for (const [name, options] of [
  ['missing events', { events: [] }],
  ['corrupt event reference', { events: history.map(row => row.id === 8 ? { ...row, causal_event_id: '99' } : row) }],
  ['missing projection', { projections: () => [] }],
  ['projection drift', { projections: rows => rows.map(row => ({ ...row, held_cents: 199n })) }],
  ['mixed cohort allocations', { mixed: true }]
]) {
  test('enrolled Finance reads fail closed on ' + name, async t => {
    fixture(t, options);
    await assert.rejects(compareInvoice(req), { statusCode: 409 });
    await assert.rejects(listInvoices(req), { statusCode: 409 });
  });
}

test('direct ledger reads require matching positive cohort membership', async () => {
  await assert.rejects(readEnrolledLedger(invoice, null, [line], {}), { statusCode: 409 });
  await assert.rejects(readEnrolledLedger(invoice, { invoice_id: '12' }, [line], {}), { statusCode: 409 });
  await assert.rejects(readEnrolledLedger({ ...invoice, invoice_status: 'VERIFIED' }, membership, [line], {}),
    { statusCode: 409 });
});

test('an unavailable cohort lookup is a read failure, not legacy fallback', async t => {
  fixture(t);
  const unavailable = Object.assign(new Error('Membership table unavailable'), { name: 'SequelizeDatabaseError' });
  db.SupplierInvoiceLedgerVersions.findAll.mock.mockImplementation(async () => { throw unavailable; });
  await assert.rejects(compareInvoice(req), error => error === unavailable);
  await assert.rejects(listInvoices(req), error => error === unavailable);
  assert.equal(db.SupplierPaymentAllocations.findAll.mock.callCount(), 0);
});

test('ledger verification remains invisible to Supplier legacy publication and cannot authorize legacy recording', async t => {
  fixture(t);
  const enrolled = await compareInvoice(req);
  assert.equal(enrolled.payments.net_verified_allocations, '4.00');
  assert.equal(enrolled.ledger_balances.remaining_authorized_capacity, '4.25');

  const query = t.mock.method(db.sequelize, 'query', async sql => {
    assert.match(sql, /p\.payment_status='VERIFIED'/);
    assert.match(sql, /pub\.publication_hash=/);
    assert.doesNotMatch(sql, /supplier_payment_ledger_events/);
    return [];
  });
  await assert.rejects(operations.payment({
    params: { id: '31' }, supplierUser: { id: '7', supplier_organization_id: '4' }
  }), { statusCode: 404 });
  assert.equal(query.mock.callCount(), 1);

  db.sequelize.transaction.mock.mockImplementation(async work => work({}));
  query.mock.mockImplementation(async sql => {
    assert.match(sql, /SELECT i\.id,i\.invoice_status/);
    return [invoice];
  });
  const write = t.mock.method(db.SupplierPaymentTransactions, 'create', async () => assert.fail('unexpected payment write'));
  await assert.rejects(recordPayment({
    user: { id: '7' }, accessScope: { associationId: '2' },
    body: {
      payment_number: 'LEGACY-TRY', payment_method: 'BANK_TRANSFER', payment_amount: '1.00',
      payment_date: '2026-12-03', supplier_organization_id: '4',
      allocations: [{ supplier_invoice_id: '10', allocated_amount: '1.00' }]
    }
  }), { statusCode: 409 });
  assert.equal(write.mock.callCount(), 0);
});


test('legacy publication rejects a ledger-verified staging payment before writing publication or audit', async t => {
  fixture(t);
  assert.equal((await compareInvoice(req)).ledger_balances.net_recorded_verified_payment, '4.00');
  db.sequelize.transaction.mock.mockImplementation(async work => work({}));
  const query = t.mock.method(db.sequelize, 'query', async sql => {
    if (sql.includes('AS publication_hash')) {
      assert.match(sql, /p\.payment_status='VERIFIED'/);
      assert.match(sql, /p\.verified_at IS NOT NULL/);
      return [];
    }
    assert.match(sql, /^SELECT /);
    return sql.includes('SELECT p.id') ? [{ id: '31' }] : [{ id: '21' }];
  });
  const audit = t.mock.method(db.AuditLogs, 'create', async () => assert.fail('unexpected publication audit'));
  await assert.rejects(publishPayment({
    params: { id: '31' }, user: { id: '7' }, accessScope: { associationId: '2' }, body: {}
  }), { statusCode: 409 });
  assert.equal(query.mock.callCount(), 4);
  assert.equal(audit.mock.callCount(), 0);
});
