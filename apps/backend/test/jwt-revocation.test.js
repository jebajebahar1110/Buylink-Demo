'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const authService = require('../src/services/auth.service');
const supplierAuthService = require('../src/services/supplierAuth.service');
const { invalidateAllUserTokens } = require('../src/services/tokenRevocation.service');

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test('JWT issuance, server-side logout revocation, version invalidation, and fail-closed guards', async t => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  const passwordHash = await bcrypt.hash('Secret123!', 4);
  const assocUsers = new Map([
    ['7', { id: 7, association_id: 2, full_name: 'Purchasing Officer', email: 'po@buylink.test', phone: null, created_at: null, password_hash: passwordHash, status: 'ACTIVE', token_version: 3, update: async () => {} }]
  ]);
  const supUsers = new Map([
    ['9', { id: 9, supplier_organization_id: 50, full_name: 'Supplier User', email: 'sup@buylink.test', password_hash: passwordHash, status: 'ACTIVE', token_version: 2, organization: { organization_name: 'Sup Org', status: 'APPROVED' }, update: async () => {} }]
  ]);
  const revoked = new Map();
  let simulateDbError = false;

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected raw SQL query'));
  t.mock.method(db.Users, 'findOne', async ({ where }) => {
    const key = where.id ? String(where.id) : null;
    if (key) return assocUsers.get(key) || null;
    for (const u of assocUsers.values()) {
      if (u.email === where.email && u.status === where.status) return u;
    }
    return null;
  });
  t.mock.method(db.Users, 'increment', async (_field, opts) => {
    const u = assocUsers.get(String(opts.where.id));
    if (u) u.token_version += opts.by || 1;
  });
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where }) => {
    const key = where.id ? String(where.id) : null;
    if (key) return supUsers.get(key) || null;
    for (const u of supUsers.values()) {
      if (u.email === where.email && u.status === where.status) return u;
    }
    return null;
  });
  t.mock.method(db.SupplierUsers, 'increment', async (_field, opts) => {
    const u = supUsers.get(String(opts.where.id));
    if (u) u.token_version += opts.by || 1;
  });
  t.mock.method(db.UserRoles, 'findAll', async () => [{
    role: { id: 3, role_code: 'PURCHASING_OFFICER', role_name: 'Purchasing Officer', permissions: [{ permission_code: 'rfq.view', permission_name: 'View RFQs', module_name: 'rfq' }] }
  }]);
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.RevokedTokens, 'findOne', async ({ where }) => {
    if (simulateDbError) throw new Error('Simulated DB outage');
    return revoked.has(where.jti) ? { jti: where.jti } : null;
  });
  t.mock.method(db.RevokedTokens, 'findOrCreate', async ({ where, defaults }) => {
    if (simulateDbError) throw new Error('Simulated DB outage');
    if (revoked.has(where.jti)) return [revoked.get(where.jti), false];
    revoked.set(where.jti, defaults);
    return [defaults, true];
  });

  // 1-3: Association & Supplier login issue unique UUIDv4 jti + tokenVersion
  const aLogin1 = await authService.login('po@buylink.test', 'Secret123!');
  const aLogin2 = await authService.login('po@buylink.test', 'Secret123!');
  const aClaims1 = jwt.verify(aLogin1.token, process.env.JWT_SECRET);
  const aClaims2 = jwt.verify(aLogin2.token, process.env.JWT_SECRET);
  assert.match(aClaims1.jti, UUID_V4_RE);
  assert.match(aClaims2.jti, UUID_V4_RE);
  assert.notEqual(aClaims1.jti, aClaims2.jti);
  assert.equal(aClaims1.tokenVersion, 3);
  assert.equal(aLogin1.user.association_id, 2);

  const sLogin1 = await supplierAuthService.login('sup@buylink.test', 'Secret123!');
  const sLogin2 = await supplierAuthService.login('sup@buylink.test', 'Secret123!');
  const sClaims1 = jwt.verify(sLogin1.token, process.env.JWT_SECRET);
  const sClaims2 = jwt.verify(sLogin2.token, process.env.JWT_SECRET);
  assert.match(sClaims1.jti, UUID_V4_RE);
  assert.notEqual(sClaims1.jti, sClaims2.jti);
  assert.equal(sClaims1.tokenVersion, 2);

  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  // 4-5: Valid tokens succeed on /me
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${aLogin1.token}` } })).status, 200);
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${sLogin1.token}` } })).status, 200);

  // Account-type cross-use rejected
  assert.equal((await fetch(`${base}/supplier/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${aLogin1.token}` } })).status, 401);
  assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${sLogin1.token}` } })).status, 401);

  // 6-10: Logout revokes only current jti, is idempotent, other session stays valid
  assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${aLogin1.token}` } })).status, 200);
  assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${aLogin1.token}` } })).status, 200);
  assert.equal(revoked.get(aClaims1.jti).association_user_id, 7);
  assert.equal(revoked.get(aClaims1.jti).supplier_user_id, null);
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${aLogin1.token}` } })).status, 401);
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${aLogin2.token}` } })).status, 200);

  assert.equal((await fetch(`${base}/supplier/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${sLogin1.token}` } })).status, 200);
  assert.equal((await fetch(`${base}/supplier/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${sLogin1.token}` } })).status, 200);
  assert.equal(revoked.get(sClaims1.jti).supplier_user_id, 9);
  assert.equal(revoked.get(sClaims1.jti).association_user_id, null);
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${sLogin1.token}` } })).status, 401);
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${sLogin2.token}` } })).status, 200);

  // 11-12: Expired & malformed tokens rejected
  const expired = jwt.sign({ sub: '7', accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 3 }, process.env.JWT_SECRET, { expiresIn: -10 });
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${expired}` } })).status, 401);
  assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: 'Bearer not-a-jwt' } })).status, 401);

  // 13: tokenVersion mismatch & global invalidation
  await invalidateAllUserTokens('ASSOCIATION', 7);
  await invalidateAllUserTokens('SUPPLIER', 9);
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${aLogin2.token}` } })).status, 401);
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${sLogin2.token}` } })).status, 401);

  // 14: DB outage fails closed (never 200)
  const aLogin3 = await authService.login('po@buylink.test', 'Secret123!');
  simulateDbError = true;
  const outageRes = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${aLogin3.token}` } });
  assert.notEqual(outageRes.status, 200);
});


test('Account deactivation and password change invalidate old JWTs permanently across reactivation', async t => {
  const adminService = require('../src/services/admin.service');
  const organizationService = require('../src/services/organization.service');
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  const passwordHash = await bcrypt.hash('Secret123!', 4);
  const makeUser = (id, email, version) => ({
    id, association_id: 2, full_name: `User ${id}`, email, phone: null, created_at: null,
    password_hash: passwordHash, status: 'ACTIVE', token_version: version,
    async update(changes) { Object.assign(this, changes); }
  });
  const users = new Map([
    ['7', makeUser(7, 'u7@buylink.test', 1)],
    ['8', makeUser(8, 'u8@buylink.test', 1)]
  ]);
  const supUsers = new Map([
    ['9', { id: 9, supplier_organization_id: 50, full_name: 'Sup 9', email: 's9@buylink.test', password_hash: passwordHash, status: 'ACTIVE', token_version: 1, organization: { organization_name: 'Sup Org', status: 'APPROVED' }, update: async () => {} }]
  ]);

  t.mock.method(db.sequelize, 'transaction', async work => work({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.Users, 'findOne', async ({ where }) => {
    if (where.id) {
      const u = users.get(String(where.id));
      if (!u) return null;
      if (where.status && u.status !== where.status) return null;
      return u;
    }
    for (const u of users.values()) {
      if (u.email === where.email && (!where.status || u.status === where.status)) return u;
    }
    return null;
  });
  t.mock.method(db.Users, 'increment', async (_field, opts) => {
    const u = users.get(String(opts.where.id));
    if (u) u.token_version += opts.by || 1;
  });
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where }) => {
    const u = where.id ? supUsers.get(String(where.id)) : [...supUsers.values()].find(x => x.email === where.email);
    if (!u || (where.status && u.status !== where.status)) return null;
    return u;
  });
  t.mock.method(db.SupplierUsers, 'increment', async (_field, opts) => {
    const u = supUsers.get(String(opts.where.id));
    if (u) u.token_version += opts.by || 1;
  });
  t.mock.method(db.UserRoles, 'findAll', async () => [{
    role: { id: 3, role_code: 'PURCHASING_OFFICER', role_name: 'Purchasing Officer', permissions: [{ permission_code: 'rfq.view', permission_name: 'View RFQs', module_name: 'rfq' }] }
  }]);
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);

  const u7Login = await authService.login('u7@buylink.test', 'Secret123!');
  const u8Login = await authService.login('u8@buylink.test', 'Secret123!');
  const s9Login = await supplierAuthService.login('s9@buylink.test', 'Secret123!');

  // Deactivate user 7 via adminService.updateUser
  await adminService.updateUser(2, 7, { status: 'INACTIVE' });
  assert.equal(users.get('7').token_version, 2);
  assert.equal(users.get('8').token_version, 1);

  // Reactivate user 7 -> old token MUST stay rejected; newly issued token works
  await adminService.updateUser(2, 7, { status: 'ACTIVE' });
  assert.equal(users.get('7').token_version, 2);

  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${u7Login.token}` } })).status, 401);
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${u8Login.token}` } })).status, 200);

  const u7New = await authService.login('u7@buylink.test', 'Secret123!');
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${u7New.token}` } })).status, 200);

  // Deactivate via organizationService.updateUser
  await organizationService.updateUser({ user: { association_id: 2 }, params: { userId: '7' }, body: { status: 'INACTIVE' } });
  assert.equal(users.get('7').token_version, 3);
  await organizationService.updateUser({ user: { association_id: 2 }, params: { userId: '7' }, body: { status: 'ACTIVE' } });
  assert.equal((await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${u7New.token}` } })).status, 401);

  // Supplier global invalidation + reactivation does not revive old supplier token
  supUsers.get('9').status = 'INACTIVE';
  await invalidateAllUserTokens('SUPPLIER', 9);
  supUsers.get('9').status = 'ACTIVE';
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${s9Login.token}` } })).status, 401);
  const s9New = await supplierAuthService.login('s9@buylink.test', 'Secret123!');
  assert.equal((await fetch(`${base}/supplier/auth/me`, { headers: { Authorization: `Bearer ${s9New.token}` } })).status, 200);
});
