'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('../models');
const quotes = require('../src/services/rfqQuotation.service');
const errorHandler = require('../src/middlewares/errorHandler');

test('database readiness requires an association administrator and sanitizes failures', async t => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  const sign = sub => jwt.sign({ sub, jti: randomUUID(), tokenVersion: 1, accountType: 'ASSOCIATION' },
    process.env.JWT_SECRET, { expiresIn: 60 });
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id), association_id: 10, full_name: 'Fixture', token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => [{
    role: { id: 1, role_code: String(where.user_id) === '1' ? 'ASSOCIATION_ADMIN' : 'FINANCE_OFFICER', permissions: [] }
  }]);
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  const probe = t.mock.method(db.sequelize, 'authenticate', async () => {});
  const server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/health';

  const liveness = await fetch(base);
  assert.equal(liveness.status, 200);
  assert.equal(probe.mock.callCount(), 0);
  const anonymous = await fetch(base + '/db');
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get('cache-control'), 'no-store');
  assert.equal(probe.mock.callCount(), 0);
  assert.equal((await fetch(base + '/db', { headers: { authorization: 'Bearer ' + sign('2') } })).status, 403);
  assert.equal(probe.mock.callCount(), 0);
  const headers = { authorization: 'Bearer ' + sign('1') };
  const authorized = await fetch(base + '/db', { headers });
  assert.equal(authorized.status, 200);
  assert.equal((await authorized.json()).database, 'connected');
  assert.equal(probe.mock.callCount(), 1);
  probe.mock.mockImplementation(async () => { throw Object.assign(new Error('SECRET-DB-HOST'), { statusCode: 400 }); });
  const unavailable = await fetch(base + '/db', { headers });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { success: false, message: 'Service unavailable.' });
});

test('production CORS fails closed without configuration and login attempts are bounded', async t => {
  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected database query'));
  const previous = { NODE_ENV: process.env.NODE_ENV, CORS_ORIGIN: process.env.CORS_ORIGIN };
  process.env.NODE_ENV = 'production';
  delete process.env.CORS_ORIGIN;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  const origin = { origin: 'https://fixture.invalid' };
  assert.equal((await fetch(url + '/', { headers: origin })).headers.get('access-control-allow-origin'), null);
  for (let i = 0; i < 20; i++) {
    const path = i % 2 ? '/api/v1/supplier/auth/login' : '/api/v1/auth/login';
    const response = await fetch(url + path, { method: 'POST' });
    assert.equal(response.status, 400);
    await response.text();
  }
  const blocked = await fetch(url + '/api/v1/auth/login', { method: 'POST' });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('internal error logs exclude ORM messages and parameters', t => {
  const log = t.mock.method(console, 'error', () => {});
  const res = { status() { return this; }, json() {} };
  errorHandler({ message: 'fixture body', parameters: ['fixture parameter'] }, { method: 'POST' }, res);
  assert.deepEqual(log.mock.calls[0].arguments,
    ['BuyLink request failed', { statusCode: 500, method: 'POST' }]);
});

test('draft save evaluates current status inside its locked supplier transaction', async t => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', run => run(transaction));
  t.mock.method(db.RFQs, 'findOne', async options => { assert.equal(options.lock, 'UPDATE'); return { id: 1, status: 'OPEN' }; });
  t.mock.method(db.RFQSupplierInvitations, 'findOne', async options => {
    assert.equal(options.where.supplier_organization_id, 4);
    if (!options.transaction) return { rfq_id: 1 };
    assert.equal(options.transaction, transaction);
    assert.equal(options.lock, 'UPDATE');
    return { id: 3, response_deadline: new Date(Date.now() + 60000) };
  });
  t.mock.method(db.SupplierQuotations, 'findOne', async options => {
    assert.equal(options.transaction, transaction);
    assert.equal(options.lock, 'UPDATE');
    return { status: 'SUBMITTED' };
  });
  await assert.rejects(quotes.createOrUpdateDraft({ invitation_id: 3 }, { supplier_organization_id: 4 }), { statusCode: 409 });
});

test('revision rejects an already superseded quote using a locked lookup', async t => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', run => run(transaction));
  t.mock.method(db.RFQs, 'findOne', async options => { assert.equal(options.lock, 'UPDATE'); return { id: 1, status: 'OPEN' }; });
  t.mock.method(db.SupplierQuotations, 'findOne', async options => {
    if (!options.transaction) return { invitation: { rfq_id: 1 } };
    assert.equal(options.transaction, transaction);
    assert.equal(options.lock, 'UPDATE');
    assert.equal(options.where.is_current, true);
    assert.equal(options.include[0].where.supplier_organization_id, 4);
    return null;
  });
  await assert.rejects(quotes.reviseQuotation(3, { revision_reason: 'Fixture' }, { supplier_organization_id: 4 }), { statusCode: 404 });
});

test('Priority E: trust proxy isolates forwarded client login limits and production startup checks enforce host/secrets/TLS', async t => {
  const { buildDatabaseConfig } = require('../config/config');
  const { resolveBindHost, validateProductionEnvironment } = require('../src/server');
  const app = require('../src/app');

  const sslConfig = buildDatabaseConfig({
    DB_HOST: 'db.internal', DB_PORT: '3306', DB_NAME: 'buylink_prod',
    DB_USER: 'buylink_app', DB_PASSWORD: 'x', DB_SSL: 'true',
  });
  assert.equal(sslConfig.dialectOptions.ssl.rejectUnauthorized, true);
  assert.equal(buildDatabaseConfig({ DB_PORT: '3306' }).dialectOptions, undefined);

  assert.equal(resolveBindHost({ NODE_ENV: 'development' }), undefined);
  assert.equal(resolveBindHost({ NODE_ENV: 'production' }), '127.0.0.1');
  assert.equal(resolveBindHost({ NODE_ENV: 'production', HOST: '10.0.1.5' }), '10.0.1.5');
  assert.throws(() => validateProductionEnvironment({ NODE_ENV: 'production', JWT_SECRET: 'short' }), /32 characters/);
  assert.doesNotThrow(() => validateProductionEnvironment({
    NODE_ENV: 'production',
    JWT_SECRET: 'a'.repeat(32),
    CORS_ORIGIN: 'https://admin.buylink.example',
    SUPPLIER_PROOF_DIRECTORY: '/var/lib/buylink/proofs',
  }));

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected database query'));
  app.configureTrustProxy('loopback');
  t.after(() => app.configureTrustProxy(false));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;

  for (let i = 0; i < 20; i++) {
    const res = await fetch(url + '/api/v1/auth/login', {
      method: 'POST', headers: { 'x-forwarded-for': '203.0.113.10' },
    });
    assert.equal(res.status, 400);
    await res.text();
  }
  const blockedClient1 = await fetch(url + '/api/v1/auth/login', {
    method: 'POST', headers: { 'x-forwarded-for': '203.0.113.10' },
  });
  assert.equal(blockedClient1.status, 429);

  const client2 = await fetch(url + '/api/v1/auth/login', {
    method: 'POST', headers: { 'x-forwarded-for': '203.0.113.11' },
  });
  assert.equal(client2.status, 400);
});
