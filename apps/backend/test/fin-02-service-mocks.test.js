'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Server, Socket } = require('node:net');
const db = require('../models');
const { calculateShopLiabilitiesForOrder } = require('../src/services/shopLiability.service');
const { submitShopPayment, verifyShopPayment } = require('../src/services/shopPaymentWorkflow.service');
const { getShopFinancialSummary } = require('../src/services/shopFinancialSummary.service');

const tx = { LOCK: { UPDATE: 'UPDATE' } };
const finance = { params: { id: '31', purchaseOrderId: '50' }, user: { id: '20' },
  accessScope: { associationId: '2' }, body: { decision: 'VERIFY' } };
const submit = (amount, number = 'FIXTURE-01', shop = '7') => ({
  user: { id: '14' }, accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [shop] },
  body: { transaction_number: number, payment_amount: amount, payment_method: 'CASH',
    payment_date: '2026-12-01', allocations: [{ shop_po_liability_id: '1', allocated_amount: amount }] }
});

test('financial summary uses one scoped snapshot and includes more than 50 pending allocations', async t => {
  const request = { accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7'] } };
  const payments = Array.from({ length: 51 }, (_, i) => ({ id: String(i + 1), payment_amount: '0.01' }));
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => {
    assert.equal(options.readOnly, true);
    assert.equal(options.isolationLevel, db.Sequelize.Transaction.ISOLATION_LEVELS.REPEATABLE_READ);
    return callback(tx);
  });
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async options => {
    assert.equal(options.transaction, tx);
    assert.deepEqual(options.where, { shop_id: '7', verification_status: 'PENDING' });
    assert.equal(options.limit, undefined);
    return payments;
  });
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async options => {
    assert.equal(options.transaction, tx);
    assert.equal(options.include[0].where.shop_id, '7');
    return payments.map(p => ({ id: p.id, shop_payment_transaction_id: p.id, shop_po_liability_id: '9', allocated_amount: '0.01' }));
  });
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async options => {
    assert.equal(options.transaction, tx);
    return [];
  });
  const result = await getShopFinancialSummary(request);
  assert.equal(result.liability.status, 'unavailable');
  assert.equal(result.payment_guidance.amount, null);
  assert.deepEqual(result.pending.by_liability, [{ shop_po_liability_id: '9', amount: '0.51' }]);
  await assert.rejects(getShopFinancialSummary({ accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7', '8'] } }), { statusCode: 403 });
});

test('financial summary refuses pending amounts when allocation evidence or reversals are unresolved', async t => {
  const request = { accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7'] } };
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => callback(tx));
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => [{ id: '1', payment_amount: '1.00' }]);
  let rows = [];
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => rows);
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async () => [{ shop_payment_allocation_id: '2' }]);
  assert.equal((await getShopFinancialSummary(request)).pending.status, 'unavailable');
  rows = [{ id: '2', shop_payment_transaction_id: '1', shop_po_liability_id: '3', allocated_amount: '1.00' }];
  assert.equal((await getShopFinancialSummary(request)).pending.status, 'unavailable');
});

test('summary returns scoped linked reversal evidence without netting original amounts', async t => {
  const req = { accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7'] } };
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => callback(tx));
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async options => {
    assert.equal(options.where.shop_id, '7');
    assert.equal(options.transaction, tx);
    return [{ id: '1', payment_amount: '1.00' }];
  });
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async options => {
    assert.equal(options.include[0].where.shop_id, '7');
    assert.equal(options.transaction, tx);
    return [{ id: '2', shop_payment_transaction_id: '1', shop_po_liability_id: '3', allocated_amount: '1.00' }];
  });
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async options => {
    assert.deepEqual(options.where.shop_payment_allocation_id, ['2']);
    assert.equal(options.transaction, tx);
    return [{ id: '4', shop_payment_allocation_id: '2', reversal_amount: '0.30' }];
  });
  const result = await getShopFinancialSummary(req);
  assert.equal(result.pending.status, 'unavailable');
  assert.deepEqual(result.gross_pending, {
    status: 'available', by_liability: [{ shop_po_liability_id: '3', amount: '1.00' }],
  });
  assert.deepEqual(result.reversal_evidence, { status: 'available', entries: [{
    reversal_id: '4', shop_payment_transaction_id: '1', shop_payment_allocation_id: '2',
    shop_po_liability_id: '3', original_allocation_amount: '1.00', reversal_amount: '0.30',
  }] });
  assert.equal(result.payment_guidance.amount, null);
});

test('summary hides reversal evidence when related allocations are incomplete or malformed', async t => {
  const req = { accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7'] } };
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => callback(tx));
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => [{ id: '1', payment_amount: '2.00' }]);
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => [
    { id: '2', shop_payment_transaction_id: '1', shop_po_liability_id: '3', allocated_amount: '1.00' },
  ]);
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async () => [
    { id: '4', shop_payment_allocation_id: '2', reversal_amount: '0.30' },
  ]);
  const result = await getShopFinancialSummary(req);
  assert.deepEqual(result.reversal_evidence, { status: 'unavailable', entries: null });
  assert.deepEqual(result.gross_pending, { status: 'unavailable', by_liability: null });
  assert.equal(result.pending.status, 'unavailable');
});

