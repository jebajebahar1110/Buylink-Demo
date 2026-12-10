'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const { calculateShopLiabilitiesForOrder } = require('../src/services/shopLiability.service');
const { submitShopPayment, verifyShopPayment } = require('../src/services/shopPaymentWorkflow.service');

const tx = { LOCK: { UPDATE: 'UPDATE' } };

test('valid Shop Owner submission, partial & multi-PO allocations, duplicate & scope guards', async t => {
  const liabilities = [
    { id: 1, shop_id: 7, total_liability: '1000.00', verified_advance_amount: '0.00', total_paid_amount: '0.00', status: 'OPEN' },
    { id: 2, shop_id: 7, total_liability: '500.00', verified_advance_amount: '100.00', total_paid_amount: '0.00', status: 'OPEN' }
  ];
  let createdPayment = null;
  let createdAllocations = [];
  const audits = [];

  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.ShopPOLiabilities, 'findAll', async ({ where }) =>
    liabilities.filter(l => where.id.includes(String(l.id)) && String(l.shop_id) === String(where.shop_id))
  );
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopPaymentAllocationReversals, 'findAll', async () => []);
  t.mock.method(db.ShopPaymentTransactions, 'create', async values => {
    if (values.transaction_number === 'DUP-001') {
      const err = new Error('Unique violation');
      err.name = 'SequelizeUniqueConstraintError';
      throw err;
    }
    createdPayment = { id: 99, ...values };
    return createdPayment;
  });
  t.mock.method(db.ShopPaymentAllocations, 'bulkCreate', async rows => {
    createdAllocations = rows;
    return rows;
  });
  t.mock.method(db.AuditLogs, 'create', async row => {
    audits.push(row);
    return row;
  });

  // 1. Valid multi-PO partial allocation
  const res = await submitShopPayment({
    user: { id: 14 },
    accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [7] },
    body: {
      transaction_number: 'SHOP-PAY-001',
      payment_amount: '650.00',
      payment_method: 'BANK_TRANSFER',
      payment_reference: 'REF-001',
      payment_date: '2026-12-01',
      allocations: [
        { shop_po_liability_id: '1', allocated_amount: '400.00' },
        { shop_po_liability_id: '2', allocated_amount: '250.00' }
      ]
    }
  });

  assert.equal(res.id, '99');
  assert.equal(res.verification_status, 'PENDING');
  assert.equal(createdPayment.shop_id, '7');
  assert.equal(createdPayment.verified_by, null);
  assert.equal(createdAllocations.length, 2);
  assert.equal(audits[0].action, 'SHOP_PAYMENT_SUBMITTED');

  // 2. Invalid payment amounts & mismatched sums
  await assert.rejects(
    submitShopPayment({
      user: { id: 14 },
      accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [7] },
      body: {
        transaction_number: 'BAD-1',
        payment_amount: '0.00',
        payment_method: 'CASH',
        payment_date: '2026-12-01',
        allocations: [{ shop_po_liability_id: '1', allocated_amount: '0.00' }]
      }
    }),
    { statusCode: 400 }
  );

  // 3. Reject unexpected client-supplied shop_id
  await assert.rejects(
    submitShopPayment({
      user: { id: 14 },
      accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [7] },
      body: {
        shop_id: 999,
        transaction_number: 'BAD-2',
        payment_amount: '100.00',
        payment_method: 'CASH',
        payment_date: '2026-12-01',
        allocations: [{ shop_po_liability_id: '1', allocated_amount: '100.00' }]
      }
    }),
    { statusCode: 400 }
  );

  // 4. Wrong shop scope (liability not owned by shop 8) -> 404
  await assert.rejects(
    submitShopPayment({
      user: { id: 14 },
      accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [8] },
      body: {
        transaction_number: 'SCOPE-1',
        payment_amount: '100.00',
        payment_method: 'CASH',
        payment_date: '2026-12-01',
        allocations: [{ shop_po_liability_id: '1', allocated_amount: '100.00' }]
      }
    }),
    { statusCode: 404 }
  );

  // 5. Duplicate transaction number -> 409
  await assert.rejects(
    submitShopPayment({
      user: { id: 14 },
      accessScope: { shopOwnerStatus: 'OPERATIONAL', shopIds: [7] },
      body: {
        transaction_number: 'DUP-001',
        payment_amount: '100.00',
        payment_method: 'CASH',
        payment_date: '2026-12-01',
        allocations: [{ shop_po_liability_id: '1', allocated_amount: '100.00' }]
      }
    }),
    { statusCode: 409 }
  );
});

