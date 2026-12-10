'use strict';

// Batch 1 remediation regression tests (offline, mocked models only).
// They validate service calls against the REAL Sequelize model definitions
// (attribute names and association aliases) so schema-shape defects that
// plain mocks previously hid are caught without any database connection.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const db = require('../models');
const advance = require('../src/services/shopAdvance.service');
const excess = require('../src/services/shopAdvanceExcess.service');
const { shopScopeInclude, shopAssociationId } = require('../src/services/shopAssociationScope');

const tx = () => ({ LOCK: { UPDATE: 'UPDATE' } });
const INVALID_AUDIT_KEYS = ['action_type', 'action_by', 'action_at'];

function mockTx(t, transaction) {
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
}

function assertValidAuditRow(row, options, transaction, expected) {
  const allowed = new Set(Object.keys(db.AuditLogs.rawAttributes));
  for (const key of Object.keys(row)) assert.ok(allowed.has(key), `AuditLogs has no attribute "${key}"`);
  for (const key of INVALID_AUDIT_KEYS) assert.ok(!(key in row), `${key} must not be supplied`);
  assert.equal(row.action, expected.action);
  assert.equal(row.entity_type, expected.entityType);
  assert.equal(String(row.entity_id), String(expected.entityId));
  assert.equal(String(row.user_id), String(expected.userId));
  assert.ok(row.created_at instanceof Date);
  assert.ok(row.action.length <= 80, 'action must fit audit_logs.action VARCHAR(80)');
  assert.equal(options.transaction, transaction, 'audit write must use the caller transaction');
  assert.equal(typeof row.new_values, 'string');
  return JSON.parse(row.new_values);
}

// Walk an include tree and verify attributes/aliases exist on the real models.
function assertIncludeMatchesModels(include, owner) {
  const target = include.model || owner.associations[include.association]?.target;
  assert.ok(target, `unknown association "${include.association}" on ${owner.name}`);
  for (const attribute of include.attributes || []) {
    assert.ok(attribute in target.rawAttributes, `${target.name} has no attribute "${attribute}"`);
  }
  for (const key of Object.keys(include.where || {})) {
    assert.ok(key in target.rawAttributes, `${target.name} has no column "${key}" for where`);
  }
  for (const child of include.include || []) assertIncludeMatchesModels(child, target);
}

test('shop scope helper traverses Shop -> Area and never selects shops.association_id', () => {
  assert.ok(!('association_id' in db.Shops.rawAttributes));
  const include = shopScopeInclude({ attributes: ['shop_name'], associationId: '7' });
  assert.ok(!include.attributes.includes('association_id'));
  assert.equal(include.include[0].association, 'area');
  assert.deepEqual(include.include[0].where, { association_id: '7' });
  assert.equal(include.required, true);
  assert.equal(include.include[0].required, true);
  assertIncludeMatchesModels(include, db.ShopAdvances);
  assert.equal(shopAssociationId({ area: { association_id: 7 } }), '7');
  assert.equal(shopAssociationId({ association_id: '7' }), null, 'legacy direct field must not be trusted');
  assert.equal(shopAssociationId(null), null);
});

test('PO-issue advance audit uses valid AuditLogs attributes, JSON metadata and the caller transaction', async t => {
  const transaction = tx();
  const calls = [];
  t.mock.method(db.ShopAdvances, 'findOne', async () => null);
  t.mock.method(db.ShopAdvances, 'create', async data => ({ id: '501', ...data }));
  t.mock.method(db.ShopAdvanceHistory, 'create', async data => data);
  t.mock.method(db.AuditLogs, 'create', async (row, options) => { calls.push({ row, options }); return row; });

  await advance.calculateShopAdvancesForIssuedOrder(
    { id: '77' }, [{ id: '102', shop_id: '9', allocated_goods_value: '100.05' }], '12', transaction, new Date('2026-12-03T06:00:00Z')
  );
  assert.equal(calls.length, 1);
  const metadata = assertValidAuditRow(calls[0].row, calls[0].options, transaction, {
    action: 'SHOP_ADVANCE_CALCULATED', entityType: 'shop_advances', entityId: '501', userId: '12'
  });
  assert.equal(metadata.required_advance_amount, '30.02');
  assert.equal(metadata.purchase_order_id, '77');
  assert.equal(calls[0].row.old_values, null);
});

