'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const service = require('../src/services/receiptCorrection.service');

function fixture(t) {
  const item = Object.freeze({ id: 1, quantity_accepted: '2.000', quantity_rejected: '1.000',
    quantity_expected: '3.000', quantity_damaged: '0.000' });
  const rows = [];
  // Serialize mock transactions to exercise the retry behavior after the lock.
  let tail = Promise.resolve();
  t.mock.method(db.sequelize, 'transaction', fn => {
    const result = tail.then(() => fn({ LOCK: { UPDATE: 'UPDATE' } }));
    tail = result.catch(() => {});
    return result;
  });
  t.mock.method(db.ShopReceiptItems, 'findOne', async options => {
    const shopReceipt = options.include[0];
    assert.equal(shopReceipt.include[0].include[0].where.association_id, 2);
    return shopReceipt.where.shop_id.includes(3) ? { ...item, shopReceipt: { id: 5, shop_id: 3, delivery_batch_id: 6 } } : null;
  });
  t.mock.method(db.ShopReceiptItems, 'findByPk', async (_id, options) => {
    assert.equal(options.lock, 'UPDATE');
    return item;
  });
  t.mock.method(db.ReceiptCorrections, 'findAll', async () => [...rows]);
  t.mock.method(db.ReceiptCorrections, 'create', async (values, options) => {
    assert.ok(options.transaction);
    const row = { id: 7, ...values };
    rows.push(row);
    return row;
  });
  t.mock.method(db.AuditLogs, 'create', async (values, options) => {
    assert.ok(options.transaction);
    assert.equal(values.action, 'RECEIPT_CORRECTION_REQUESTED');
    assert.equal(JSON.parse(values.new_values).receipt_id, '5');
  });
  return { item, req: { params: { receiptItemId: 1 }, accessScope: { associationId: 2, shopIds: [3] },
    user: { id: 4 }, body: { corrected_accepted_quantity: '3.000', corrected_rejected_quantity: '0.000',
      correction_reason: 'Count was transcribed incorrectly.' } } };
}

test('a correction records actor and original values without changing the receipt', async t => {
  const { req, item } = fixture(t);
  const result = await service.requestCorrection(req);
  assert.equal(result.corrected_by, 4);
  assert.equal(result.verified_by, null);
  assert.equal(result.previous_accepted_quantity, '2.000');
  assert.equal(item.quantity_accepted, '2.000');
  assert.deepEqual(await service.history(req), [result]);
  assert.equal(db.AuditLogs.create.mock.callCount(), 1);
});

test('unassigned shop cannot read or request corrections', async t => {
  const { req } = fixture(t);
  req.accessScope.shopIds = [99];
  await assert.rejects(service.requestCorrection(req), { statusCode: 404 });
  await assert.rejects(service.history(req), { statusCode: 404 });
  assert.equal(db.ReceiptCorrections.create.mock.callCount(), 0);
});

test('duplicate and conflicting submissions serialize to one unverified correction', async t => {
  const { req } = fixture(t);
  const results = await Promise.allSettled([service.requestCorrection(req), service.requestCorrection(req),
    service.requestCorrection({ ...req, body: { ...req.body, corrected_accepted_quantity: '1.000' } })]);
  assert.deepEqual(results.map(row => row.status), ['fulfilled', 'rejected', 'rejected']);
  assert.equal(results[1].reason.statusCode, 409);
  assert.equal(results[2].reason.statusCode, 409);
  assert.equal(db.ReceiptCorrections.create.mock.callCount(), 1);
});

test('audit failure rejects the transaction callback', async t => {
  const { req } = fixture(t);
  db.AuditLogs.create.mock.mockImplementation(async () => { throw new Error('audit unavailable'); });
  await assert.rejects(service.requestCorrection(req), /audit unavailable/);
});


test('failed correction audit leaves no committed request and a retry records only proposed quantities', async t => {
  const { req, item } = fixture(t);
  const committed = [];
  let pending;
  let fail = true;
  db.sequelize.transaction.mock.mockImplementation(async cb => {
    pending = null;
    const result = await cb({ LOCK: { UPDATE: 'UPDATE' } });
    if (pending) committed.push(pending);
    return result;
  });
  db.ReceiptCorrections.findAll.mock.mockImplementation(async () => [...committed]);
  db.ReceiptCorrections.create.mock.mockImplementation(async values => {
    pending = { id: 7, ...values };
    return pending;
  });
  db.AuditLogs.create.mock.mockImplementation(async () => {
    if (fail) throw new Error('fixture audit failure');
  });
  await assert.rejects(service.requestCorrection(req), /fixture audit failure/);
  assert.deepEqual(committed, []);
  fail = false;
  const saved = await service.requestCorrection(req);
  assert.equal(saved.corrected_accepted_quantity, '3.000');
  assert.equal(item.quantity_accepted, '2.000');
  await assert.rejects(service.requestCorrection(req), { statusCode: 409 });
  assert.equal(committed.length, 1);
});
