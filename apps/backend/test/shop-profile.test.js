'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('GET /api/v1/shop/my-shop enforces Shop Owner scope and /auth/me includes profile fields', async t => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const sign = sub => jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });
  const operationalToken = sign('14');
  const pendingToken = sign('15');
  const conflictingToken = sign('16');
  const noPermToken = sign('17');
  const financeToken = sign('18');

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected raw SQL query'));
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 2,
    full_name: 'Shop Owner Test',
    email: 'shop@buylink.test',
    phone: '+94770000001',
    created_at: '2026-11-30T10:00:00.000Z',
    password_hash: 'must-not-leak',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (where.user_id === 18) {
      return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'shop.profile.read' }] } }];
    }
    return [{
      role: {
        id: 11,
        role_code: 'SHOP_OWNER',
        permissions: where.user_id === 17 ? [] : [{ permission_code: 'shop.profile.read' }]
      }
    }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async ({ where }) => {
    if (where.user_id === 15) return [];
    if (where.user_id === 16) return [{ shop_id: 7 }, { shop_id: 8 }];
    return [{ shop_id: 7 }];
  });
  t.mock.method(db.ShopUserAssignments, 'findOne', async ({ where }) => ({
    id: 7,
    shop_id: where.shop_id,
    user_id: where.user_id,
    assignment_type: 'OWNER',
    is_primary: true,
    status: 'ACTIVE',
    assigned_at: '2026-11-30T10:48:04.000Z'
  }));
  t.mock.method(db.Shops, 'findAll', async ({ where }) => {
    const ids = where.id[db.Sequelize.Op.in];
    return ids.map(id => ({ id: Number(id), area_id: 5, status: 'ACTIVE' }));
  });
  t.mock.method(db.Shops, 'findOne', async ({ where, include }) => {
    assert.equal(where.id, 7);
    assert.equal(include[0].where.association_id, 2);
    return {
      id: 7,
      shop_code: 'SHOP-MOB-01',
      shop_name: 'Mobile Operational Test Store',
      email: 'store@buylink.test',
      phone: '+94112223344',
      address: '123 Market Road',
      status: 'ACTIVE',
      created_at: '2026-11-30T10:48:04.000Z',
      area: {
        id: 5,
        area_code: 'AREA-MOB-01',
        area_name: 'Mobile Test Area',
        status: 'ACTIVE',
        association: {
          id: 2,
          association_code: 'ASSOC-02',
          association_name: 'BuyLink Test Association',
          email: 'assoc@buylink.test',
          phone: '+94119998877',
          address: '45 Cooperative Way'
        }
      }
    };
  });
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  async function get(path, token) {
    const res = await fetch(base + path, { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, body: await res.json() };
  }

  const meRes = await get('/auth/me', operationalToken);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.phone, '+94770000001');
  assert.equal(meRes.body.data.user.created_at, '2026-11-30T10:00:00.000Z');
  assert.equal(meRes.body.data.user.password_hash, undefined);

  const ok = await get('/shop/my-shop', operationalToken);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.shop.id, 7);
  assert.equal(ok.body.data.shop.shop_name, 'Mobile Operational Test Store');
  assert.equal(ok.body.data.association.association_name, 'BuyLink Test Association');

  assert.equal((await get('/shop/my-shop', pendingToken)).status, 403);
  assert.equal((await get('/shop/my-shop', conflictingToken)).status, 403);
  assert.equal((await get('/shop/my-shop', noPermToken)).status, 403);
  assert.equal((await get('/shop/my-shop', financeToken)).status, 403);
});