test('verify advance payment: scoped via Shop -> Area, audit keeps old values, cross-association rejected', async t => {
  const transaction = tx();
  mockTx(t, transaction);
  const captured = [];
  const audits = [];
  const makeAdvance = associationId => ({
    id: '55', shop_id: '8', Shop: { id: '8', area: { id: '2', association_id: associationId } },
    required_advance_amount: '30.00', verified_paid_amount: '0.00', outstanding_advance_amount: '30.00',
    status: 'PENDING', async update(values) { Object.assign(this, values); }
  });
  let current = makeAdvance('1');
  const payment = {
    id: '10', shop_advance_id: '55', payment_amount: '30.00', verification_status: 'PENDING',
    async update(values) { Object.assign(this, values); }
  };
  t.mock.method(db.ShopAdvancePayments, 'findByPk', async () => payment);
  t.mock.method(db.ShopAdvances, 'findByPk', async (id, options) => { captured.push(options); return current; });
  t.mock.method(db.AuditLogs, 'create', async (row, options) => { audits.push({ row, options }); return row; });

  const req = { user: { id: '40' }, associationId: '2', params: { id: '10' }, body: { decision: 'VERIFIED' } };
  await assert.rejects(() => advance.verifyShopAdvancePayment(req), { statusCode: 403 });
  assert.equal(audits.length, 0, 'no audit or state change on cross-association access');
  assert.equal(payment.verification_status, 'PENDING');
  assert.equal(captured[0].transaction, transaction);
  assert.equal(captured[0].lock, 'UPDATE');
  assertIncludeMatchesModels(captured[0].include[0], db.ShopAdvances);
  assert.equal(captured[0].include[0].include[0].association, 'area');

  payment.verification_status = 'VERIFIED';
  await assert.rejects(() => advance.verifyShopAdvancePayment(req), { statusCode: 403 });
  await assert.rejects(
    () => advance.verifyShopAdvancePayment({ ...req, associationId: '1' }),
    { statusCode: 409 }
  );
  current = null; // Required joins return no parent row when Shop or Area is absent.
  await assert.rejects(() => advance.verifyShopAdvancePayment(req), { statusCode: 404 });
  assert.equal(audits.length, 0);
  assert.equal(payment.verification_status, 'VERIFIED');

  payment.verification_status = 'PENDING';
  current = makeAdvance('1');
  await advance.verifyShopAdvancePayment({ ...req, associationId: '1', body: { decision: 'VERIFIED', verification_remarks: 'ok' } });
  assert.equal(audits.length, 1);
  const metadata = assertValidAuditRow(audits[0].row, audits[0].options, transaction, {
    action: 'SHOP_ADVANCE_PAYMENT_VERIFIED', entityType: 'shop_advance_payments', entityId: '10', userId: '40'
  });
  assert.equal(metadata.verification_status, 'VERIFIED');
  assert.deepEqual(JSON.parse(audits[0].row.old_values), { verification_status: 'PENDING' });
});

test('overdue escalation filters by association through Shop -> Area and audits with valid attributes', async t => {
  const transaction = tx();
  mockTx(t, transaction);
  const queries = [];
  const audits = [];
  const payment = {
    id: '701', shop_advance_id: '55', shop_id: '8', payment_reference_number: 'ADV-701', payment_amount: '30.00',
    submitted_by: '30', created_at: new Date('2026-12-02T11:00:00Z'), escalation_notified_at: null,
    Shop: { id: '8', shop_name: 'Lanka Mart', area: { id: '2', association_id: '4' } },
    async update(values) { Object.assign(this, values); }
  };
  t.mock.method(db.ShopAdvancePayments, 'findAll', async options => { queries.push(options); return [payment]; });
  t.mock.method(db.Users, 'findAll', async options => { queries.push({ users: options }); return []; });
  t.mock.method(db.AuditLogs, 'create', async (row, options) => { audits.push({ row, options }); return row; });

  await advance.escalateOverdueAdvanceVerifications({ associationId: '4', now: new Date('2026-12-03T12:00:00Z') });
  assertIncludeMatchesModels(queries[0].include[0], db.ShopAdvancePayments);
  assert.deepEqual(queries[0].include[0].include[0].where, { association_id: '4' });
  assert.equal(queries[0].transaction, transaction);
  assert.deepEqual(queries[1].users.where, { association_id: '4', status: 'ACTIVE' });
  const metadata = assertValidAuditRow(audits[0].row, audits[0].options, transaction, {
    action: 'SHOP_ADVANCE_ESCALATION_MISSING_RECIPIENT', entityType: 'shop_advance_payments', entityId: '701', userId: '30'
  });
  assert.equal(metadata.association_id, '4');
});

