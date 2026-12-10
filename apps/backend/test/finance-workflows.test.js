'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const operations = require('../src/services/supplierOperations.service');
const { submitInvoice } = require('../src/services/supplierInvoice.service');
const { compareInvoice } = require('../src/services/financeComparison.service');
const { listPayments, paymentDetail } = require('../src/services/shopFinanceRead.service');
const { money, format } = require('../src/services/financeValues');

const transaction = { LOCK: { UPDATE: 'UPDATE' } };

function submission(t, order = { id: 1, status: 'ISSUED' }) {
  t.mock.method(db.sequelize, 'transaction', callback => callback(transaction));
  t.mock.method(db.PurchaseOrders, 'findOne', async options => {
    assert.deepEqual(options.where, { id: '1', supplier_organization_id: '2' });
    assert.equal(options.lock, 'UPDATE');
    return order;
  });
  t.mock.method(operations, 'invoiceCapacity', async (id, org, tx) => {
    assert.equal(id, 1);assert.equal(org, '2');assert.equal(tx, transaction);
    return [{ purchase_order_item_id:'4', unit_price:'2.00', remaining_quantity:'1.250' }];
  });
  t.mock.method(db.SupplierInvoices, 'findOne', async () => null);
  t.mock.method(db.SupplierInvoices, 'create', async values => ({ id: 5, ...values }));
  t.mock.method(db.SupplierInvoiceItems, 'bulkCreate', async values => values);
  t.mock.method(db.AuditLogs, 'create', async (row, options) => {
    assert.equal(row.action, 'SUPPLIER_INVOICE_SUBMITTED');
    assert.equal(options.transaction, transaction);
  });
  return {
    params: { purchaseOrderId: '1' }, supplierUser: { supplier_organization_id: 2, id: 3 },
    body: {
      invoice_number: 'S-1', invoice_date: '2026-11-23', invoice_subtotal: '2.50', invoice_total: '2.50',
      additional_charges: '0.00', verified_total: '999', invoice_status: 'VERIFIED',
      items: [{ purchase_order_item_id: '4', invoiced_quantity: '1.250', unit_price: '2.00', line_total: '2.50' }]
    }
  };
}

test('decimal arithmetic preserves cents across the supported range', () => {
  assert.equal(format(money('9999999999999.99') + money('0.01'), 2), '10000000000000.00');
  assert.throws(() => money('1.001'), { statusCode: 400 });
  assert.throws(() => money(0.1), { statusCode: 400 });
});

test('monetary zero is distinct from unavailable, malformed, non-finite and excess-scale inputs', () => {
  assert.equal(format(money(0), 2), '0.00');
  assert.equal(format(money('0.00'), 2), '0.00');
  for (const value of [undefined, null, '', ' ', 'invalid', NaN, Infinity, -Infinity, 'NaN', 'Infinity', '0.005', '1.005', '2.675']) {
    assert.throws(() => money(value), { statusCode: 400 });
  }
  assert.equal(format(money('2.67') + money('0.01'), 2), '2.68');
});

test('money handles negative zero and rejects unsupported numeric representations', () => {
  assert.equal(format(money(-0), 2), '0.00');
  assert.equal(format(money(JSON.parse('-0')), 2), '0.00');
  for (const value of ['-0', '-0.00', '-1.00', '1e2', '1E+2', '+1.00', '1,000.00', '.50', '1.']) {
    assert.throws(() => money(value), { statusCode: 400 }, String(value));
  }
  // The existing backend contract accepts decimal strings and numeric zero,
  // but rejects nonzero JSON numbers; lexical exponent notation is lost in JSON.
  assert.equal(format(money('100.00'), 2), '100.00');
  assert.throws(() => money(JSON.parse('1e2')), { statusCode: 400 });
});

test('money preserves maximum decimal-string cents and rejects over-range inputs', () => {
  assert.equal(money('9999999999999.99'), 999999999999999n);
  assert.equal(format(money('9999999999999.99') + money('9999999999999.99'), 2), '19999999999999.98');
  for (const value of ['10000000000000.00', '9007199254740991', 9007199254740991, 9007199254740992]) {
    assert.throws(() => money(value), { statusCode: 400 }, String(value));
  }
});

test('supplier invoice accepts numeric zero price but still requires positive quantity', async t => {
  const req = submission(t);
  req.body.items[0].unit_price = 0;
  req.body.items[0].line_total = 0;
  req.body.invoice_subtotal = 0;
  req.body.invoice_total = 0;
  operations.invoiceCapacity.mock.mockImplementation(async () => [{ purchase_order_item_id: '4', unit_price: '0.00', remaining_quantity: '1.250' }]);
  const result = await submitInvoice(req);
  assert.equal(result.items[0].unit_price, '0.00');
  assert.equal(result.invoice.invoice_total, '0.00');
  req.body.items[0].invoiced_quantity = '0.000';
  await assert.rejects(submitInvoice(req), { statusCode: 400 });
});

test('supplier submission persists the matched invoice and audit without accepting verification fields', async t => {
  const result = await submitInvoice(submission(t));
  assert.equal(result.invoice.invoice_status, 'SUBMITTED');
  assert.equal(result.invoice.verified_total, undefined);
  assert.equal(result.items[0].supplier_invoice_id, 5);
  assert.equal(db.AuditLogs.create.mock.callCount(), 1);
});

