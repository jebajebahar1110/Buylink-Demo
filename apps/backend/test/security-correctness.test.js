'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const { requireRoleAssignmentOnCreate } = require('../src/middlewares/auth');
const { listShopPurchaseOrders, listPurchaseOrders } = require('../src/services/purchaseOrder.service');

test('both user creation routes require role assignment permission when assigning roles', () => {
  for (const name of ['admin', 'organization']) {
    const router = require('../src/routes/' + name + '.routes');
    const route = router.stack.find(layer => layer.route?.path === '/users' && layer.route.methods.post).route;
    const guard = route.stack.at(-2).handle;
    assert.equal(guard, requireRoleAssignmentOnCreate);
    const field = name === 'admin' ? 'role_ids' : 'role_codes';
    const res = { status(code) { this.code = code; return this; }, json() {} };
    const req = { body: { [field]: [1] }, user: { permissions: [{ code: 'users.manage' }] } };
    guard(req, res, () => assert.fail('Role assignment must be denied'));
    assert.equal(res.code, 403);
    req.user.permissions.push({ code: 'roles.assign' });
    let passed = false;
    guard(req, res, () => { passed = true; });
    assert.equal(passed, true);
    delete req.body[field];
    req.user.permissions.pop();
    passed = false;
    guard(req, res, () => { passed = true; });
    assert.equal(passed, true);
  }
});

test('shop PO queries exclude master totals while retaining own allocations and officer totals', async t => {
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.RFQs, 'findAll', async () => [{ id: 3 }]);
  const mock = t.mock.method(db.PurchaseOrders, 'findAll', async () => []);
  const req = { query: {}, accessScope: { associationId: 1, shopIds: [4] } };
  await listShopPurchaseOrders(req);
  const [shop] = mock.mock.calls[0].arguments;
  assert.deepEqual(shop.attributes.exclude, ['total_goods_value']);
  const lines = shop.include.find(item => item.as === 'items');
  assert.deepEqual(lines.attributes.exclude, ['ordered_quantity', 'line_total']);
  assert.equal(lines.include.find(item => item.as === 'allocations').where.shop_id[db.Sequelize.Op.in][0], 4);
  await listPurchaseOrders(req);
  const [officer] = mock.mock.calls[1].arguments;
  assert.equal(officer.attributes, undefined);
  assert.equal(officer.include.find(item => item.as === 'items').attributes, undefined);
});

test('PO detail compares exact cycle IDs across associations', async t => {
  const { getPurchaseOrderDetails } = require('../src/services/purchaseOrder.service');
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: '9007199254740992' }]);
  const foreign = { rfq: { purchasing_cycle_id: '9007199254740993' } };
  t.mock.method(db.PurchaseOrders, 'findOne', async () => foreign);
  const req = { accessScope: { associationId: 1 } };
  await assert.rejects(getPurchaseOrderDetails(req, 2), { statusCode: 404 });
  foreign.rfq.purchasing_cycle_id = '9007199254740992';
  assert.equal(await getPurchaseOrderDetails(req, 2), foreign);
});

test('Association authentication rejects absent, unsigned-by-us, expired and not-yet-valid sessions before user lookup', async t => {
  const jwt = require('jsonwebtoken');
  const { authenticate } = require('../src/middlewares/auth');
  const prior = process.env.JWT_SECRET;
  const key = 'synthetic-association-test-key';
  process.env.JWT_SECRET = key;
  t.after(() => {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  });
  const claims = { sub: '7', accountType: 'ASSOCIATION' };
  const findUser = t.mock.method(db.Users, 'findOne', async () => null);
  for (const token of [
    null,
    jwt.sign(claims, key),
    jwt.sign(claims, key, { expiresIn: -1 }),
    jwt.sign(claims, key, { expiresIn: 120, notBefore: 60 }),
    jwt.sign(claims, 'synthetic-wrong-key', { expiresIn: 120 }),
    jwt.sign({ ...claims, sub: 7 }, key, { expiresIn: 120 })
  ]) {
    const req = { headers: token ? { authorization: 'Bearer ' + token } : {} };
    const res = { status(code) { this.code = code; return this; }, json() {} };
    await authenticate(req, res, () => assert.fail('Invalid session must not proceed'));
    assert.equal(res.code, 401);
  }
  assert.equal(findUser.mock.callCount(), 0);
  const res = { status(code) { this.code = code; return this; }, json() {} };
  await authenticate({ headers: { authorization: 'Bearer ' + jwt.sign(claims, key, { expiresIn: 120 }) } },
    res, () => assert.fail('Inactive or missing user must not proceed'));
  assert.equal(res.code, 401);
  assert.deepEqual(findUser.mock.calls[0].arguments[0].where, { id: '7', status: 'ACTIVE' });
});

