'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('GET /api/v1/finance/shop-advances enforces auth, role, permission, association scope, and pagination', async t => {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  const sign = sub =>
    jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });

  const financeToken = sign('20');
  const financeNoPermToken = sign('21');
  const adminToken = sign('22');
  const purchasingToken = sign('23');
  const committeeToken = sign('24');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: Number(where.id) === 20 ? 9 : 9,
    full_name: 'Test User',
    email: 'test@buylink.invalid',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (where.user_id === 20) {
      return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'shop_advances.view' }] } }];
    }
    if (where.user_id === 21) {
      return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'supplier_invoices.view' }] } }];
    }
    if (where.user_id === 22) {
      return [{ role: { id: 1, role_code: 'ASSOCIATION_ADMIN', permissions: [{ permission_code: 'shop_advances.view' }] } }];
    }
    if (where.user_id === 23) {
      return [{ role: { id: 2, role_code: 'PURCHASING_OFFICER', permissions: [{ permission_code: 'shop_advances.view' }] } }];
    }
    return [{ role: { id: 5, role_code: 'ASSOCIATION_COMMITTEE', permissions: [{ permission_code: 'finance.summary.read' }] } }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);

  let capturedAssociationId = null;
  t.mock.method(db.ShopAdvances, 'findAndCountAll', async options => {
    capturedAssociationId = options.include[0].include[0].where.association_id;
    return {
      count: 0,
      rows: []
    };
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  const unauth = await fetch(`${base}/finance/shop-advances`);
  assert.equal(unauth.status, 401);

  for (const token of [financeNoPermToken, adminToken, purchasingToken, committeeToken]) {
    const res = await fetch(`${base}/finance/shop-advances`, {
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 403);
  }

  const ok = await fetch(`${base}/finance/shop-advances?limit=10&offset=0`, {
    headers: { authorization: `Bearer ${financeToken}` }
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.success, true);
  assert.equal(capturedAssociationId, '9');
  assert.deepEqual(body.data, {
    items: [],
    pagination: { total: 0, limit: 10, offset: 0 }
  });

  const invalidPaging = await fetch(`${base}/finance/shop-advances?limit=999`, {
    headers: { authorization: `Bearer ${financeToken}` }
  });
  assert.equal(invalidPaging.status, 400);
});
