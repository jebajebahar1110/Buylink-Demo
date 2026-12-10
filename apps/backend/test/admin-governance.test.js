'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const governanceService = require('../src/services/adminGovernance.service');

test('adminGovernance.service enforces settings validation, protected fields, and audit redaction', async t => {
  const settings = [
    {
      id: 1,
      association_id: 10,
      setting_key: 'currency',
      setting_value: 'LKR',
      description: 'Default currency',
      updated_by: 1,
      updated_at: '2026-12-01T10:00:00.000Z',
      async update(changes) {
        Object.assign(this, changes);
        return this;
      }
    }
  ];
  const audits = [];

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected SQL query'));
  t.mock.method(db.sequelize, 'transaction', async (_opts, work) => work({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.Associations, 'findByPk', async id => ({
    id,
    association_name: 'BuyLink Assoc',
    registration_number: 'REG-1',
    email: 'assoc@buylink.lk',
    phone: '0112223344',
    status: 'ACTIVE'
  }));
  t.mock.method(db.AssociationSettings, 'findAll', async () => settings);
  t.mock.method(db.AssociationSettings, 'findOne', async ({ where }) =>
    settings.find(s => s.association_id === where.association_id && s.setting_key === where.setting_key) || null
  );
  t.mock.method(db.AssociationSettings, 'create', async values => {
    const row = { id: settings.length + 1, updated_at: '2026-12-02T10:00:00.000Z', ...values };
    settings.push(row);
    return row;
  });
  t.mock.method(db.AuditLogs, 'create', async values => {
    audits.push(values);
    return values;
  });

  const read = await governanceService.getAssociationSettings(10);
  assert.equal(read.association.associationName, 'BuyLink Assoc');
  assert.equal(read.items[0].settingKey, 'currency');

  await assert.rejects(
    governanceService.updateAssociationSetting(10, 1, { association_id: 99, setting_key: 'currency', setting_value: 'USD' }),
    err => err.statusCode === 400
  );
  await assert.rejects(
    governanceService.updateAssociationSetting(10, 1, { setting_key: 'bad key!', setting_value: 'USD' }),
    err => err.statusCode === 400
  );

  const updated = await governanceService.updateAssociationSetting(10, 1, {
    setting_key: 'currency',
    setting_value: 'LKR',
    description: 'Updated description'
  });
  assert.equal(updated.settingKey, 'currency');
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, 'ASSOCIATION_SETTING_UPDATED');

  t.mock.method(db.AuditLogs, 'findAndCountAll', async ({ include }) => {
    assert.equal(include[0].where.association_id, 10);
    return {
      count: 1,
      rows: [
        {
          id: 55,
          user_id: 1,
          action: 'USER_UPDATED',
          entity_type: 'user',
          entity_id: 2,
          old_values: JSON.stringify({ email: 'u@x.lk', password_hash: 'secret', token_version: 1 }),
          new_values: JSON.stringify({ status: 'ACTIVE', token: 'jwt-secret' }),
          created_at: '2026-12-02T09:00:00.000Z',
          User: { id: 1, full_name: 'Admin User', email: 'admin@buylink.lk' }
        }
      ]
    };
  });

  const logPage = await governanceService.listAuditLogs(10, { page: 1, limit: 20, action: 'USER_UPDATED' });
  assert.equal(logPage.items.length, 1);
  assert.ok(logPage.items[0].oldValues.includes('[REDACTED]'));
  assert.ok(!logPage.items[0].oldValues.includes('secret'));
  assert.ok(!logPage.items[0].newValues.includes('jwt-secret'));
});

test('HTTP RBAC and read-only enforcement for /admin/settings and /admin/audit-logs', async t => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const sign = sub => jwt.sign({ jti: randomUUID(), tokenVersion: 1, sub, accountType: 'ASSOCIATION' }, process.env.JWT_SECRET, { expiresIn: 60 });
  const adminToken = sign('1');
  const committeeToken = sign('2');
  const purchasingToken = sign('3');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 10,
    full_name: 'Test User',
    password_hash: 'fixture',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    const map = {
      '1': { role_code: 'ASSOCIATION_ADMIN', permissions: [{ permission_code: 'settings.view' }, { permission_code: 'settings.manage' }] },
      '2': { role_code: 'ASSOCIATION_COMMITTEE', permissions: [] },
      '3': { role_code: 'PURCHASING_OFFICER', permissions: [] }
    };
    return [{ role: { id: 1, ...map[String(where.user_id)] } }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.Associations, 'findByPk', async () => ({ id: 10, association_name: 'Assoc', status: 'ACTIVE' }));
  t.mock.method(db.AssociationSettings, 'findAll', async () => []);
  t.mock.method(db.AuditLogs, 'findAndCountAll', async () => ({ rows: [], count: 0 }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  const req = async (path, token, method = 'GET') => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    return res.status;
  };

  assert.equal(await req('/admin/settings', null), 401);
  assert.equal(await req('/admin/settings', committeeToken), 403);
  assert.equal(await req('/admin/settings', adminToken), 200);

  assert.equal(await req('/admin/audit-logs', purchasingToken), 403);
  assert.equal(await req('/admin/audit-logs', committeeToken), 200);
  assert.equal(await req('/admin/audit-logs', adminToken), 200);
  assert.equal(await req('/admin/audit-logs', adminToken, 'DELETE'), 404);
});
