'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Server } = require('node:net');
const db = require('../models');
const operations = require('../src/services/supplierOperations.service');
const { submitInvoice, replaceInvoice } = require('../src/services/supplierInvoice.service');
const { compareInvoice } = require('../src/services/financeComparison.service');

const tx = { LOCK: { UPDATE: 'fixture' } };
const identity = { supplier_organization_id: '2', id: '3' };

test('supplier financial characterization runs without HTTP app, listeners or connector access', () => {
  assert.equal(process.env.BUYLINK_OFFLINE_HTTP, '');
  assert.equal(require.cache[require.resolve('../src/app')], undefined);
  assert.throws(() => new Server().listen(0, '127.0.0.1'), /Only explicit offline HTTP tests/);
  assert.throws(() => require('mariadb').createConnection({}), /Database connections are disabled/);
});

test('Supplier draft and persisted fields use the sum of half-up rounded lines, not a separately rounded subtotal', async t => {
  const { invoiceBody } = await import('../../supplier-web-integration-2026-11-29/src/services/supplierPortal.js');
  const capacity = ['4', '5', '6'].map(purchase_order_item_id => ({
    purchase_order_item_id, unit_price: '0.01', remaining_quantity: '1.000'
  }));
  const quantities = { 4: '0.500', 5: '0.500', 6: '0.499' };
  const body = invoiceBody('S-1', '2026-12-01', capacity, quantities);
  assert.deepEqual(body, invoiceBody('S-1', '2026-12-01', capacity, quantities));
  assert.deepEqual(body.items.map(item => item.line_total), ['0.01', '0.01', '0.00']);
  assert.equal(body.invoice_subtotal, '0.02');
  assert.equal(body.invoice_total, '0.02');

  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ where, lock }) => {
    assert.deepEqual(where, { id: '1', supplier_organization_id: '2' });
    assert.equal(lock, tx.LOCK.UPDATE);
    return { id: '1', status: 'ISSUED' };
  });
  t.mock.method(operations, 'invoiceCapacity', async () => capacity);
  t.mock.method(db.SupplierInvoices, 'findOne', async () => null);
  const write = t.mock.method(db.SupplierInvoices, 'create', async (values, options) => {
    assert.equal(options.transaction, tx);
    return { id: '11', ...values };
  });
  t.mock.method(db.SupplierInvoiceItems, 'bulkCreate', async (values, options) => {
    assert.equal(options.transaction, tx);
    return values;
  });
  t.mock.method(db.AuditLogs, 'create', async () => {});
  const req = { params: { purchaseOrderId: '1' }, supplierUser: identity, body };
  await assert.rejects(submitInvoice({ ...req, body: { ...body, invoice_subtotal: '0.01', invoice_total: '0.01' } }), { statusCode: 400 });
  await assert.rejects(submitInvoice({ ...req, body: { ...body, invoice_total: '0.03', additional_charges: '0.01' } }), { statusCode: 400 });
  const saved = await submitInvoice(req);
  assert.deepEqual(saved.items.map(item => item.line_total), body.items.map(item => item.line_total));
  assert.equal(saved.invoice.invoice_total, body.invoice_total);
  assert.equal(saved.invoice.invoice_status, 'SUBMITTED');
  assert.equal(write.mock.callCount(), 1);
});