function ledgerFixture(t) {
  let committed = {
    liabilities: [{ id: '1', shop_id: '7', purchase_order_id: '50', total_liability: '1.00',
      verified_advance_amount: '0.20', total_paid_amount: '0.00', outstanding_amount: '0.80', status: 'OPEN' }],
    payments: [], allocations: [], ledger: [], audit: []
  };
  let working;
  const state = { rollbacks: 0, failAudit: false, snapshot: () => structuredClone(committed) };
  const checkTx = options => assert.equal(options.transaction, tx);
  const modelRow = row => row && ({
    ...row, async update(values, options) { checkTx(options); Object.assign(row, values); }
  });
  t.mock.method(db.sequelize, 'transaction', async cb => {
    working = structuredClone(committed);
    try {
      const result = await cb(tx);
      committed = working;
      return result;
    } catch (error) {
      state.rollbacks++;
      throw error;
    } finally {
      working = undefined;
    }
  });
  t.mock.method(db.ShopPOLiabilities, 'findAll', async options => {
    checkTx(options);
    assert.equal(options.lock, tx.LOCK.UPDATE);
    const { where } = options;
    return working.liabilities.filter(row => where.id.includes(row.id) && where.shop_id === row.shop_id).map(modelRow);
  });
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async options => {
    checkTx(options);
    assert.equal(options.lock, tx.LOCK.UPDATE);
    const { where, include } = options;
    if (where.shop_payment_transaction_id) return working.allocations.filter(a => a.shop_payment_transaction_id === where.shop_payment_transaction_id);
    assert.deepEqual(include[0].where.verification_status, ['PENDING', 'VERIFIED']);
    assert.equal(include[0].where.shop_id, '7');
    return working.allocations.filter(a => where.shop_po_liability_id.includes(a.shop_po_liability_id) &&
      working.payments.some(p => p.id === a.shop_payment_transaction_id &&
        p.shop_id === include[0].where.shop_id && include[0].where.verification_status.includes(p.verification_status)));
  });
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async options => { checkTx(options); return []; });
  t.mock.method(db.ShopPaymentTransactions, 'create', async (row, options) => {
    checkTx(options);
    if (working.payments.some(p => p.transaction_number === row.transaction_number)) {
      throw Object.assign(new Error('fixture unique constraint'), { name: 'SequelizeUniqueConstraintError' });
    }
    const saved = { id: String(31 + working.payments.length), ...row };
    working.payments.push(saved);
    return saved;
  });
  t.mock.method(db.ShopPaymentTransactions, 'findOne', async options => {
    checkTx(options);
    assert.equal(options.lock, tx.LOCK.UPDATE);
    assert.equal(options.include[0].required, true);
    assert.equal(options.include[0].include[0].required, true);
    const owner = options.include[0].include[0].where.association_id;
    return modelRow(working.payments.find(p => p.id === options.where.id && owner === '2' && p.shop_id === '7'));
  });
  t.mock.method(db.ShopPaymentAllocations, 'bulkCreate', async (rows, options) => {
    checkTx(options);
    working.allocations.push(...rows.map((row, i) => ({ id: String(41 + working.allocations.length + i), ...row })));
  });
  t.mock.method(db.ShopAccountTransactions, 'create', async (row, options) => { checkTx(options); working.ledger.push(row); });
  t.mock.method(db.AuditLogs, 'create', async (row, options) => {
    checkTx(options);
    if (state.failAudit) throw new Error('fixture audit failure');
    working.audit.push(row);
  });
  state.seed = change => change(committed);
  return state;
}

test('FIN-02 suite runs with guarded connector and sockets disabled and without importing the HTTP app', () => {
  assert.equal(process.env.BUYLINK_OFFLINE_HTTP, '');
  assert.equal(require.cache[require.resolve('../src/app')], undefined);
  assert.throws(() => require('mariadb').createConnection({}), /Database connections are disabled/);
  assert.throws(() => db.sequelize.authenticate(), /Database connections are disabled/);
  assert.throws(() => new Server().listen(0, '127.0.0.1'), /Only explicit offline HTTP tests/);
  assert.throws(() => new Socket().connect({ host: 'invalid.invalid', port: 1 }), /Outbound connections are disabled/);
});