test('excess advance list is association-scoped through Shop -> Area', async t => {
  let options;
  t.mock.method(db.ShopAdvances, 'findAll', async o => { options = o; return []; });
  await excess.listExcessShopAdvances({ accessScope: { associationId: '3' } });
  const shopInclude = options.include[0];
  assertIncludeMatchesModels(shopInclude, db.ShopAdvances);
  assert.equal(shopInclude.model, db.Shops);
  assert.deepEqual(shopInclude.include[0].where, { association_id: '3' });
  assert.ok(!shopInclude.attributes.includes('association_id'));
});

test('Phase B writes use valid audit attributes, scoped lookups, caller transaction and reject cross-association access', async t => {
  const transaction = tx();
  mockTx(t, transaction);
  const lookups = [];
  const audits = [];
  const request = associationId => ({
    id: '801', status: 'REQUESTED', Shop: { id: '8', area: { id: '2', association_id: associationId } },
    async update(values) { Object.assign(this, values); }
  });
  let row = request('9');
  t.mock.method(db.ShopAdvanceExcessRequests, 'findByPk', async (id, options) => { lookups.push(options); return row; });
  t.mock.method(db.AuditLogs, 'create', async (auditRow, options) => { audits.push({ auditRow, options }); return auditRow; });
  const req = {
    params: { id: '801' }, user: { id: '71' }, accessScope: { associationId: '1' },
    body: { recommendation: 'COMMENT', comment: 'note' }
  };

  await assert.rejects(() => excess.recordCommitteeReview(req), { statusCode: 403 });
  assert.equal(audits.length, 0);
  assert.equal(row.committee_comment, undefined, 'no mutation for another association');
  assertIncludeMatchesModels(lookups[0].include[0], db.ShopAdvanceExcessRequests);
  assert.equal(lookups[0].transaction, transaction);
  assert.equal(lookups[0].lock, 'UPDATE');

  row = request('1');
  await excess.recordCommitteeReview(req);
  assert.equal(audits.length, 1);
  const metadata = assertValidAuditRow(audits[0].auditRow, audits[0].options, transaction, {
    action: 'SHOP_ADVANCE_COMMITTEE_REVIEWED', entityType: 'shop_advance_excess_requests', entityId: '801', userId: '71'
  });
  assert.equal(metadata.committee_recommendation, 'COMMENT');
});

test('excess request creation checks scope before returning an idempotent replay', async t => {
  const transaction = tx();
  mockTx(t, transaction);
  const lookup = t.mock.method(db.ShopAdvances, 'findByPk', async () => ({
    id: '55', Shop: { id: '8', area: { association_id: '9' } }
  }));
  const replay = t.mock.method(db.ShopAdvanceExcessRequests, 'findOne', async () => ({
    shop_advance_id: '55', resolution_type: 'REFUND'
  }));
  const create = t.mock.method(db.ShopAdvanceExcessRequests, 'create', async () => ({}));
  const audit = t.mock.method(db.AuditLogs, 'create', async () => ({}));
  const req = {
    params: { id: '55' }, user: { id: '42' }, accessScope: { associationId: '1' },
    body: { resolution_type: 'REFUND', idempotency_key: 'request-55' }
  };

  await assert.rejects(() => excess.createExcessRequest(req), { statusCode: 403 });
  assert.equal(lookup.mock.callCount(), 1);
  const [, options] = lookup.mock.calls[0].arguments;
  assertIncludeMatchesModels(options.include[0], db.ShopAdvances);
  assert.equal(options.transaction, transaction);
  assert.equal(options.lock, 'UPDATE');
  assert.equal(replay.mock.callCount(), 0);

  assert.deepEqual(await excess.createExcessRequest({ ...req, accessScope: { associationId: '9' } }), {
    shop_advance_id: '55', resolution_type: 'REFUND'
  });
  assert.equal(replay.mock.callCount(), 1);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(audit.mock.callCount(), 0);
});