test('Finance Officer verification, rejection, concurrent duplicate check, and atomic rollback', async t => {
  let paymentRow;
  let liability1;
  let liability2;
  const ledgerRows = [];
  const audits = [];
  let failOnAudit = false;

  function resetState() {
    paymentRow = {
      id: 99,
      shop_id: 7,
      transaction_number: 'SHOP-PAY-001',
      payment_amount: '650.00',
      payment_reference: 'REF-001',
      verification_status: 'PENDING',
      async update(vals) { Object.assign(this, vals); }
    };
    liability1 = {
      id: 1, shop_id: 7, total_liability: '1000.00', verified_advance_amount: '0.00',
      total_paid_amount: '0.00', outstanding_amount: '1000.00', status: 'OPEN',
      last_calculated_at: new Date('2026-12-01T00:00:00.000Z'),
      async update(vals) { Object.assign(this, vals); }
    };
    liability2 = {
      id: 2, shop_id: 7, total_liability: '400.00', verified_advance_amount: '0.00',
      total_paid_amount: '0.00', outstanding_amount: '400.00', status: 'OPEN',
      last_calculated_at: new Date('2026-12-01T00:00:00.000Z'),
      async update(vals) { Object.assign(this, vals); }
    };
    ledgerRows.length = 0;
    audits.length = 0;
    failOnAudit = false;
  }

  t.mock.method(db.sequelize, 'transaction', async cb => cb(tx));
  t.mock.method(db.ShopPaymentTransactions, 'findOne', async () => paymentRow);
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => [
    { shop_po_liability_id: 1, allocated_amount: '250.00' },
    { shop_po_liability_id: 2, allocated_amount: '400.00' }
  ]);
  t.mock.method(db.ShopPOLiabilities, 'findAll', async () => [liability1, liability2]);
  t.mock.method(db.ShopAccountTransactions, 'create', async row => { ledgerRows.push(row); return row; });
  t.mock.method(db.AuditLogs, 'create', async row => {
    if (failOnAudit) throw new Error('Simulated audit DB failure');
    audits.push(row);
    return row;
  });

  // 1. Finance Officer VERIFY (partial on #1, full settlement on #2)
  resetState();
  const verified = await verifyShopPayment({
    params: { id: '99' },
    user: { id: 20 },
    accessScope: { associationId: 2 },
    body: { decision: 'VERIFY', remarks: 'Bank slip matched' }
  });
  assert.equal(verified.verification_status, 'VERIFIED');
  assert.equal(liability1.total_paid_amount, '250.00');
  assert.equal(liability1.outstanding_amount, '750.00');
  assert.equal(liability1.status, 'PARTIALLY_PAID');
  assert.equal(liability1.last_calculated_at.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.ok(liability1.updated_at instanceof Date);
  assert.equal(liability2.total_paid_amount, '400.00');
  assert.equal(liability2.outstanding_amount, '0.00');
  assert.equal(liability2.status, 'SETTLED');
  assert.equal(liability2.last_calculated_at.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(ledgerRows.length, 2);
  assert.equal(audits[0].action, 'SHOP_PAYMENT_VERIFIED');

  // 2. Concurrent / duplicate verification rejected with 409
  await assert.rejects(
    verifyShopPayment({
      params: { id: '99' },
      user: { id: 20 },
      accessScope: { associationId: 2 },
      body: { decision: 'VERIFY' }
    }),
    { statusCode: 409 }
  );

  // 3. Finance Officer REJECT leaves liabilities untouched
  resetState();
  const rejected = await verifyShopPayment({
    params: { id: '99' },
    user: { id: 20 },
    accessScope: { associationId: 2 },
    body: { decision: 'REJECT', remarks: 'Invalid reference' }
  });
  assert.equal(rejected.verification_status, 'REJECTED');
  assert.equal(liability1.status, 'OPEN');
  assert.equal(ledgerRows.length, 0);
  assert.equal(audits[0].action, 'SHOP_PAYMENT_REJECTED');

  // 4. Atomic rollback propagation on failure inside transaction
  resetState();
  failOnAudit = true;
  await assert.rejects(
    verifyShopPayment({
      params: { id: '99' },
      user: { id: 20 },
      accessScope: { associationId: 2 },
      body: { decision: 'VERIFY' }
    }),
    /Simulated audit DB failure/
  );
});

test('calculateShopLiabilitiesForOrder derives consistent liability balances', async t => {
  let created = null;
  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({ id: 50, po_number: 'PO-50', status: 'ISSUED' }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: 500 }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [
    { id: 10, shop_id: 7, allocated_goods_value: '1200.00' }
  ]);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => [{ allocated_transport_amount: '150.00' }]);
  t.mock.method(db.ShopAdvances, 'findAll', async () => [{ verified_paid_amount: '350.00' }]);
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  t.mock.method(db.ShopPOLiabilities, 'create', async vals => { created = { id: 88, ...vals }; return created; });
  t.mock.method(db.AuditLogs, 'create', async row => row);

  const rows = await calculateShopLiabilitiesForOrder({
    params: { purchaseOrderId: '50' },
    user: { id: 20 },
    accessScope: { associationId: 2 }
  });
  assert.equal(rows.length, 1);
  assert.equal(created.allocated_goods_value, '1200.00');
  assert.equal(created.allocated_transport_amount, '150.00');
  assert.equal(created.total_liability, '1350.00');
  assert.equal(created.verified_advance_amount, '350.00');
  assert.equal(created.outstanding_amount, '1000.00');
  assert.equal(created.status, 'OPEN');
});