test('liability uses issued ACTIVE cents only and deducts only matching verified advances', async t => {
  const orders = [
    { id: '50', status: 'ISSUED', association: '2' },
    { id: '51', status: 'DRAFT', association: '2' },
    { id: '52', status: 'ISSUED', association: '3' }
  ];
  const allocations = Object.freeze([
    Object.freeze({ id: '10', po_item_id: '500', shop_id: '7', status: 'ACTIVE', allocated_goods_value: '0.01' }),
    Object.freeze({ id: '11', po_item_id: '500', shop_id: '8', status: 'ACTIVE', allocated_goods_value: '0.00' }),
    Object.freeze({ id: '12', po_item_id: '500', shop_id: '7', status: 'INACTIVE', allocated_goods_value: '8.99' }),
    Object.freeze({ id: '13', po_item_id: '501', shop_id: '7', status: 'ACTIVE', allocated_goods_value: '9.99' }),
    Object.freeze({ id: '14', po_item_id: '502', shop_id: '7', status: 'ACTIVE', allocated_goods_value: '7.99' })
  ]);
  const advances = [
    ['7', '50', 'VERIFIED', '0.02'], ['7', '50', 'PENDING', '0.99'],
    ['8', '50', 'VERIFIED', '0.01'], ['7', '51', 'VERIFIED', '0.99'], ['9', '50', 'VERIFIED', '0.99']
  ];
  const liabilities = new Map();
  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ where, include, transaction, lock }) => {
    assert.equal(transaction, tx); assert.equal(lock, tx.LOCK.UPDATE);
    const area = include[0].include[0].include[0];
    assert.equal(area.required, true);
    return orders.find(o => o.id === where.id && o.status === where.status && o.association === area.where.association_id);
  });
  t.mock.method(db.PurchaseOrderItems, 'findAll', async ({ where }) => {
    assert.equal(where.purchase_order_id, '50');
    return [{ id: '500' }];
  });
  const read = t.mock.method(db.PurchaseOrderAllocations, 'findAll', async ({ where, transaction, lock }) => {
    assert.equal(transaction, tx); assert.equal(lock, tx.LOCK.UPDATE);
    assert.deepEqual(where, { po_item_id: ['500'], status: 'ACTIVE' });
    return allocations.filter(a => where.po_item_id.includes(a.po_item_id) && a.status === where.status);
  });
  t.mock.method(db.TransportChargeAllocations, 'findAll', async ({ where }) =>
    where.po_allocation_id.includes('10') ? [{ allocated_transport_amount: '0.04' }] : []);
  t.mock.method(db.ShopAdvances, 'findAll', async ({ where, transaction }) => {
    assert.equal(transaction, tx);
    assert.deepEqual(Object.keys(where).sort(), ['purchase_order_id', 'shop_id', 'status']);
    const allowedStatuses = where.status[db.Sequelize.Op.in];
    assert.deepEqual(allowedStatuses, ['VERIFIED', 'PARTIALLY_PAID']);
    return advances.filter(([shop, order, status]) =>
      shop === where.shop_id && order === where.purchase_order_id && allowedStatuses.includes(status))
      .map(([, , , amount]) => ({ verified_paid_amount: amount }));
  });
  t.mock.method(db.ShopPOLiabilities, 'findOne', async ({ where }) =>
    liabilities.get(where.shop_id));
  const create = t.mock.method(db.ShopPOLiabilities, 'create', async data => {
    const row = { id: data.shop_id, ...data, async update(values) { Object.assign(this, values); } };
    liabilities.set(data.shop_id, row);
    return row;
  });
  t.mock.method(db.AuditLogs, 'create', async () => {});
  for (const [order, association] of [['50', '3'], ['51', '2'], ['52', '2']]) {
    await assert.rejects(calculateShopLiabilitiesForOrder({
      ...finance, params: { purchaseOrderId: order }, accessScope: { associationId: association }
    }), { statusCode: 404 });
  }
  assert.equal(read.mock.callCount(), 0);
  const result = await calculateShopLiabilitiesForOrder(finance);
  assert.deepEqual(result.map(l => [l.shop_id, l.allocated_goods_value, l.verified_advance_amount, l.outstanding_amount]),
    [['7', '0.01', '0.02', '0.03'], ['8', '0.00', '0.01', '0.00']]);
  await calculateShopLiabilitiesForOrder(finance);
  assert.equal(create.mock.callCount(), 2);
});

for (const [amount, code] of [['0.00', 400], ['0.79', 0], ['0.80', 0], ['0.81', 409]]) {
  test('submission cap against verified advance: ' + amount, async t => {
    const f = ledgerFixture(t);
    if (code) {
      await assert.rejects(submitShopPayment(submit(amount)), { statusCode: code });
      assert.equal(f.snapshot().payments.length, 0);
    } else {
      assert.equal((await submitShopPayment(submit(amount))).payment_amount, amount);
      assert.equal(f.snapshot().allocations[0].allocated_amount, amount);
    }
    assert.deepEqual(f.snapshot().ledger, []);
  });
}

test('pending reservations reduce remaining cap without cross-shop posting', async t => {
  const f = ledgerFixture(t);
  await assert.rejects(submitShopPayment(submit('0.40', 'FIXTURE-02', '8')), { statusCode: 404 });
  await submitShopPayment(submit('0.50'));
  await assert.rejects(submitShopPayment(submit('0.31', 'FIXTURE-02')), { statusCode: 409 });
  await submitShopPayment(submit('0.30', 'FIXTURE-02'));
  assert.equal(f.snapshot().payments.length, 2);
  assert.equal(f.snapshot().ledger.length, 0);
});