test('supplier login and authentication do not grant operational access to rejected organizations', async t => {
  const jwt = require('jsonwebtoken');
  const { login } = require('../src/services/supplierAuth.service');
  const { authenticateSupplier } = require('../src/middlewares/supplierAuth');
  const prior = process.env.JWT_SECRET;
  const key = 'synthetic-supplier-test-key';
  process.env.JWT_SECRET = key;
  t.after(() => {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  });
  const findUser = t.mock.method(db.SupplierUsers, 'findOne', async () => ({
    id: '8', supplier_organization_id: '9', organization: { status: 'REJECTED' }
  }));
  assert.equal(await login('example@test.invalid', 'fixture-only'), null);
  const claims = { sub: '8', accountType: 'SUPPLIER', supplierOrganizationId: '9' };
  const token = jwt.sign(claims, key, { expiresIn: 120 });
  const res = { status(code) { this.code = code; return this; }, json() {} };
  await authenticateSupplier({ headers: { authorization: 'Bearer ' + token } },
    res, () => assert.fail('Rejected organization must not authenticate'));
  assert.equal(res.code, 403);
  assert.equal(findUser.mock.calls[0].arguments[0].where.status, 'ACTIVE');
});

test('login limiter counts the socket IP across requests despite forged forwarding headers', async t => {
  const app = require('../src/app');
  const { handle } = app.router.stack.find(layer => layer.handle.name === 'limitLoginAttempts');
  assert.equal(app.get('trust proxy'), false);
  function attempt(remoteAddress, fakeAddress, method = 'POST') {
    const req = Object.create(app.request);
    req.socket = { remoteAddress };
    req.headers = { 'x-forwarded-for': fakeAddress };
    req.method = method;
    let nextCalled = false;
    const res = {
      status(code) { this.code = code; return this; },
      set(name, value) { this[name] = value; return this; },
      json() {}
    };
    handle(req, res, () => { nextCalled = true; });
    return { nextCalled, res, ip: req.ip };
  }

  for (let i = 0; i < 20; i++) {
    const result = attempt('192.0.2.1', '198.51.100.' + (i + 1));
    assert.equal(result.ip, '192.0.2.1');
    assert.equal(result.nextCalled, true);
  }
  const denied = attempt('192.0.2.1', '198.51.100.40');
  assert.equal(denied.nextCalled, false);
  assert.equal(denied.res.code, 429);
  assert.ok(Number(denied.res['Retry-After']) > 0);
  assert.equal(attempt('192.0.2.2', '198.51.100.40').nextCalled, true);
  assert.equal(attempt('192.0.2.1', '198.51.100.40', 'GET').nextCalled, true);
  t.mock.method(Date, 'now', () => Number.MAX_SAFE_INTEGER);
  assert.equal(attempt('192.0.2.1', '198.51.100.40').nextCalled, true);
});

test('shop PO empty scope avoids RFQ and order queries, preserving validation and detail 404', async t => {
  const { getShopPurchaseOrder } = require('../src/services/purchaseOrder.service');
  let cycles = [];
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => cycles);
  const rfqs = t.mock.method(db.RFQs, 'findAll', async () => []);
  const orders = t.mock.method(db.PurchaseOrders, 'findAll', async () => assert.fail('Empty RFQ scope must not query orders'));
  const req = { query: { limit: '20', status: 'issued' }, accessScope: { associationId: 1, shopIds: [4] } };
  assert.deepEqual(await listShopPurchaseOrders(req), []);
  assert.equal(rfqs.mock.callCount(), 0);
  await assert.rejects(listShopPurchaseOrders({ ...req, query: { status: 'invalid 1' } }), { statusCode: 400 });
  await assert.rejects(getShopPurchaseOrder(req, '5'), { statusCode: 404 });
  cycles = [{ id: 2 }];
  assert.deepEqual(await listShopPurchaseOrders(req), []);
  assert.deepEqual(rfqs.mock.calls[0].arguments[0].where.purchasing_cycle_id[db.Sequelize.Op.in], [2]);
  assert.equal(orders.mock.callCount(), 0);
});
