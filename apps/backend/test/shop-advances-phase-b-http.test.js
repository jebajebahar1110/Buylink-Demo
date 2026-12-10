'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('Phase B HTTP routes enforce RBAC, Committee recommendation-only boundary, and FO approval authority', async t => {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  const sign = sub =>
    jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });

  const fo1Token = sign('41');
  const fo2Token = sign('42');
  const committeeToken = sign('71');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 1,
    full_name: 'Actor',
    email: 'actor@buylink.invalid',
    status: 'ACTIVE',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (Number(where.user_id) === 71) {
      return [{
        role: {
          id: 5,
          role_code: 'ASSOCIATION_COMMITTEE',
          permissions: [
            { permission_code: 'shop_advances.view' },
            { permission_code: 'shop_advances.committee_review' }
          ]
        }
      }];
    }
    return [{
      role: {
        id: 4,
        role_code: 'FINANCE_OFFICER',
        permissions: [
          { permission_code: 'shop_advances.view' },
          { permission_code: 'shop_advances.excess.request' },
          { permission_code: 'shop_advances.excess.decide' },
          { permission_code: 'shop_advances.adjustment.apply' },
          { permission_code: 'shop_advances.refund.execute' },
          { permission_code: 'shop_advances.refund.verify' }
        ]
      }
    }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.Shops, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);

  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', async fn => fn(tx));

  const advance = {
    id: '55',
    shop_id: '8',
    purchase_order_id: '50',
    required_advance_amount: '3000.00',
    verified_paid_amount: '4000.00',
    Shop: { id: '8', area: { association_id: '1' }, shop_code: 'S-8', shop_name: 'Shop 8' },
    PurchaseOrder: { id: '50', po_number: 'PO-50', status: 'ISSUED' }
  };
  let reqRow = null;

  t.mock.method(db.ShopAdvances, 'findAll', async () => [advance]);
  t.mock.method(db.ShopAdvances, 'findByPk', async () => advance);
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  t.mock.method(db.ShopAdvanceExcessRequests, 'findAll', async () => (reqRow ? [reqRow] : []));
  t.mock.method(db.ShopAdvanceExcessRequests, 'findOne', async () => null);
  t.mock.method(db.ShopAdvanceExcessRequests, 'create', async data => {
    reqRow = { id: '801', ...data, Shop: advance.Shop, ShopAdvance: advance, async update(v) { Object.assign(this, v); } };
    return reqRow;
  });
  t.mock.method(db.ShopAdvanceExcessRequests, 'findByPk', async () => reqRow);
  t.mock.method(db.ShopCredits, 'create', async data => ({ id: '301', ...data }));
  t.mock.method(db.ShopAccountTransactions, 'create', async data => data);
  t.mock.method(db.AuditLogs, 'create', async () => ({}));

  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  const call = (method, path, token, body) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });

  // Committee can read excess list
  const listRes = await call('GET', '/finance/shop-advances/excess', committeeToken);
  assert.equal(listRes.status, 200);

  // FO1 creates request
  const createRes = await call('POST', '/finance/shop-advances/55/excess-requests', fo1Token, {
    resolution_type: 'NEXT_PO_ADJUSTMENT',
    idempotency_key: 'http-idem-801'
  });
  assert.equal(createRes.status, 201);

  // Committee posts optional recommendation
  const commRes = await call('POST', '/finance/shop-advance-requests/801/committee-review', committeeToken, {
    recommendation: 'RECOMMEND_APPROVE',
    comment: 'Looks good'
  });
  assert.equal(commRes.status, 200);

  // Committee cannot decide (403)
  const commDecide = await call('POST', '/finance/shop-advance-requests/801/decide', committeeToken, {
    decision: 'APPROVE'
  });
  assert.equal(commDecide.status, 403);

  // FO2 approves (200)
  const approveRes = await call('POST', '/finance/shop-advance-requests/801/decide', fo2Token, {
    decision: 'APPROVE'
  });
  assert.equal(approveRes.status, 200);
});