test('same and changed payment submissions conflict on the transaction key, and verification posts once', async t => {
  const f = ledgerFixture(t);
  const exact = submit('0.20');
  await submitShopPayment(exact);
  for (const request of [exact, submit('0.21')]) {
    await assert.rejects(submitShopPayment(request), { statusCode: 409, message: 'Transaction number already exists.' });
  }
  assert.equal(f.snapshot().payments.length, 1);
  assert.equal(f.snapshot().allocations.length, 1);
  assert.equal((await verifyShopPayment(finance)).verification_status, 'VERIFIED');
  await assert.rejects(verifyShopPayment(finance), { statusCode: 409, message: 'Shop payment is not pending verification.' });
  assert.deepEqual(f.snapshot().ledger.map(x => [x.amount, x.balance_after]), [['0.20', '0.60']]);
  assert.equal(f.snapshot().audit.length, 2);
});

test('verification rechecks exact current balance before posting', async t => {
  const f = ledgerFixture(t);
  await submitShopPayment(submit('0.80'));
  f.seed(s => { s.liabilities[0].verified_advance_amount = '0.21'; });
  const before = f.snapshot();
  await assert.rejects(verifyShopPayment(finance), { statusCode: 409, message: 'Verified payment exceeds shop liability balance.' });
  assert.deepEqual(f.snapshot(), before);
  f.seed(s => { s.liabilities[0].verified_advance_amount = '0.20'; });
  await verifyShopPayment(finance);
  assert.equal(f.snapshot().liabilities[0].status, 'SETTLED');
  assert.equal(f.snapshot().ledger[0].balance_after, '0.00');
});

test('foreign payment association and allocation to another shop fail before posting', async t => {
  const f = ledgerFixture(t);
  await submitShopPayment(submit('0.20'));
  const before = f.snapshot();
  await assert.rejects(verifyShopPayment({ ...finance, accessScope: { associationId: '3' } }), { statusCode: 404 });
  assert.deepEqual(f.snapshot(), before);
  f.seed(s => { s.liabilities[0].shop_id = '8'; });
  const mismatched = f.snapshot();
  await assert.rejects(verifyShopPayment(finance), { statusCode: 409, message: 'Associated shop liabilities not found.' });
  assert.deepEqual(f.snapshot(), mismatched);
});

test('late audit failure rolls back both submission and verification in the mocked transaction', async t => {
  const f = ledgerFixture(t);
  const empty = f.snapshot();
  f.failAudit = true;
  await assert.rejects(submitShopPayment(submit('0.20')), /fixture audit failure/);
  assert.deepEqual(f.snapshot(), empty);
  f.failAudit = false;
  await submitShopPayment(submit('0.20'));
  const pending = f.snapshot();
  f.failAudit = true;
  await assert.rejects(verifyShopPayment(finance), /fixture audit failure/);
  assert.deepEqual(f.snapshot(), pending);
  assert.equal(f.rollbacks, 2);
});

test('Batch 1: financeRead listSupplierPayments & listShopPayments enforce association scope and query filters', async t => {
  const financeRead = require('../src/services/financeRead.service');
  const supplierRows = [];
  const shopRows = [];

  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async () => [
    {
      id: '601',
      supplier_payment_transaction_id: '501',
      supplier_invoice_id: '701',
      allocated_amount: '100.00',
      allocation_date: '2026-12-03',
      SupplierInvoice: {
        id: '701',
        purchase_order_id: '50',
        invoice_number: 'INV-701',
        invoice_total: '100.00',
        invoice_status: 'VERIFIED',
        PurchaseOrder: { id: '50', po_number: 'PO-50', status: 'ISSUED' }
      }
    }
  ]);
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async () => []);
  t.mock.method(db.SupplierPaymentTransactions, 'findAndCountAll', async options => {
    supplierRows.push(options);
    return {
      count: 1,
      rows: [
        {
          id: '501',
          supplier_organization_id: '9',
          payment_number: 'SP-501',
          payment_status: 'VERIFIED',
          payment_amount: '100.00',
          payment_method: 'BANK_TRANSFER',
          SupplierOrganization: { id: '9', supplier_code: 'SUP-9', organization_name: 'Supplier Nine' }
        }
      ]
    };
  });
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => [
    {
      id: '901',
      shop_payment_transaction_id: '801',
      shop_po_liability_id: '11',
      allocation_purpose: 'FINAL_SETTLEMENT',
      allocated_amount: '50.00',
      allocation_date: '2026-12-03',
      ShopPOLiability: { id: '11', purchase_order_id: '50', PurchaseOrder: { id: '50', po_number: 'PO-50' } }
    }
  ]);
  t.mock.method(db.ShopPaymentTransactions, 'findAndCountAll', async options => {
    shopRows.push(options);
    return {
      count: 1,
      rows: [
        {
          id: '801',
          shop_id: '7',
          transaction_number: 'TX-801',
          verification_status: 'PENDING',
          payment_amount: '50.00',
          payment_method: 'CASH',
          remarks: 'Counter receipt',
          Shop: { id: '7', shop_code: 'S-7', shop_name: 'Shop 7', area: { area_name: 'Central', association_id: '2' } }
        }
      ]
    };
  });

  await assert.rejects(
    financeRead.listSupplierPayments({ accessScope: { associationId: '2' }, query: { purchase_order_id: 'abc' } }),
    { statusCode: 400 }
  );
  await assert.rejects(
    financeRead.listShopPayments({ accessScope: { associationId: '2' }, query: { verification_status: 'INVALID' } }),
    { statusCode: 400 }
  );

  const sp = await financeRead.listSupplierPayments({
    accessScope: { associationId: '2' },
    query: { purchase_order_id: '50', verification_status: 'verified' }
  });
  assert.equal(sp.items.length, 1);
  assert.equal(sp.items[0].purchase_order_id, '50');
  assert.equal(sp.pagination.total, 1);
  assert.equal(supplierRows[0].where.payment_status, 'VERIFIED');

  const sh = await financeRead.listShopPayments({
    accessScope: { associationId: '2' },
    query: { purchase_order_id: '50', verification_status: 'pending' }
  });
  assert.equal(sh.items.length, 1);
  assert.equal(sh.items[0].purchase_order_id, '50');
  assert.equal(sh.pagination.total, 1);
  assert.equal(shopRows[0].where.verification_status, 'PENDING');
});