test('supplier submission rejects out-of-scope orders, mismatched totals and foreign PO items', async t => {
  const req = submission(t, null);
  await assert.rejects(submitInvoice(req), { statusCode: 404 });
  req.body.invoice_total = '2.59';
  await assert.rejects(submitInvoice(req), { statusCode: 400 });
  req.body.invoice_total = '2.50';
  db.PurchaseOrders.findOne.mock.mockImplementation(async () => ({ id: 1, status: 'ISSUED' }));
  req.body.items[0].purchase_order_item_id = '77';
  await assert.rejects(submitInvoice(req), { statusCode: 409 });
  assert.equal(db.SupplierInvoices.create.mock.callCount(), 0);
});

test('a partial invoice uses only the entered quantity and an excess invoice creates no records', async t => {
  const req = submission(t);
  req.body.items[0].invoiced_quantity = '0.750';
  req.body.items[0].line_total = req.body.invoice_subtotal = req.body.invoice_total = '1.50';
  const partial = await submitInvoice(req);
  assert.equal(partial.items[0].invoiced_quantity, '0.750');
  req.body.invoice_number = 'S-2';
  req.body.items[0].invoiced_quantity = '1.251';
  req.body.items[0].line_total = req.body.invoice_subtotal = req.body.invoice_total = '2.50';
  await assert.rejects(submitInvoice(req), { statusCode: 409 });
  assert.equal(db.SupplierInvoices.create.mock.callCount(), 1);
  assert.equal(db.SupplierInvoiceItems.bulkCreate.mock.callCount(), 1);
  assert.equal(db.AuditLogs.create.mock.callCount(), 1);
});

test('an existing invoice number in the authenticated organization is rejected before creating any rows', async t => {
  const req = submission(t);
  db.SupplierInvoices.findOne.mock.mockImplementation(async options => {
    assert.deepEqual(options.where, { supplier_organization_id: '2', invoice_number: 'S-1' });
    return { id: 5 };
  });
  await assert.rejects(submitInvoice(req), { statusCode: 409 });
  assert.equal(db.SupplierInvoices.create.mock.callCount(), 0);
  assert.equal(db.SupplierInvoiceItems.bulkCreate.mock.callCount(), 0);
  assert.equal(db.AuditLogs.create.mock.callCount(), 0);
});

test('supplier submission maps a concurrent unique conflict to 409 without an audit write', async t => {
  const req = submission(t);
  db.SupplierInvoices.create.mock.mockImplementation(async () => {
    throw Object.assign(new Error('duplicate'), { name: 'SequelizeUniqueConstraintError' });
  });
  await assert.rejects(submitInvoice(req), { statusCode: 409 });
  assert.equal(db.AuditLogs.create.mock.callCount(), 0);
});

test('invoice comparison traces receipt, unit-price and net allocation differences', async t => {
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findAll', async () => []);
  t.mock.method(db.sequelize, 'transaction', (options, callback) => {
    assert.equal(options.readOnly, true);
    return callback(transaction);
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async options => {
    assert.equal(options.include[0].include[0].include[0].where.association_id, 2);
    return { id: 1, supplier_organization_id: 9 };
  });
  t.mock.method(db.SupplierInvoices, 'findOne', async () => ({
    id: 3, invoice_status: 'VERIFIED', invoice_total: '50.00', verified_total: '50.00'
  }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: 4, ordered_quantity: '4.000', unit_price: '10.00' }]);
  t.mock.method(db.SupplierInvoiceItems, 'findAll', async () => [{ id: 5, purchase_order_item_id: 4,
    invoiced_quantity: '4.000', unit_price: '12.50', line_total: '50.00' }]);
  t.mock.method(db.POFinancialReconciliations, 'findAll', async () => [{ id: 13, approved_credits: '1.00' }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: 6, po_item_id: 4, shop_id: 7 }]);
  const receipt = { id: 8, po_allocation_id: 6, shop_receipt_id: 9, delivery_batch_item_id: 10,
    quantity_delivered: '4.000', quantity_accepted: '3.500', shopReceipt: { shop_id: 7, delivery_batch_id: 20 },
    deliveryBatchItem: { po_allocation_id: 6, delivery_batch_id: 20 } };
  t.mock.method(db.ShopReceiptItems, 'findAll', async () => [receipt, { ...receipt, shopReceipt: { shop_id: 99 } }]);
  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async options => {
    assert.equal(options.include[0].where.payment_status, 'VERIFIED');
    return [{ id: 11, allocated_amount: '20.00' }];
  });
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async () => [{ id: 12, reversal_amount: '2.25' }]);
  const data = await compareInvoice({ params: { purchaseOrderId: '1', invoiceId: '3' }, accessScope: { associationId: 2 } });
  assert.equal(data.items[0].accepted_less_invoiced, '-0.500');
  assert.equal(data.items[0].ordered_less_accepted, '0.500');
  assert.equal(data.items[0].invoice_items[0].unit_price_difference, '2.50');
  assert.equal(data.items[0].receipts[0].shop_receipt_item_id, 8);
  assert.equal(data.payments.net_verified_allocations, '17.75');
  assert.equal(data.payments.verified_invoice_less_net_allocations, '32.25');
  assert.equal(data.recorded_reconciliations[0].approved_credits, '1.00');
});

test('shop payment reads constrain both listing and detail to assigned shops', async t => {
  const req = { params: { paymentId: '5' }, query: { limit: '20' }, accessScope: { shopIds: [7] } };
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async options => {
    assert.deepEqual(options.where, { shop_id: ['7'] });
    assert.equal(options.limit, 20);
    return [];
  });
  t.mock.method(db.ShopPaymentTransactions, 'findOne', async options => {
    assert.deepEqual(options.where, { shop_id: ['7'], id: '5' });
    return null;
  });
  assert.deepEqual(await listPayments(req), []);
  await assert.rejects(paymentDetail(req), { statusCode: 404 });
});
