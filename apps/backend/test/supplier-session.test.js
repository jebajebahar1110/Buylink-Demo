'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');

process.env.NODE_ENV = 'development';
delete process.env.CORS_ORIGIN;
const app = require('../src/app');

test('Supplier session verification and local bearer CORS', async t => {
  const secret = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = secret;
  const claims = { sub: '4', accountType: 'SUPPLIER', supplierOrganizationId: '50' };
  const sign = (changes = {}, options = { expiresIn: 60 }) => jwt.sign({ jti: randomUUID(), tokenVersion: 1, ...claims, ...changes }, secret, options);
  const user = { id: 4, full_name: 'Fixture', email: 'fixture@example.invalid', supplier_organization_id: 50 };
  t.mock.method(db.sequelize, 'query', () => assert.fail('Unexpected database access'));
  t.mock.method(db.SupplierUsers, 'update', () => assert.fail('Unexpected write'));
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where, include }) => {
    assert.equal(where.status, 'ACTIVE');
    assert.equal(include[0].required, true);
    assert.equal(include[0].as, 'organization');
    if (where.id === '5') return null;
    return { ...user, token_version: 1, organization: { organization_name: 'Fixture org',
      status: where.id === '6' ? 'PENDING' : 'APPROVED' },
    update: () => assert.fail('Unexpected last_login_at update') };
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); delete process.env.JWT_SECRET; });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/supplier/auth/me';
  const request = token => fetch(url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });

  await t.test('returns only server-resolved user and organization identity', async () => {
    const response = await request(sign());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true, data: { user: { ...user, organization_name: 'Fixture org', organization_status: 'APPROVED' } }
    });
  });

  const invalid = jwt.sign(JSON.stringify({ ...claims, exp: 'invalid' }), secret);
  for (const [label, token, status] of [
    ['missing token', undefined, 401], ['malformed token', 'malformed', 401],
    ['expired token', sign({}, { expiresIn: -2 }), 401],
    ['wrong account type', sign({ accountType: 'ASSOCIATION' }), 401],
    ['missing exp claim', sign({}, {}), 401], ['invalid exp claim', invalid, 401],
    ['future nbf claim', sign({}, { expiresIn: 120, notBefore: 60 }), 401],
    ['inactive supplier', sign({ sub: '5' }), 401],
    ['organization mismatch', sign({ supplierOrganizationId: '51' }), 401],
    ['ineligible organization', sign({ sub: '6' }), 403]
  ]) {
    await t.test(label, async () => {
      const response = await request(token);
      assert.equal(response.status, status);
      assert.equal((await response.json()).success, false);
    });
  }

  for (const [origin, allowed] of [
    ['http://localhost:5173', true], ['http://localhost:5174', true], ['http://localhost:9999', false]
  ]) {
    await t.test('bearer and JSON preflight from ' + origin, async () => {
      const response = await fetch(url, { method: 'OPTIONS', headers: {
        Origin: origin, 'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,content-type'
      } });
      assert.equal(response.headers.get('access-control-allow-origin'), allowed ? origin : null);
      assert.equal(response.headers.get('access-control-allow-credentials'), null);
      if (allowed) {
        assert.equal(response.status, 204);
        assert.match(response.headers.get('access-control-allow-methods'), /GET/);
        assert.match(response.headers.get('access-control-allow-headers'), /authorization,content-type/i);
      }
      await response.text();
    });
  }
});
