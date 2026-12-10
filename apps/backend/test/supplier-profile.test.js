'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('Supplier Profile HTTP contract and transaction isolation', async t => {
  const key = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = key;
  const sign = (sub = '1', supplierOrganizationId = '10') =>
    jwt.sign({ sub, supplierOrganizationId, accountType: 'SUPPLIER', jti: randomUUID(), tokenVersion: 1 }, key, { expiresIn: 60 });
  const user = { id: '1', supplier_organization_id: '10', full_name: 'Original', email: 'user@example.invalid',
    phone: '+1 (99)', status: 'ACTIVE', token_version: 1, privateField: 'must not leak' };
  const company = { id: '10', organization_name: 'Company', supplier_code: 'SUP-10', registration_number: null,
    email: 'company@example.invalid', phone: '123', address: null, status: 'APPROVED', privateField: 'must not leak' };
  const trx = { LOCK: { UPDATE: 'UPDATE' } };
  const writes = [];
  let nowInactive = false;
  let nowIneligible = false;
  t.mock.method(db.sequelize, 'query', () => assert.fail('Unexpected database I/O'));
  t.mock.method(db.sequelize, 'transaction', async run => run(trx));
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where, include, transaction, lock }) => {
    if (where.id !== user.id || where.status !== 'ACTIVE') return null;
    if (include) return { ...user, organization: company };
    assert.equal(where.supplier_organization_id, company.id);
    if (transaction) {
      assert.equal(transaction, trx);
      assert.equal(lock, 'UPDATE');
      if (nowInactive) return null;
    }
    return user;
  });
  t.mock.method(db.SupplierOrganizations, 'findOne', async ({ where, transaction, lock }) => {
    assert.deepEqual(where, { id: company.id });
    if (transaction) {
      assert.equal(transaction, trx);
      assert.equal(lock, 'UPDATE');
    }
    return nowIneligible ? { ...company, status: 'PENDING_APPROVAL' } : company;
  });
  t.mock.method(db.SupplierUsers, 'update', async (changes, options) => {
    assert.deepEqual(options.where, { id: user.id, supplier_organization_id: company.id, status: 'ACTIVE' });
    assert.equal(options.transaction, trx);
    assert.deepEqual(options.fields, Object.keys(changes));
    assert.ok(options.fields.every(field => ['full_name', 'phone'].includes(field)));
    writes.push(changes);
    Object.assign(user, changes);
    return [1];
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); delete process.env.JWT_SECRET; });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/supplier/profile';
  async function call(method, { body, query = '', token = sign() } = {}) {
    const res = await fetch(url + query, { method, headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json'
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return [res.status, await res.json()];
  }

  await t.test('returns the two exact own-profile projections regardless of query selectors', async () => {
    const [status, payload] = await call('GET', { query: '?supplier_organization_id=20&user_id=2' });
    assert.equal(status, 200);
    const { privateField, ...organization } = company;
    assert.deepEqual(payload, { success: true, data: { organization,
      user: { id: user.id, full_name: user.full_name, email: user.email, phone: user.phone } } });
  });
  await t.test('rejects missing token, different organization and a different user', async () => {
    for (const token of [null, sign('1', '20'), sign('2')]) {
      assert.equal((await call('GET', { token }))[0], 401);
      assert.equal((await call('PATCH', { token, body: { full_name: 'Other' } }))[0], 401);
    }
    assert.equal(writes.length, 0);
  });
  for (const [name, body] of Object.entries({
    blank: { full_name: '  ' }, nameType: { full_name: 5 }, phoneType: { phone: false },
    longName: { full_name: 'x'.repeat(151) }, longPhone: { phone: 'x'.repeat(21) },
    unknown: { status: 'APPROVED' }, empty: {}, userId: { id: '2', full_name: 'Other' },
    organizationId: { supplier_organization_id: '20', phone: '123' }, email: { email: 'x@example.invalid' }
  })) {
    await t.test('rejects ' + name, async () => {
      assert.equal((await call('PATCH', { body }))[0], 400);
      assert.equal(writes.length, 0);
    });
  }
  await t.test('rechecks account and organization eligibility inside the write transaction', async () => {
    nowInactive = true;
    assert.equal((await call('PATCH', { body: { phone: '1' } }))[0], 401);
    nowInactive = false;
    nowIneligible = true;
    assert.equal((await call('PATCH', { body: { phone: '1' } }))[0], 403);
    nowIneligible = false;
    assert.equal(writes.length, 0);
  });
  await t.test('writes only trimmed personal fields and returns the saved projection', async () => {
    const [status, payload] = await call('PATCH', { body: { full_name: '  Updated ', phone: ' +2 (11) ' } });
    assert.equal(status, 200);
    assert.deepEqual(writes[0], { full_name: 'Updated', phone: '+2 (11)' });
    assert.deepEqual(payload.data.user, { id: user.id, full_name: 'Updated', email: user.email, phone: '+2 (11)' });
    assert.deepEqual((await call('GET'))[1], payload);
  });
  await t.test('clears the phone with null or whitespace without changing the name', async () => {
    for (const phone of [null, '  ']) {
      const [status, payload] = await call('PATCH', { body: { phone } });
      assert.equal(status, 200);
      assert.equal(payload.data.user.phone, null);
      assert.equal(payload.data.user.full_name, 'Updated');
      assert.deepEqual(writes.at(-1), { phone: null });
    }
  });
});