test('Batch 1: shopFinanceRead listPayments & paymentDetail enrich allocations and skip lookup when empty', async t => {
  const shopFinance = require('../src/services/shopFinanceRead.service');
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => callback(tx));

  let allocCalls = 0;
  let paymentList = [];
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => paymentList);
  t.mock.method(db.ShopPaymentTransactions, 'findOne', async () => ({
    id: '41',
    shop_id: '7',
    transaction_number: 'TX-41',
    payment_method: 'CASH',
    payment_amount: '25.00',
    payment_date: '2026-12-01',
    verification_status: 'VERIFIED',
    remarks: 'Paid at desk'
  }));
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => {
    allocCalls += 1;
    return [
      {
        id: '91',
        shop_payment_transaction_id: '41',
        shop_po_liability_id: '11',
        allocation_purpose: 'FINAL_SETTLEMENT',
        allocated_amount: '25.00',
        ShopPOLiability: { id: '11', purchase_order_id: '50' }
      }
    ];
  });

  const empty = await shopFinance.listPayments({ accessScope: { shopIds: ['7'] } });
  assert.deepEqual(empty, []);
  assert.equal(allocCalls, 0);

  paymentList = [{
    id: '41',
    shop_id: '7',
    transaction_number: 'TX-41',
    payment_method: 'CASH',
    payment_amount: '25.00',
    payment_date: '2026-12-01',
    verification_status: 'VERIFIED',
    remarks: 'Paid at desk'
  }];
  const listed = await shopFinance.listPayments({ accessScope: { shopIds: ['7'] } });
  assert.equal(listed.length, 1);
  assert.equal(listed[0].remarks, 'Paid at desk');
  assert.equal(listed[0].purchase_order_id, '50');
  assert.deepEqual(listed[0].purchase_order_ids, ['50']);
  assert.equal(listed[0].allocations.length, 1);

  const detail = await shopFinance.paymentDetail({ params: { paymentId: '41' }, accessScope: { shopIds: ['7'] } });
  assert.equal(detail.remarks, 'Paid at desk');
  assert.equal(detail.purchase_order_id, '50');
  assert.equal(detail.allocations.length, 1);
});

