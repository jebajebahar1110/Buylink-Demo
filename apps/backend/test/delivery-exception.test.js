'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const service = require('../src/services/deliveryException.service');
const router = require('../src/routes/deliveryReceipt.routes');

const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const req = {
  params: { discrepancyId: 9 }, accessScope: { associationId: 2 }, user: { id: 5 },
  body: { outcome: 'SUPPLIER_DEDUCTION_RECOMMENDED' }
};

test('only a permitted Purchasing Officer passes the resolution route guards', () => {
  const path = '/purchasing/delivery-discrepancies/:discrepancyId/resolution';
  const route = router.stack.find(layer => layer.route?.path === path).route;
  for (const [code, permission, expected] of [
    ['PURCHASING_OFFICER', true, 200], ['PURCHASING_OFFICER', false, 403],
    ['FINANCE_OFFICER', true, 403], ['SHOP_OWNER', true, 403], ['ASSOCIATION_ADMIN', true, 403]
  ]) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json() {} };
    const request = { user: { roles: [{ code }], permissions: permission ? [{ code: 'discrepancies.review' }] : [] } };
    for (const { handle } of route.stack.slice(2, -1)) {
      handle(request, res, () => {});
      if (res.code !== 200) break;
    }
    assert.equal(res.code, expected);
  }
});

test('a foreign association cannot resolve a discrepancy', async t => {
  t.mock.method(db.sequelize, 'transaction', fn => fn(transaction));
  t.mock.method(db.DeliveryDiscrepancies, 'findOne', async ({ include }) => {
    let node = include[0].include[1];
    while (node.include) node = node.include[0];
    assert.equal(node.where.association_id, 2);
    return null;
  });
  const write = t.mock.method(db.DiscrepancyResolutions, 'create', async () => assert.fail('Unexpected write'));
  await assert.rejects(service.resolve(req), { statusCode: 404 });
  assert.equal(write.mock.callCount(), 0);
});

test('authorized deduction recommendation creates a scoped handoff and never posts finance records', async t => {
  t.mock.method(db.sequelize, 'transaction', fn => fn(transaction));
  t.mock.method(db.DeliveryDiscrepancies, 'findOne', async () => ({
    id: 9, discrepancy_type: 'QUANTITY_MISMATCH', shopReceiptItem: {
      id: 8, shopReceipt: { id: 7, shop_id: 6 },
      deliveryBatchItem: { deliveryBatch: { id: 4, deliverySchedule: { purchaseOrder: { id: 3 } } } }
    }
  }));
  let status = 'OPEN';
  t.mock.method(db.DeliveryDiscrepancies, 'findByPk', async (id, options) => {
    assert.equal(options.lock, 'UPDATE');
    return { status, update: async values => { status = values.status; } };
  });
  t.mock.method(db.DiscrepancyResolutions, 'create', async (values, options) => {
    assert.equal(values.resolved_by, 5);
    assert.equal(options.transaction, transaction);
    return { id: 10 };
  });
  t.mock.method(db.Users, 'findAll', async options => {
    assert.deepEqual(options.where, { association_id: 2, status: 'ACTIVE' });
    assert.equal(options.include[0].where.role_code, 'FINANCE_OFFICER');
    return [{ id: 11 }];
  });
  t.mock.method(db.Notifications, 'create', async (values, options) => {
    const source = JSON.parse(values.message);
    assert.equal(source.purchase_order_id, 3);
    assert.equal(source.shop_receipt_id, 7);
    assert.equal(source.resolution_id, 10);
    assert.equal(options.transaction, transaction);
    return { id: 12 };
  });
  t.mock.method(db.NotificationRecipients, 'bulkCreate', async rows => {
    assert.deepEqual(rows, [{ notification_id: 12, user_id: '11' }]);
  });
  t.mock.method(db.AuditLogs, 'create', async () => {});
  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected live database query'));
  assert.equal((await service.resolve(req)).id, 10);
  assert.equal(status, 'RESOLVED');
  await assert.rejects(service.resolve(req), { statusCode: 409 });
  assert.equal(db.Notifications.create.mock.callCount(), 1);
});

test('officer inbox suppresses other-association and other-recipient notices', async t => {
  t.mock.method(db.NotificationRecipients, 'findAll', async options => {
    assert.equal(options.where.user_id, 5);
    return [2, 99].map(association_id => ({
      id: association_id, Notification: { message: JSON.stringify({ association_id }) }
    }));
  });
  assert.deepEqual((await service.purchasingInbox(req)).map(row => row.id), [2]);
});

