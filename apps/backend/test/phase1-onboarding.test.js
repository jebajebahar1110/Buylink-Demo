'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const admin = require('../src/services/admin.service');
const adminSupplier = require('../src/services/adminSupplier.service');
const organization = require('../src/services/organization.service');

async function startServer() {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}/api/v1` };
}

function mockAuth(t, roleCode) {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase1-test-secret';
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 4,
    full_name: 'Admin Tester',
    email: 'admin@test.invalid',
    status: 'ACTIVE',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async () => [{
    role: {
      id: 12,
      role_code: roleCode,
      role_name: roleCode,
      permissions: []
    }
  }]);
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  return jwt.sign({ sub: '1', accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });
}

test('adminSupplier.createSupplier creates APPROVED supplier org, ACTIVE user without exposing hash, and handles duplicates', async t => {
  const orgs = [];
  const users = [];
  const history = [];

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected direct SQL query'));
  t.mock.method(db.sequelize, 'transaction', async (_opts, work) => work({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(bcrypt, 'hash', async raw => `hashed:${raw}`);
  t.mock.method(db.SupplierOrganizations, 'findOne', async ({ where }) => {
    if (where.supplier_code) return orgs.find(o => o.supplier_code === where.supplier_code) || null;
    if (where.registration_number) return orgs.find(o => o.registration_number === where.registration_number) || null;
    return null;
  });
  t.mock.method(db.SupplierUsers, 'findOne', async ({ where }) => users.find(u => u.email === where.email) || null);
  t.mock.method(db.SupplierOrganizations, 'create', async values => {
    const org = { id: orgs.length + 1, ...values, created_at: '2026-12-06T08:00:00.000Z', dataValues: values };
    orgs.push(org);
    return org;
  });
  t.mock.method(db.SupplierUsers, 'create', async values => {
    const user = { id: users.length + 1, ...values };
    users.push(user);
    return user;
  });
  t.mock.method(db.SupplierApprovalHistory, 'create', async values => {
    history.push(values);
    return { id: history.length, ...values };
  });

  await assert.rejects(
    adminSupplier.createSupplier({ supplier_code: 'SUP-1', password: 'short' }, { id: 9 }),
    { statusCode: 400 }
  );
  await assert.rejects(
    adminSupplier.createSupplier({ supplier_code: 'SUP-1', status: 'PENDING_APPROVAL' }, { id: 9 }),
    { statusCode: 400 }
  );

  const created = await adminSupplier.createSupplier({
    supplier_code: 'sup-p1-01',
    organization_name: 'Phase 1 Partner Foods',
    registration_number: 'REG-P1-01',
    email: 'Org@Phase1.invalid',
    phone: '+94112000111',
    address: '12 Main St',
    contact_person: 'Asha Silva',
    user_email: 'Asha@Phase1.invalid',
    password: 'StrongPassword123!'
  }, { id: 9 });

  assert.equal(created.supplierCode, 'SUP-P1-01');
  assert.equal(created.status, 'APPROVED');
  assert.equal(created.contactPerson, 'Asha Silva');
  assert.equal(created.users.length, 1);
  assert.equal(created.users[0].email, 'asha@phase1.invalid');
  assert.equal('password_hash' in created.users[0], false);
  assert.equal(history.length, 1);
  assert.equal(history[0].decision, 'APPROVED');

  await assert.rejects(
    adminSupplier.createSupplier({
      supplier_code: 'SUP-P1-01',
      organization_name: 'Duplicate Code',
      email: 'dup@phase1.invalid',
      phone: '+94110000000',
      contact_person: 'Dup User',
      password: 'StrongPassword123!'
    }, { id: 9 }),
    { statusCode: 409 }
  );
});

test('POST /api/v1/admin/suppliers rejects unauthenticated and non-ASSOCIATION_ADMIN callers', async t => {
  const { server, baseUrl } = await startServer();
  try {
    const unauth = await fetch(`${baseUrl}/admin/suppliers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(unauth.status, 401);

    const token = mockAuth(t, 'PURCHASING_OFFICER');
    const forbidden = await fetch(`${baseUrl}/admin/suppliers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{}'
    });
    assert.equal(forbidden.status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('admin.createUser returns 409 on duplicate email and organization.listUsers includes authorizedShops', async t => {
  t.mock.method(db.sequelize, 'transaction', async cb => cb({}));
  t.mock.method(db.Users, 'findOne', async () => ({ id: 99, email: 'dup@demo.invalid' }));
  await assert.rejects(
    admin.createUser(4, 1, { full_name: 'Dup', email: 'DUP@demo.invalid', password: 'Password123!', role_ids: [11] }),
    { statusCode: 409 }
  );

  let capturedInclude = null;
  t.mock.method(db.Users, 'findAll', async opts => {
    capturedInclude = opts.include;
    return [];
  });
  await organization.listUsers({ user: { association_id: 4 } });
  assert.ok(capturedInclude.some(inc => inc.as === 'authorizedShops' && inc.through?.where?.status === 'ACTIVE'));
});