test('Batch 1: notifications service enforces recipient, association, and shop scope on list and markRead', async t => {
  const notifications = require('../src/services/notifications.service');
  let markedRead = null;
  const rows = [
    {
      id: '1',
      user_id: '14',
      delivery_status: 'SENT',
      read_at: null,
      Notification: {
        id: '101',
        notification_type: 'ORDER_DISPATCHED',
        title: 'Dispatched',
        message: JSON.stringify({ association_id: '2', shop_id: '7', text: 'Your order dispatched' }),
        related_entity_type: 'PURCHASE_ORDER',
        related_entity_id: '50',
        priority: 'NORMAL',
        created_at: '2026-12-03T10:00:00Z',
        creator: { id: '1', association_id: '2' }
      },
      async update(values) {
        markedRead = values;
        Object.assign(this, values);
      }
    },
    {
      id: '2',
      user_id: '14',
      delivery_status: 'SENT',
      read_at: null,
      Notification: {
        id: '102',
        notification_type: 'ORDER_DISPATCHED',
        title: 'Other shop',
        message: JSON.stringify({ association_id: '2', shop_id: '99' }),
        priority: 'NORMAL',
        creator: { id: '1', association_id: '2' }
      }
    },
    {
      id: '3',
      user_id: '14',
      delivery_status: 'SENT',
      read_at: null,
      Notification: {
        id: '103',
        notification_type: 'SYSTEM',
        title: 'Other association',
        message: 'plain message',
        priority: 'LOW',
        creator: { id: '99', association_id: '9' }
      }
    }
  ];

  t.mock.method(db.NotificationRecipients, 'findAll', async () => rows);
  t.mock.method(db.NotificationRecipients, 'findOne', async ({ where }) =>
    rows.find(r => r.Notification.id === String(where.notification_id) && r.user_id === String(where.user_id)) || null
  );

  const shopReq = {
    user: { id: '14' },
    accessScope: { associationId: '2', roleCodes: ['SHOP_OWNER'], shopIds: ['7'] },
    query: { unread: 'true' }
  };
  const listed = await notifications.listNotifications(shopReq);
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0].id, '101');
  assert.equal(listed.unread_count, 1);

  await assert.rejects(
    notifications.markNotificationRead({ ...shopReq, params: { id: '102' } }),
    { statusCode: 404, message: 'Notification not found.' }
  );
  await assert.rejects(
    notifications.markNotificationRead({ ...shopReq, params: { id: '103' } }),
    { statusCode: 404, message: 'Notification not found.' }
  );

  const updated = await notifications.markNotificationRead({ ...shopReq, params: { id: '101' } });
  assert.equal(updated.id, '101');
  assert.equal(updated.read, true);
  assert.equal(markedRead.delivery_status, 'READ');
});

test('Priority B: financial summary completeness diagnostics verify coverage, freshness, reconciliation and keep policy fail-closed', async t => {
  const { assessShopLiabilityCompleteness } = require('../src/services/shopFinancialSummary.service');
  const t1 = new Date('2026-12-05T10:00:00.000Z');
  const t0 = new Date('2026-12-05T09:00:00.000Z');
  const t2 = new Date('2026-12-05T11:00:00.000Z');

  let state = {
    liabilities: [{
      id: '11', purchase_order_id: '50', allocated_goods_value: '100.00',
      allocated_transport_amount: '10.00', other_charges: '0.00', total_liability: '110.00',
      verified_advance_amount: '30.00', total_paid_amount: '0.00', outstanding_amount: '80.00',
      status: 'OPEN', last_calculated_at: t1, PurchaseOrder: { id: '50', status: 'ISSUED', updated_at: t0 },
    }],
    issuedAllocs: [{
      id: '201', po_item_id: '301', updated_at: t0,
      purchaseOrderItem: { id: '301', purchase_order_id: '50', purchaseOrder: { id: '50', status: 'ISSUED', updated_at: t0 } },
    }],
    revisions: [],
    transportAllocs: [{
      id: '401', po_allocation_id: '201', updated_at: t0,
      PurchaseOrderAllocation: { id: '201', purchaseOrderItem: { purchase_order_id: '50' } },
    }],
    pendingTransport: [],
    advances: [{ id: '501', purchase_order_id: '50', status: 'VERIFIED', updated_at: t0 }],
    advancePayments: [{ id: '601', shop_advance_id: '501', verification_status: 'VERIFIED', updated_at: t0 }],
    excessReqs: [],
    payments: [],
    paymentAllocs: [],
    excessCredits: [],
    reversals: [],
    discrepancies: [],
  };

  t.mock.method(db.sequelize, 'transaction', async (options, cb) => cb(tx));
  t.mock.method(db.ShopPOLiabilities, 'findAll', async () => state.liabilities);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => state.issuedAllocs);
  t.mock.method(db.PurchaseOrderRevisions, 'findAll', async () => state.revisions);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => state.transportAllocs);
  t.mock.method(db.TransportCharges, 'findAll', async () => state.pendingTransport);
  t.mock.method(db.ShopAdvances, 'findAll', async () => state.advances);
  t.mock.method(db.ShopAdvancePayments, 'findAll', async () => state.advancePayments);
  t.mock.method(db.ShopAdvanceExcessRequests, 'findAll', async () => state.excessReqs);
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => state.payments);
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => state.paymentAllocs);
  t.mock.method(db.ShopAccountTransactions, 'findAll', async () => state.excessCredits);
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async () => state.reversals);
  t.mock.method(db.DeliveryDiscrepancies, 'findAll', async () => state.discrepancies);

  // Clean technical state still keeps liability/guidance fail-closed under missing business policy
  const cleanRes = await getShopFinancialSummary({
    accessScope: { associationId: '2', shopOwnerStatus: 'OPERATIONAL', shopIds: ['7'] },
    query: { include_completeness: '1' },
  });
  assert.equal(cleanRes.liability.status, 'unavailable');
  assert.equal(cleanRes.payment_guidance.status, 'unavailable');
  assert.equal(cleanRes.completeness_evidence.technical_checks_passed, true);
  assert.equal(cleanRes.completeness_evidence.can_expose_liability_total, false);
  assert.equal(cleanRes.completeness_evidence.policy_authority.authorized, false);

  // Dirty state: uncalculated issued PO + stale transport + paid timestamp overwrite risk + reversal + discrepancy
  state.issuedAllocs.push({
    id: '202', po_item_id: '302', updated_at: t2,
    purchaseOrderItem: { id: '302', purchase_order_id: '51', purchaseOrder: { id: '51', status: 'ISSUED', updated_at: t2 } },
  });
  state.transportAllocs[0].updated_at = t2;
  state.liabilities[0].total_paid_amount = '20.00';
  state.payments = [{ id: '701', payment_amount: '20.00', verification_status: 'VERIFIED' }];
  state.paymentAllocs = [{ id: '801', shop_payment_transaction_id: '701', shop_po_liability_id: '11', allocated_amount: '20.00' }];
  state.reversals = [{ id: '901' }];
  state.discrepancies = [{ id: '902' }];

  const dirtyEvidence = await assessShopLiabilityCompleteness('7', { transaction: tx });
  assert.equal(dirtyEvidence.technical_checks_passed, false);
  assert.deepEqual(dirtyEvidence.source_coverage.missing_liability_po_ids, ['51']);
  assert.deepEqual(dirtyEvidence.projection_freshness.stale_liability_po_ids, ['50']);
  assert.deepEqual(dirtyEvidence.projection_freshness.timestamp_overwrite_risk_po_ids, ['50']);
  assert.equal(dirtyEvidence.reversals_and_corrections.clear, false);
  assert.equal(dirtyEvidence.reversals_and_corrections.reversal_count, 1);
  assert.equal(dirtyEvidence.reversals_and_corrections.discrepancy_count, 1);
});