test('Phase B decide/apply/refund/verify lookups all traverse Shop -> Area and reject other associations', async t => {
  mockTx(t, tx());
  const requestFor = id => ({ id, status: 'REQUESTED', Shop: { id: '8', area: { association_id: '9' } } });
  const includes = [];
  for (const model of ['ShopAdvanceExcessRequests', 'ShopAdvanceRefunds']) {
    t.mock.method(db[model], 'findByPk', async (id, options) => { includes.push({ model, include: options.include }); return requestFor(id); });
  }
  t.mock.method(db.AuditLogs, 'create', async () => ({}));
  const base = { params: { id: '801' }, user: { id: '42' }, accessScope: { associationId: '1' } };

  await assert.rejects(() => excess.decideExcessRequest({ ...base, body: { decision: 'APPROVE' } }), { statusCode: 403 });
  await assert.rejects(() => excess.applyExcessAdjustment({ ...base, body: { target_purchase_order_id: '61' } }), { statusCode: 403 });
  await assert.rejects(() => excess.executeExcessRefund({
    ...base,
    body: {
      refund_method: 'CASH', refund_reference_number: 'R-1', proof_reference: 'P-1', recipient_name: 'Owner',
      recipient_identification: 'ID-1', refund_date: '2026-12-03'
    }
  }), { statusCode: 403 });
  await assert.rejects(() => excess.verifyExcessRefund({ ...base, body: { decision: 'VERIFIED' } }), { statusCode: 403 });

  assert.deepEqual(includes.map(({ model }) => model), [
    'ShopAdvanceExcessRequests',
    'ShopAdvanceExcessRequests',
    'ShopAdvanceExcessRequests',
    'ShopAdvanceRefunds'
  ]);
  for (const { model, include } of includes) {
    const shopInclude = include.find(item => item.association === 'Shop');
    assertIncludeMatchesModels(shopInclude, db[model]);
    assert.equal(shopInclude.include[0].association, 'area');
  }
});

test('supplier_delivery_proof.read is seeded and every requirePermission route reference is represented in the seed', () => {
  const seed = fs.readFileSync(path.join(__dirname, '../scripts/seed-rbac-permissions.js'), 'utf8');
  const definitions = seed.slice(seed.indexOf('const permissionDefinitions'), seed.indexOf('const rolePermissionMap'));
  const seeded = new Set([...definitions.matchAll(/^\s*\['([a-z0-9_.]+)',/gm)].map(match => match[1]));

  const routesDir = path.join(__dirname, '../src/routes');
  const referenced = new Set();
  for (const file of fs.readdirSync(routesDir).filter(name => name.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(routesDir, file), 'utf8');
    for (const call of source.matchAll(/requirePermission\(([^)]*)\)/g)) {
      for (const code of call[1].matchAll(/'([a-z0-9_.]+)'/g)) referenced.add(code[1]);
    }
  }
  const missing = [...referenced].filter(code => !seeded.has(code));
  assert.deepEqual(missing, [], `route permissions missing from RBAC seed: ${missing.join(', ')}`);
  assert.ok(seeded.has('supplier_delivery_proof.read'));
});

test('supplier_delivery_proof.read is granted only to PURCHASING_OFFICER (approved in 06-api-contract.md)', () => {
  const seed = fs.readFileSync(path.join(__dirname, '../scripts/seed-rbac-permissions.js'), 'utf8');
  const map = seed.slice(seed.indexOf('const rolePermissionMap'), seed.indexOf('async function seed'));
  const roles = [...map.matchAll(/^  ([A-Z_]+): \[([\s\S]*?)\n  \]/gm)];
  const holders = roles.filter(match => match[2].includes("'supplier_delivery_proof.read'")).map(match => match[1]);
  assert.deepEqual(holders, ['PURCHASING_OFFICER']);
  assert.ok(roles.length >= 5);
});
