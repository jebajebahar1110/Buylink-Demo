'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('authenticated HTTP boundaries for shop, association and supplier routes', async t => {
  const previous = process.env.JWT_SECRET;
  const secret = randomBytes(32);
  process.env.JWT_SECRET = secret.toString('hex');
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  const sign = (claims, options = {}) => jwt.sign({ jti: randomUUID(), tokenVersion: 1, ...claims }, process.env.JWT_SECRET, { expiresIn: 60, ...options });
  const shop = sign({ sub: '1', accountType: 'ASSOCIATION' });
  const unpermitted = sign({ sub: '2', accountType: 'ASSOCIATION' });
  const wrongRole = sign({ sub: '3', accountType: 'ASSOCIATION' });
  const supplier = sign({ sub: '4', accountType: 'SUPPLIER', supplierOrganizationId: '50' });
  const jwtOptions = { algorithm: 'HS384' };
  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected access to the database'));
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => where.id === '5' ? null : ({
    id: Number(where.id), association_id: where.id === '9' ? null : 10,
    full_name: 'Test user', password_hash: 'fixture-only', token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => where.user_id === 6 ? [] : [{
    role: { id: 1, role_code: where.user_id === 3 ? 'FINANCE_OFFICER' : [8, 9].includes(where.user_id) ? 'ASSOCIATION_ADMIN' : 'SHOP_OWNER',
      permissions: where.user_id === 2 ? [] : [{ permission_code: 'shop.orders.read' }, { permission_code: 'shop.receipts.create' }, { permission_code: 'shop.payments.read' }] }
  }]);
  let shopAssignments = [{ shop_id: 20 }];
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => shopAssignments);
  t.mock.method(db.Shops, 'findAll', async () => shopAssignments.map(row => ({ id: row.shop_id, status: 'ACTIVE' })));
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.Areas, 'findAll', async ({ where }) => {
    assert.equal(where.association_id, 10);
    return [{ id: 30 }];
  });
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 40 }]);
  t.mock.method(db.RFQs, 'findAll', async () => [{ id: 60 }]);
  t.mock.method(db.PurchaseOrders, 'findAll', async options => {
    if (options.where.supplier_organization_id) {
      assert.equal(options.where.supplier_organization_id, '50');
      return [];
    }
    const item = options.include.find(entry => entry.as === 'items');
    assert.equal(item.required, true);
    const allocation = item.include.find(entry => entry.as === 'allocations');
    assert.equal(allocation.required, true);
    const allowedShops = allocation.where.shop_id[db.Sequelize.Op.in];
    assert.deepEqual(allowedShops, shopAssignments.length === 1 ? [shopAssignments[0].shop_id] : []);
    const fixture = [{ shop_id: 20, allocated_goods_value: '0.00' }, { shop_id: 21, allocated_goods_value: '17.25' }];
    return !options.where.id || options.where.id === 70
      ? [{ id: 70, items: [{ allocations: fixture.filter(row => allowedShops.includes(row.shop_id)) }] }] : [];
  });
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where }) => ({
    id: where.id, supplier_organization_id: where.id === '7' ? '9007199254740993' : '50', token_version: 1, organization: { status: 'APPROVED' }
  }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';

  async function check(path, token, expected, options = {}) {
    const response = await fetch(base + path, { ...options, headers: {
      authorization: 'Bearer ' + token, ...options.headers
    } });
    assert.equal(response.status, expected, path);
    return response.json();
  }

  assert.equal((await fetch(base + '/missing-route')).status, 404);
  assert.equal((await fetch(base + '/auth/login', { method: 'POST' })).status, 400);
  const administrator = sign({ sub: '8', accountType: 'ASSOCIATION' });
  const missing = await check('/catalogue/categories', administrator, 400, { method: 'POST' });
  assert.match(missing.message, /required/i);
  t.mock.method(db.ProductCategories, 'findAll', async () => []);
  await check('/catalogue/categories', administrator, 200);
  const unscopedAdministrator = sign({ sub: '9', accountType: 'ASSOCIATION' });
  const denied = await check('/catalogue/categories', unscopedAdministrator, 403);
  assert.equal(denied.message, 'User is not linked to an association.');
  await check('/catalogue/categories', unscopedAdministrator, 403, { method: 'POST' });
  assert.equal(db.ProductCategories.findAll.mock.callCount(), 1);
  const badBody = await check('/auth/login', shop, 400, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '[]'
  });
  assert.equal(badBody.message, 'Request body must be an object.');
  const malformed = await check('/auth/login', shop, 400, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: 'fixture-marker'
  });
  assert.equal(malformed.message, 'Malformed request body.');
  const me = await check('/auth/me', shop, 200);
  assert.equal(me.data.user.password_hash, undefined);
  assert.equal(me.data.accessScope.associationId, 10);
  assert.deepEqual(me.data.accessScope.shopIds, [20]);
  assert.equal(me.data.accessScope.shopOwnerStatus, 'OPERATIONAL');
  t.mock.method(db.sequelize, 'transaction', async (options, callback) => callback({}));
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async options => {
    assert.equal(options.where.shop_id, '20');
    return [];
  });
  const summary = await check('/payments/my-shop/financial-summary', shop, 200);
  assert.equal(summary.data.liability.status, 'unavailable');
  assert.deepEqual(summary.data.pending.by_liability, []);
  await check('/payments/my-shop/financial-summary', unpermitted, 403);
  await check('/payments/my-shop/financial-summary', wrongRole, 403);
  await check('/auth/me', 'invalid', 401);
  assert.equal((await fetch(base + '/auth/me')).status, 401);
  await check('/auth/me', jwt.sign({ sub: '1', accountType: 'ASSOCIATION' }, randomBytes(32)), 401);
  await check('/auth/me', sign({ accountType: 'ASSOCIATION' }), 401);
  await check('/auth/me', sign({ sub: '5', accountType: 'ASSOCIATION' }), 401);
  await check('/auth/me', sign({ sub: '6', accountType: 'ASSOCIATION' }), 403);
  await check('/supplier/purchase-orders', sign({ accountType: 'SUPPLIER' }), 401);
  await check('/supplier/purchase-orders', sign({ sub: '7', accountType: 'SUPPLIER',
    supplierOrganizationId: '9007199254740992' }), 401);
  await check('/auth/me', sign({ sub: '1', accountType: 'ASSOCIATION' }, { expiresIn: -1 }), 401);
  await check('/auth/me', sign({ sub: '1', accountType: 'ASSOCIATION' }, jwtOptions), 401);
  await check('/auth/me', supplier, 401);
  await check('/supplier/purchase-orders', shop, 401);
  await check('/supplier/purchase-orders', supplier, 200);
  await check('/supplier/purchase-orders', sign({ sub: '4', accountType: 'SUPPLIER', supplierOrganizationId: '51' }), 401);
  const current = await check('/purchase-orders/my-shop?status=issued&limit=10&offset=0', shop, 200);
  const legacy = await check('/shop/purchase-orders', shop, 200);
  assert.deepEqual(current.data, legacy.data);
  assert.deepEqual(current.data[0].items[0].allocations, [{ shop_id: 20, allocated_goods_value: '0.00' }]);
  const manipulated = await check('/purchase-orders/my-shop?shop_id=21', shop, 200);
  assert.deepEqual(manipulated.data[0].items[0].allocations, [{ shop_id: 20, allocated_goods_value: '0.00' }]);
  shopAssignments = [{ shop_id: 21 }];
  const secondShop = await check('/purchase-orders/my-shop?shop_id=20', shop, 200);
  assert.deepEqual(secondShop.data[0].items[0].allocations, [{ shop_id: 21, allocated_goods_value: '17.25' }]);
  shopAssignments = [{ shop_id: 20 }];
  await check('/purchase-orders/my-shop', unpermitted, 403);
  await check('/purchase-orders/my-shop', wrongRole, 403);
  await check('/purchase-orders/70/my-allocation', shop, 200);
  await check('/purchase-orders/71/my-allocation', shop, 404);
  await check('/purchase-orders/invalid/my-allocation', shop, 400);
  await check('/purchase-orders/my-shop?limit=101', shop, 400);
  await check('/purchase-orders/my-shop?status%5B%5D=issued&status=1%20OR%201%3D1', shop, 400);
  await check('/shop/21/delivery-batches/99/receipts', shop, 403, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
  });
  for (const assignments of [[], [{ shop_id: 20 }, { shop_id: 21 }]]) {
    shopAssignments = assignments;
    const pending = await check('/auth/me', shop, 200);
    assert.deepEqual(pending.data.accessScope.shopIds, []);
    assert.equal(pending.data.accessScope.shopOwnerStatus, 'PENDING');
    await check('/purchase-orders/my-shop', shop, 403);
    await check('/purchasing/cycles', shop, 403);
    await check('/catalogue/products', shop, 403);
    await check('/deliveries/my-shop', shop, 403);
    await check('/payments/my-shop', shop, 403);
  }
});