test('Workstream A1: calculateShopLiabilitiesForOrder includes PARTIALLY_PAID advances capped at required amount while excluding PENDING/foreign', async t => {
  const advances = [
    { shop_id: '7', purchase_order_id: '50', status: 'PARTIALLY_PAID', required_advance_amount: '30.00', verified_paid_amount: '12.50' },
    { shop_id: '7', purchase_order_id: '50', status: 'VERIFIED', required_advance_amount: '20.00', verified_paid_amount: '25.00' },
    { shop_id: '7', purchase_order_id: '50', status: 'PENDING', required_advance_amount: '50.00', verified_paid_amount: '50.00' },
    { shop_id: '8', purchase_order_id: '50', status: 'PARTIALLY_PAID', required_advance_amount: '30.00', verified_paid_amount: '15.00' }
  ];
  let created = null;
  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({ id: '50', po_number: 'PO-50', status: 'ISSUED' }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: '500' }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [
    { id: '10', shop_id: '7', status: 'ACTIVE', allocated_goods_value: '100.00' }
  ]);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAll', async ({ where }) => {
    const allowed = where.status[db.Sequelize.Op.in];
    assert.deepEqual(allowed, ['VERIFIED', 'PARTIALLY_PAID']);
    return advances.filter(a => a.shop_id === where.shop_id && a.purchase_order_id === where.purchase_order_id && allowed.includes(a.status));
  });
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  t.mock.method(db.ShopPOLiabilities, 'create', async data => {
    created = { id: '7', ...data };
    return created;
  });
  t.mock.method(db.AuditLogs, 'create', async () => {});

  const rows = await calculateShopLiabilitiesForOrder(finance);
  assert.equal(rows.length, 1);
  // 12.50 (PARTIALLY_PAID) + min(25.00, 20.00) (VERIFIED) = 32.50; PENDING and shop 8 excluded
  assert.equal(created.verified_advance_amount, '32.50');
  assert.equal(created.outstanding_amount, '67.50');
});

