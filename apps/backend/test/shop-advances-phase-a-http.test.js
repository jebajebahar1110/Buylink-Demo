'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('Phase A Shop Advance HTTP routes enforce RBAC, CHEQUE rejection, verification, and manual SLA sweep', async t => {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  const sign = sub =>
    jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });

  const shopToken = sign('30');
  const financeToken = sign('40');
  const adminToken = sign('10');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 1,
    full_name: 'Test Actor',
    email: 'actor@buylink.invalid',
    status: 'ACTIVE',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (Number(where.user_id) === 30) {
      return [{ role: { id: 6, role_code: 'SHOP_OWNER', permissions: [
        { permission_code: 'shop.payments.submit' }, { permission_code: 'shop.payments.read' }
      ] } }];
    }
    if (Number(where.user_id) === 40) {
      return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'shop_payments.verify' }] } }];
    }
    return [{ role: { id: 1, role_code: 'ASSOCIATION_ADMIN', permissions: [{ permission_code: 'shop_payments.verify' }] } }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async ({ where }) => (Number(where.user_id) === 30 ? [{ shop_id: 8 }] : []));
  t.mock.method(db.Shops, 'findAll', async () => [{ id: 8, area_id: 5, status: 'ACTIVE' }]);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);

  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', async fn => fn(tx));

  const advance = {
    id: '55',
    shop_id: '8',
    Shop: { id: '8', area: { association_id: '1' } },
    required_advance_amount: '30.00',
    verified_paid_amount: '0.00',
    outstanding_advance_amount: '30.00',
    status: 'PENDING',
    async update(values) { Object.assign(this, values); }
  };
  let paymentRow = null;

  t.mock.method(db.ShopAdvances, 'findByPk', async () => advance);
  t.mock.method(db.ShopAdvancePayments, 'findOne', async () => null);
  t.mock.method(db.ShopAdvancePayments, 'findAll', async () => []);
  t.mock.method(db.ShopAdvancePayments, 'create', async data => {
    paymentRow = { id: '701', ...data, async update(values) { Object.assign(this, values); } };
    return paymentRow;
  });
  t.mock.method(db.ShopAdvancePayments, 'findByPk', async () => paymentRow);
  t.mock.method(db.AuditLogs, 'create', async () => ({}));

  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  const req = (path, token, body) =>
    fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

  const list = t.mock.method(db.ShopAdvances, 'findAll', async ({ where, attributes, limit, offset }) => {
    assert.deepEqual(where, { shop_id: ['8'] });
    assert.ok(attributes.includes('outstanding_advance_amount'));
    assert.ok(!attributes.includes('shop_id'));
    assert.equal(limit, 20);
    assert.equal(offset, 0);
    return [{ id: '55', outstanding_advance_amount: '30.00' }];
  });
  const listPath = `${baseUrl}/payments/my-shop/advances?limit=20`;
  const ownAdvances = await fetch(listPath, { headers: { Authorization: `Bearer ${shopToken}` } });
  assert.equal(ownAdvances.status, 200);
  assert.deepEqual((await ownAdvances.json()).data, [{ id: '55', outstanding_advance_amount: '30.00' }]);
  const deniedAdvances = await fetch(listPath, { headers: { Authorization: `Bearer ${financeToken}` } });
  assert.equal(deniedAdvances.status, 403);
  assert.equal(list.mock.callCount(), 1);

  // CHEQUE rejected with 400
  const chequeRes = await req('/payments/my-shop/advances', shopToken, {
    shop_advance_id: '55',
    payment_reference_number: 'ADV-CHQ-1',
    payment_method: 'CHEQUE',
    evidence_reference: 'CHQ-1',
    payment_amount: '30.00',
    payment_date: '2026-12-03'
  });
  assert.equal(chequeRes.status, 400);

  // BANK_TRANSFER accepted as PENDING
  const submitRes = await req('/payments/my-shop/advances', shopToken, {
    shop_advance_id: '55',
    payment_reference_number: 'ADV-BNK-701',
    payment_method: 'BANK_TRANSFER',
    evidence_reference: 'SLIP-701',
    payment_amount: '30.00',
    payment_date: '2026-12-03'
  });
  assert.equal(submitRes.status, 201);
  const submitJson = await submitRes.json();
  assert.equal(submitJson.data.verification_status, 'PENDING');

  // Non-FINANCE_OFFICER rejected with 403
  const forbiddenVerify = await req('/finance/shop-advance-payments/701/verify', adminToken, {
    decision: 'VERIFIED'
  });
  assert.equal(forbiddenVerify.status, 403);

  // FINANCE_OFFICER verifies payment -> advance becomes VERIFIED
  const verifyRes = await req('/finance/shop-advance-payments/701/verify', financeToken, {
    decision: 'VERIFIED',
    verification_remarks: 'Confirmed'
  });
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json();
  assert.equal(verifyJson.data.advance.status, 'VERIFIED');

  // Manual SLA sweep RBAC + 200
  const forbiddenSweep = await req('/finance/shop-advances/escalate-overdue', adminToken, {});
  assert.equal(forbiddenSweep.status, 403);
  const sweepRes = await req('/finance/shop-advances/escalate-overdue', financeToken, {});
  assert.equal(sweepRes.status, 200);
});