test('Supplier capacity counts distinct approved receipts, excludes duplicate linkage and reserves only current non-rejected lines', async t => {
  const approved = [
    { item_id: '4', batch_item_id: '51', quantity_accepted: '0.400' },
    { item_id: '4', batch_item_id: '52', quantity_accepted: '0.600' },
    { item_id: '4', batch_item_id: '53', quantity_accepted: '0.900' },
    { item_id: '4', batch_item_id: '53', quantity_accepted: '0.900' }
  ];
  const used = [
    { invoice_id: '7', is_current: 0, invoice_status: 'REJECTED', item_id: '4', invoiced_quantity: '0.700' },
    { invoice_id: '8', supersedes_invoice_id: '7', is_current: 1, invoice_status: 'SUBMITTED', item_id: '4', invoiced_quantity: '0.250' },
    { invoice_id: '9', is_current: 1, invoice_status: 'REJECTED', item_id: '4', invoiced_quantity: '0.200' }
  ];
  t.mock.method(db.sequelize, 'query', async (sql, opts) => {
    assert.deepEqual(opts.replacements, { id: '1', org: '2' });
    assert.equal(opts.transaction, tx);
    assert.match(sql, /supplier_organization_id=:org/);
    if (sql.includes('SELECT pi.id, pi.ordered_quantity')) return [{ id: '4', ordered_quantity: '1.500', unit_price: '1.00' }];
    assert.match(sql, /FOR UPDATE$/);
    if (sql.includes('supplier_receipt_approvals')) {
      assert.match(sql, /ap.approved_quantity=ri.quantity_accepted/);
      return approved;
    }
    return used;
  });
  const capacity = await operations.invoiceCapacity('1', '2', tx);
  assert.equal(capacity[0].eligible_quantity, '1.000');
  assert.equal(capacity[0].remaining_quantity, '0.750');
  for (const qty of ['0.749', '0.750']) operations.checkInvoiceCapacity([{
    purchase_order_item_id: '4', invoiced_quantity: qty, unit_price: '1.00', line_total: '0.75'
  }], capacity);
  assert.throws(() => operations.checkInvoiceCapacity([{
    purchase_order_item_id: '4', invoiced_quantity: '0.751', unit_price: '1.00', line_total: '0.75'
  }], capacity), { statusCode: 409 });
  used[1].invoiced_quantity = '1.001';
  assert.equal((await operations.invoiceCapacity('1', '2', tx))[0].remaining_quantity, '0.000');
});