test('calculateShopLiabilitiesForOrder reduces outstanding_amount for PARTIALLY_PAID advances', async t => {
  let created = null;
  t.mock.method(db.sequelize, 'transaction', cb => cb(tx));
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({ id: 50, po_number: 'PO-50', status: 'ISSUED' }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: 500 }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [
    { id: 10, shop_id: 7, allocated_goods_value: '1000.00' }
  ]);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAll', async ({ where }) => {
    assert.deepEqual(where.status[db.Sequelize.Op.in], ['VERIFIED', 'PARTIALLY_PAID']);
    return [{ required_advance_amount: '300.00', verified_paid_amount: '120.00' }];
  });
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  t.mock.method(db.ShopPOLiabilities, 'create', async vals => { created = { id: 89, ...vals }; return created; });
  t.mock.method(db.AuditLogs, 'create', async row => row);

  const rows = await calculateShopLiabilitiesForOrder({
    params: { purchaseOrderId: '50' },
    user: { id: 20 },
    accessScope: { associationId: 2 }
  });
  assert.equal(rows.length, 1);
  assert.equal(created.verified_advance_amount, '120.00');
  assert.equal(created.outstanding_amount, '880.00');
  assert.equal(created.status, 'OPEN');
});

test('HTTP authorization boundaries for POST /payments/my-shop and /finance/shop-payments/:id/verify', async t => {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  const { randomUUID } = require('node:crypto');
  const sign = sub => jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });
  const pendingShopToken = sign('15');
  const financeToken = sign('20');
  const shopToken = sign('14');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id), association_id: 2, full_name: 'Test', email: 't@b.test', token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (where.user_id === 20) {
      return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'shop_payments.verify' }] } }];
    }
    return [{ role: { id: 11, role_code: 'SHOP_OWNER', permissions: [{ permission_code: 'shop.payments.submit' }] } }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async ({ where }) => (where.user_id === 15 ? [] : [{ shop_id: 7 }]));
  t.mock.method(db.Shops, 'findAll', async () => [{ id: 7, area_id: 5, status: 'ACTIVE' }]);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  const post = (path, token, body) =>
    fetch(base + path, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });

  // Pending Shop Owner -> 403
  assert.equal((await post('/payments/my-shop', pendingShopToken, {})).status, 403);
  // Finance Officer calling Shop Owner submit -> 403
  assert.equal((await post('/payments/my-shop', financeToken, {})).status, 403);
  // Shop Owner calling Finance verify -> 403
  assert.equal((await post('/finance/shop-payments/1/verify', shopToken, { decision: 'VERIFY' })).status, 403);
});