test('Workstream A2: listSupplierPayments exposes partial reversals and net_allocated_amount while preserving gross allocated_amount', async t => {
  const financeRead = require('../src/services/financeRead.service');
  let reversalQueries = 0;

  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async () => [
    {
      id: '601',
      supplier_payment_transaction_id: '501',
      supplier_invoice_id: '701',
      allocated_amount: '100.00',
      allocation_date: '2026-12-03',
      SupplierInvoice: {
        id: '701',
        purchase_order_id: '50',
        invoice_number: 'INV-701',
        invoice_total: '100.00',
        invoice_status: 'VERIFIED',
        PurchaseOrder: { id: '50', po_number: 'PO-50', status: 'ISSUED' }
      }
    },
    {
      id: '602',
      supplier_payment_transaction_id: '501',
      supplier_invoice_id: '702',
      allocated_amount: '50.00',
      allocation_date: '2026-12-03',
      SupplierInvoice: {
        id: '702',
        purchase_order_id: '50',
        invoice_number: 'INV-702',
        invoice_total: '50.00',
        invoice_status: 'VERIFIED',
        PurchaseOrder: { id: '50', po_number: 'PO-50', status: 'ISSUED' }
      }
    }
  ]);
  t.mock.method(db.SupplierPaymentTransactions, 'findAndCountAll', async () => ({
    count: 1,
    rows: [
      {
        id: '501',
        supplier_organization_id: '9',
        payment_number: 'SP-501',
        payment_status: 'VERIFIED',
        payment_amount: '150.00',
        payment_method: 'BANK_TRANSFER',
        SupplierOrganization: { id: '9', supplier_code: 'SUP-9', organization_name: 'Supplier Nine' }
      }
    ]
  }));
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async options => {
    reversalQueries += 1;
    assert.deepEqual(options.where.supplier_payment_allocation_id, ['601', '602']);
    return [
      {
        id: '9101',
        supplier_payment_allocation_id: '601',
        reversal_amount: '25.50',
        reversal_reason: 'Shortage credit note',
        reversed_by: '20',
        reversed_at: '2026-12-04T10:00:00.000Z'
      },
      {
        id: '9102',
        supplier_payment_allocation_id: '601',
        reversal_amount: '10.00',
        reversal_reason: 'Damaged batch adjustment',
        reversed_by: '20',
        reversed_at: '2026-12-05T10:00:00.000Z'
      }
    ];
  });

  const res = await financeRead.listSupplierPayments({
    accessScope: { associationId: '2' },
    query: {}
  });
  assert.equal(reversalQueries, 1);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].payment_amount, '150.00');
  assert.equal(res.items[0].reversed_amount, '35.50');
  assert.equal(res.items[0].net_allocated_amount, '114.50');
  assert.equal(res.items[0].allocations[0].allocated_amount, '100.00');
  assert.equal(res.items[0].allocations[0].reversed_amount, '35.50');
  assert.equal(res.items[0].allocations[0].net_allocated_amount, '64.50');
  assert.equal(res.items[0].allocations[0].reversals.length, 2);
  assert.equal(res.items[0].allocations[1].allocated_amount, '50.00');
  assert.equal(res.items[0].allocations[1].reversed_amount, '0.00');
  assert.equal(res.items[0].allocations[1].net_allocated_amount, '50.00');
  assert.deepEqual(res.items[0].allocations[1].reversals, []);

  // Empty allocations should not invoke SupplierPaymentAllocationReversals.findAll
  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async () => []);
  const empty = await financeRead.listSupplierPayments({ accessScope: { associationId: '2' }, query: {} });
  assert.deepEqual(empty.items, []);
  assert.equal(reversalQueries, 1);
});

test('Workstream A6/A7: openExcessRequests detects APPROVED and REFUND_EXECUTED and verifyShopPayment preserves last_calculated_at', async t => {
  const { assessShopLiabilityCompleteness } = require('../src/services/shopFinancialSummary.service');
  const { Op } = db.Sequelize;
  let capturedExcessWhere = null;
  const calcAt = new Date('2026-12-01T08:00:00.000Z');

  t.mock.method(db.sequelize, 'transaction', async (optsOrCb, maybeCb) => {
    const cb = typeof optsOrCb === 'function' ? optsOrCb : maybeCb;
    return cb(tx);
  });
  t.mock.method(db.ShopPOLiabilities, 'findAll', async () => []);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => []);
  t.mock.method(db.PurchaseOrderRevisions, 'findAll', async () => []);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => []);
  t.mock.method(db.TransportCharges, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAll', async () => []);
  t.mock.method(db.ShopAdvancePayments, 'findAll', async () => []);
  t.mock.method(db.ShopAdvanceExcessRequests, 'findAll', async ({ where }) => {
    capturedExcessWhere = where;
    return [
      { id: '901', shop_advance_id: '10', status: 'APPROVED' },
      { id: '902', shop_advance_id: '11', status: 'REFUND_EXECUTED' }
    ];
  });
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => []);
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopAccountTransactions, 'findAll', async () => []);
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async () => []);
  t.mock.method(db.DeliveryDiscrepancies, 'findAll', async () => []);

  const evidence = await assessShopLiabilityCompleteness('7', { transaction: tx });
  assert.deepEqual(capturedExcessWhere.status[Op.in], ['REQUESTED', 'APPROVED', 'ADJUSTMENT_AVAILABLE', 'REFUND_EXECUTED']);
  assert.equal(capturedExcessWhere.status[Op.in].includes('COMMITTEE_APPROVED'), false);
  assert.deepEqual(evidence.reconciliation_completion.open_excess_request_ids, ['901', '902']);
  assert.equal(evidence.reconciliation_completion.complete, false);
  assert.equal(evidence.technical_checks_passed, false);

  const f = ledgerFixture(t);
  f.seed(s => { s.liabilities[0].last_calculated_at = calcAt; });
  await submitShopPayment(submit('0.20'));
  await verifyShopPayment(finance);
  assert.equal(new Date(f.snapshot().liabilities[0].last_calculated_at).toISOString(), calcAt.toISOString());
  assert.ok(f.snapshot().liabilities[0].updated_at instanceof Date);
});