test('invoice replacement stages predecessor and successor atomically, and a retry conflicts after commit', async t => {
  let committed = { current: true, children: [], lines: [] };
  let working;
  let failAudit = true;
  t.mock.method(db.sequelize, 'transaction', async cb => {
    working = structuredClone(committed);
    const result = await cb(tx);
    committed = working;
    return result;
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({ id: '1', status: 'ISSUED' }));
  t.mock.method(db.SupplierInvoices, 'findOne', async ({ where, transaction }) => {
    if (where.id === '7') {
      assert.equal(where.supplier_organization_id, '2');
      if (!transaction) return { purchase_order_id: '1' };
      return { id: '7', invoice_status: 'REJECTED', is_current: working.current ? 1 : 0,
        async update(values, options) {
          assert.equal(options.transaction, tx);
          working.current = values.is_current;
        } };
    }
    return null;
  });
  t.mock.method(db.SupplierPaymentAllocations, 'findOne', async () => null);
  t.mock.method(operations, 'invoiceCapacity', async () => [
    { purchase_order_item_id: '4', unit_price: '1.00', remaining_quantity: '1.000' }
  ]);
  t.mock.method(db.SupplierInvoices, 'create', async values => {
    const saved = { ...values, id: '8' };
    working.children.push(saved);
    return saved;
  });
  t.mock.method(db.SupplierInvoiceItems, 'bulkCreate', async rows => {
    working.lines.push(...rows);
    return rows;
  });
  t.mock.method(db.AuditLogs, 'create', async ({ action }) => {
    assert.equal(action, 'SUPPLIER_INVOICE_REPLACED');
    if (failAudit) throw new Error('fixture audit failure');
  });
  const req = { params: { id: '7' }, supplierUser: identity,
    body: { invoice_number: 'REPLACEMENT-1', invoice_date: '2026-12-01', invoice_subtotal: '0.40', invoice_total: '0.40',
      items: [{ purchase_order_item_id: '4', invoiced_quantity: '0.400', unit_price: '1.00', line_total: '0.40' }] } };
  await assert.rejects(replaceInvoice(req), /fixture audit failure/);
  assert.deepEqual(committed, { current: true, children: [], lines: [] });
  failAudit = false;
  await replaceInvoice(req);
  await assert.rejects(replaceInvoice(req), { statusCode: 409 });
  assert.equal(committed.current, false);
  assert.equal(committed.children.length, 1);
  assert.equal(committed.children[0].supersedes_invoice_id, '7');
  assert.equal(committed.lines[0].invoiced_quantity, '0.400');
});

test('comparison passes stored invoice status and amounts through and reports quantity differences, not an overall match status', async t => {
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findAll', async () => []);
  let invoice = { id: '3', invoice_status: 'SUBMITTED', is_current: true, invoice_total: '0.02', verified_total: null };
  let accepted = '0.500';
  let haveReceipts = true;
  let haveInvoiceItems = true;
  t.mock.method(db.sequelize, 'transaction', (opts, cb) => { assert.equal(opts.readOnly, true); return cb(tx); });
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ include }) => {
    assert.equal(include[0].include[0].include[0].where.association_id, '2');
    return { id: '1', supplier_organization_id: '9' };
  });
  t.mock.method(db.SupplierInvoices, 'findOne', async ({ where }) => {
    assert.deepEqual(where, { id: '3', purchase_order_id: '1', supplier_organization_id: '9' });
    return invoice;
  });
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => ['4', '10'].map(id => ({ id, ordered_quantity: '0.500', unit_price: '0.01' })));
  t.mock.method(db.SupplierInvoiceItems, 'findAll', async () => haveInvoiceItems ? [
    { id: '5', purchase_order_item_id: '4', invoiced_quantity: '0.500', unit_price: '0.01', line_total: '0.01' },
    { id: '6', purchase_order_item_id: '10', invoiced_quantity: '0.500', unit_price: '0.01', line_total: '0.01' }
  ] : []);
  t.mock.method(db.POFinancialReconciliations, 'findAll', async () => []);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: '6', po_item_id: '4', shop_id: '7' }, { id: '9', po_item_id: '10', shop_id: '7' }]);
  const receipts = t.mock.method(db.ShopReceiptItems, 'findAll', async () => haveReceipts ? [{
    id: '8', po_allocation_id: '6', quantity_delivered: '0.500', quantity_accepted: accepted,
    shopReceipt: { shop_id: '7', delivery_batch_id: '20' },
    deliveryBatchItem: { po_allocation_id: '6', delivery_batch_id: '20' }
  }, {
    id: '9', po_allocation_id: '9', quantity_delivered: '0.500', quantity_accepted: '0.500',
    shopReceipt: { shop_id: '7', delivery_batch_id: '20' },
    deliveryBatchItem: { po_allocation_id: '9', delivery_batch_id: '20' }
  }] : []);
  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async () => []);
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async () => []);
  const req = { params: { purchaseOrderId: '1', invoiceId: '3' }, accessScope: { associationId: '2' } };

  let result = await compareInvoice(req);
  assert.equal(result.items[0].accepted_less_invoiced, '0.000');
  assert.deepEqual(result.items.flatMap(item => item.invoice_items).map(row => [row.declared_line_total, row.unit_price_difference]), [['0.01', '0.00'], ['0.01', '0.00']]);
  assert.equal(result.declared_invoice_total, '0.02');
  assert.equal(result.invoice_status, 'SUBMITTED');
  assert.equal(result.payments.verified_invoice_less_net_allocations, null);
  assert.equal(Object.hasOwn(result, 'status'), false);
  assert.deepEqual(result.recorded_reconciliations, []);

  accepted = '0.250';
  result = await compareInvoice(req);
  assert.equal(result.items[0].ordered_less_accepted, '0.250');
  assert.equal(result.items[0].accepted_less_invoiced, '-0.250');
  haveReceipts = false;
  assert.equal((await compareInvoice(req)).items[0].accepted_less_invoiced, '-0.500');
  haveInvoiceItems = false;
  assert.equal((await compareInvoice(req)).items[0].invoiced_quantity, '0.000');
  invoice = null;
  const reads = receipts.mock.callCount();
  await assert.rejects(compareInvoice(req), { statusCode: 404 });
  assert.equal(receipts.mock.callCount(), reads);
});
