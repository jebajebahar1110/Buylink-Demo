'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const { Op } = db.Sequelize;

test('supplier catalogue HTTP authorization, versioning, validation and history', async t => {
  const secret = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = secret;
  const sign = (sub, supplierOrganizationId) =>
    jwt.sign({ sub, supplierOrganizationId, accountType: 'SUPPLIER', jti: randomUUID(), tokenVersion: 1 }, secret, { expiresIn: 60 });
  const supplierA = sign('1', '10');
  const supplierB = sign('2', '20');
  const rowKey = (org, product) => org + ':' + product;
  const rows = new Map([['20:42', { id: '9', product_id: 42, supplier_organization_id: '20', status: 'ACTIVE', indicative_unit_price: '25.00', currency_code: 'USD' }],
    ['10:43', { id: '10', product_id: 43, supplier_organization_id: '10', status: 'INACTIVE', indicative_unit_price: '50.00', currency_code: 'LKR' }],
    ['10:44', { id: '11', product_id: 44, supplier_organization_id: '10', status: 'ACTIVE', indicative_unit_price: '10.00', currency_code: 'USD',
      supplier_product_code: 'PRIVATE', minimum_order_quantity: '2.000', is_available: false }]]);
  const history = [];
  let transactionTail = Promise.resolve();
  let failsHistory = false;
  let nextId = 20;
  let duplicate = false;
  const entity = record => record && {
    ...record, toJSON: () => ({ ...record }), update: async changes => Object.assign(record, changes)
  };
  t.mock.method(db.sequelize, 'query', () => assert.fail('Unexpected database access'));
  t.mock.method(db.sequelize, 'transaction', (options, work) => {
    const callback = work || options;
    const next = transactionTail.then(async () => {
      const snapshot = structuredClone(rows);
      const historyLength = history.length;
      try { return await callback({ LOCK: { UPDATE: 'UPDATE' } }); }
      catch (error) {
        rows.clear();
        for (const [key, row] of snapshot) rows.set(key, row);
        history.length = historyLength;
        throw error;
      }
    });
    transactionTail = next.catch(() => {});
    return next;
  });
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where }) => ({
    id: where.id, ...{ supplier_organization_id: where.id === '1' ? '10' : '20' }, token_version: 1, organization: { status: 'APPROVED' }
  }));
  t.mock.method(db.Products, 'findOne', async ({ where, lock, transaction }) => {
    assert.equal(lock, 'UPDATE');
    assert.ok(transaction);
    assert.equal(where.status, 'ACTIVE');
    return where.id === 99 ? null : { id: where.id };
  });
  let productFilter;
  t.mock.method(db.Products, 'findAll', async options => { productFilter = options; return []; });
  t.mock.method(db.SupplierProductAvailability, 'findAll', async ({ where }) =>
    [...rows.values()].filter(row => row.supplier_organization_id === where.supplier_organization_id).map(entity));
  t.mock.method(db.SupplierProductAvailability, 'findOne', async ({ where, lock, transaction }) => {
    assert.ok(where.supplier_organization_id && where.product_id);
    if (lock) assert.ok(transaction);
    return entity(rows.get(rowKey(where.supplier_organization_id, where.product_id)));
  });
  t.mock.method(db.SupplierProductAvailability, 'create', async (data, { transaction }) => {
    assert.ok(transaction);
    if (duplicate) throw Object.assign(new Error('Fixture duplicate'), { name: 'SequelizeUniqueConstraintError' });
    const key = rowKey(data.supplier_organization_id, data.product_id);
    assert.equal(rows.has(key), false);
    rows.set(key, { id: String(nextId++), status: 'ACTIVE', currency_code: 'LKR', minimum_order_quantity: null, ...data });
  });
  t.mock.method(db.SupplierProductAvailabilityHistory, 'create', async (entry, { transaction }) => {
    assert.ok(transaction);
    if (failsHistory) throw new Error('Fixture history failure');
    const saved = { ...entry, id: String(nextId++) };
    history.push(saved);
    return saved;
  });
  t.mock.method(db.SupplierProductAvailabilityHistory, 'findOne', async ({ where, transaction }) => {
    assert.ok(transaction);
    return history.findLast(entry => entry.availability_id === where.availability_id);
  });
  t.mock.method(db.SupplierProductAvailabilityHistory, 'findAll', async ({ where, group, limit, order }) => {
    if (group) {
      return where.availability_id[Op.in].flatMap(id => {
        const latest = history.findLast(entry => entry.availability_id === id);
        return latest ? [{ availability_id: id, latest_id: latest.id }] : [];
      });
    }
    assert.deepEqual(order, [['id', 'DESC']]);
    return history.filter(entry => entry.availability_id === where.availability_id &&
      (!where.id || Number(entry.id) < Number(where.id[Op.lt]))).reverse().slice(0, limit);
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); delete process.env.JWT_SECRET; });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  const availability = id => '/supplier/catalogue/products/' + id + '/availability';
  async function request(path, method = 'GET', body, token = supplierA) {
    const response = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, ...(await response.json()) };
  }
  const write = (id, body, token) => request(availability(id), 'PUT', body, token);
  const list = token => request('/supplier/catalogue/availability?supplier_organization_id=20', 'GET', undefined, token);
  const create = { version: null, indicative_unit_price: '123.45', is_available: true, minimum_order_quantity: '1.125' };

  await t.test('own organization list and history only, and central product writes denied', async () => {
    const response = await list();
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.map(row => row.supplier_organization_id), ['10', '10']);
    assert.ok(response.data.every(row => /^[a-f0-9]{64}$/.test(row.version)));
    assert.equal((await request(availability(42) + '/history')).status, 404);
    assert.equal((await request(availability(42) + '/history', 'GET', undefined, supplierB)).status, 200);
    assert.equal((await request('/catalogue/products', 'POST', {}, supplierA)).status, 401);
    assert.equal((await request('/catalogue/products/42', 'PATCH', {}, supplierA)).status, 401);
    assert.equal((await request(availability(42) + '/history', 'POST', {})).status, 404);
  });
  await t.test('central and scoped supplier filters, inactive browse policy and filter validation', async () => {
    assert.equal((await request('/supplier/catalogue/products?search=rice&category_id=3&status=ACTIVE&availability_state=notConfigured')).status, 200);
    assert.equal(productFilter.where.status, 'ACTIVE');
    assert.equal(productFilter.where.category_id, 3);
    assert.equal(productFilter.where[Op.or][0].product_name[Op.like], '%rice%');
    assert.equal(productFilter.where['$supplierAvailability.id$'], null);
    assert.deepEqual(productFilter.include.at(-1).where, { supplier_organization_id: '10' });
    assert.equal(productFilter.include.at(-1).required, false);
    for (const query of ['category_id=0', 'status=bogus', 'availability_state=bogus']) {
      assert.equal((await request('/supplier/catalogue/products?' + query)).status, 400);
    }
    assert.equal((await request('/supplier/catalogue/products?status=INACTIVE')).status, 403);
  });
  await t.test('rejects unsupported fields, malformed decimals, missing setup values and inactive records', async () => {
    for (const extra of [
      { supplier_organization_id: '20' }, { id: '9' }, { status: 'ACTIVE' }, { currency_code: 'USD' }, { quantity: 9 },
      ...[0, -1, null, '1.234', '10000000000000.00', '1e2', 'Infinity', 'NaN', true].map(indicative_unit_price => ({ indicative_unit_price })),
      ...[0, -1, '0.0001', '1000000000.000'].map(minimum_order_quantity => ({ minimum_order_quantity }))
    ]) assert.equal((await write(42, { ...create, ...extra })).status, 400);
    assert.equal((await write(42, { version: null, is_available: true })).status, 400);
    assert.equal((await write(99, create)).status, 404);
    assert.equal((await write(43, create)).status, 403);
    assert.equal(history.length, 0);
  });
  let version;
  await t.test('simultaneous first-time setup yields one row and one conflict; unique-key fallback is controlled', async () => {
    const results = await Promise.all([write(42, create), write(42, create)]);
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
    version = results.find(result => result.status === 201).data.version;
    assert.equal(history.length, 1);
    assert.equal(rows.get('10:42').currency_code, 'LKR');
    assert.equal(rows.get('20:42').indicative_unit_price, '25.00');
    assert.equal((await write(42, { version, indicative_unit_price: '55.00' }, supplierB)).status, 409);
    duplicate = true;
    assert.equal((await write(45, create)).status, 409);
    duplicate = false;
  });
  await t.test('preserves omitted values and currency, clears MOQ, and rejects stale versions', async () => {
    const old = (await list()).data.find(row => row.product_id === 44);
    const saved = await write(44, { version: old.version, indicative_unit_price: '9999999999999.99' });
    assert.equal(saved.status, 201);
    assert.equal(saved.data.indicative_unit_price, '9999999999999.99');
    assert.equal(saved.data.minimum_order_quantity, '2.000');
    assert.equal(saved.data.is_available, false);
    assert.equal(saved.data.currency_code, 'USD');
    assert.equal(saved.data.supplier_product_code, 'PRIVATE');
    assert.notEqual(saved.data.version, old.version);
    assert.equal((await write(44, { version: old.version, is_available: true })).status, 409);
    const cleared = await write(44, { version: saved.data.version, minimum_order_quantity: null });
    assert.equal(cleared.status, 201);
    assert.equal(cleared.data.minimum_order_quantity, null);
  });
  await t.test('history records old and new values with cursor pagination and rolls back a failed insert', async () => {
    const [a, b] = (await request(availability(44) + '/history')).data.items;
    assert.equal(a.previous_moq, '2.000');
    assert.equal(a.new_moq, null);
    assert.equal(a.changed_by_supplier_user_id, '1');
    assert.equal(b.previous_unit_price, '10.00');
    const first = (await request(availability(44) + '/history?limit=1')).data;
    assert.equal(first.next_cursor, a.id);
    assert.equal((await request(availability(44) + '/history?limit=1&before=' + a.id)).data.items[0].id, b.id);
    assert.equal((await request(availability(44) + '/history?limit=101')).status, 400);
    assert.equal((await request(availability(44) + '/history?before=bad')).status, 400);
    assert.equal((await request(availability(44) + '/history', 'GET', undefined, supplierB)).status, 404);
    failsHistory = true;
    try {
      assert.equal((await write(42, { version, indicative_unit_price: '900.00' })).status, 500);
      assert.equal((await write(46, create)).status, 500);
    } finally { failsHistory = false; }
    assert.equal(rows.has('10:46'), false);
    assert.equal(rows.get('10:42').indicative_unit_price, '123.45');
    assert.equal((await list()).data.find(row => row.product_id === 42).version, version);
  });
});
