'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const service = require('../src/services/deliveryReceipt.service');

const transaction = { LOCK: { UPDATE: 'UPDATE' } };

function deliveryFixture(t, status = 'ISSUED') {
  t.mock.method(db.sequelize, 'transaction', callback => callback(transaction));
  t.mock.method(db.PurchaseOrders, 'findOne', async query => {
    assert.equal(query.lock, transaction.LOCK.UPDATE);
    return query.where.supplier_organization_id === '7' ? { id: 1, status } : null;
  });
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: 3, allocated_quantity: '5.125' }]);
  t.mock.method(db.DeliveryBatchItems, 'findAll', async () => []);
  t.mock.method(db.DeliverySchedules, 'findOrCreate', async () => [{ id: 4 }]);
  t.mock.method(db.DeliveryBatches, 'findOrCreate', async () => [{ id: 5, status: 'DISPATCHED' }]);
  t.mock.method(db.DeliveryBatchItems, 'bulkCreate', async rows => rows);
  t.mock.method(db.AuditLogs, 'create', async (row, options) => {
    assert.equal(row.action, 'DELIVERY_RECORDED');
    assert.equal(options.transaction, transaction);
  });
  return {
    params: { purchaseOrderId: '1' }, supplierUser: { id: 8, supplier_organization_id: 7 },
    body: { batch_number: 1, items: [{ po_allocation_id: 3, quantity_dispatched: '2.125' }] }
  };
}

test('supplier records a partial dispatch and its audit inside the PO lock', async t => {
  const result = await service.recordDelivery(deliveryFixture(t));
  assert.equal(result.items[0].quantity_dispatched, '2.125');
  assert.equal(db.AuditLogs.create.mock.callCount(), 1);
});

test('supplier can dispatch allocations for several shops on one issued PO', async t => {
  const req = deliveryFixture(t);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async ({ where }) => {
    assert.deepEqual(where, { id: ['3', '6'], po_item_id: [2], status: 'ACTIVE' });
    return [{ id: 3, shop_id: 10, allocated_quantity: '5.125' },
      { id: 6, shop_id: 11, allocated_quantity: '3.000' }];
  });
  req.body.items.push({ po_allocation_id: 6, quantity_dispatched: '1.500' });
  const { items } = await service.recordDelivery(req);
  assert.deepEqual(items.map(item => item.po_allocation_id), ['3', '6']);
});

test('draft PO and foreign supplier cannot record deliveries', async t => {
  const req = deliveryFixture(t, 'DRAFT');
  await assert.rejects(service.recordDelivery(req), { statusCode: 409 });
  req.supplierUser.supplier_organization_id = 9;
  await assert.rejects(service.recordDelivery(req), { statusCode: 404 });
  assert.equal(db.DeliveryBatchItems.bulkCreate.mock.callCount(), 0);
});

test('dispatch rejects quantities above the allocation', async t => {
  const req = deliveryFixture(t);
  req.body.items[0].quantity_dispatched = '5.126';
  await assert.rejects(service.recordDelivery(req), { statusCode: 409 });
});

function receiptFixture(t, second = false) {
  t.mock.method(db.sequelize, 'transaction', callback => callback(transaction));
  t.mock.method(db.PurchaseOrders, 'findOne', async query => {
    assert.equal(query.lock, transaction.LOCK.UPDATE);
    return { id: 1, rfq_id: 2, status: 'ISSUED' };
  });
  t.mock.method(db.RFQs, 'findByPk', async () => ({ purchasing_cycle_id: 3 }));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ area_id: 4 }));
  t.mock.method(db.Areas, 'findOne', async () => ({ id: 4 }));
  t.mock.method(db.DeliveryBatches, 'findByPk', async () => ({ delivery_schedule_id: 5, status: 'DISPATCHED' }));
  t.mock.method(db.DeliverySchedules, 'findByPk', async () => ({ purchase_order_id: 1, supplier_organization_id: 7 }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: 6 }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: 7, allocated_quantity: '8.000' }]);
  t.mock.method(db.DeliveryBatchItems, 'findAll', async () => [{
    id: 8, po_allocation_id: 7, quantity_dispatched: '3.000', batch_number: second ? 2 : 1, update: async () => {}
  }]);
  const saved = second ? [{ po_allocation_id: 7, delivery_batch_item_id: 9, quantity_accepted: '4.000' }] : [];
  t.mock.method(db.ShopReceiptItems, 'findAll', async query => {
    assert.equal(query.lock, transaction.LOCK.UPDATE);
    return [...saved];
  });
  t.mock.method(db.ShopReceipts, 'create', async row => ({ ...row, id: 10 }));
  t.mock.method(db.ShopReceiptItems, 'create', async row => {
    saved.push(row);
    return { id: 11 };
  });
  t.mock.method(db.DeliveryDiscrepancies, 'create', async () => ({ id: 21 }));
  t.mock.method(db.Users, 'findAll', async ({ where, transaction: tx }) => {
    assert.equal(where.association_id, 14);
    assert.equal(tx, transaction);
    return [{ id: 22 }, { id: 22 }, { id: 23 }];
  });
  t.mock.method(db.Notifications, 'create', async () => ({ id: 24 }));
  t.mock.method(db.NotificationRecipients, 'bulkCreate', async (rows, options) => {
    assert.deepEqual(rows.map(row => row.user_id), ['22', '23']);
    assert.equal(options.transaction, transaction);
  });
  t.mock.method(db.DeliveryExceptions, 'create', async () => {});
  t.mock.method(db.AuditLogs, 'create', async () => {});
  return {
    params: { batchId: 5, shopId: 12 }, user: { id: 13 }, accessScope: { associationId: 14, shopIds: [12] },
    body: { items: [{ delivery_batch_item_id: 8, quantity_accepted: '2', quantity_rejected: '0.5', quantity_damaged: '0.5' }] }
  };
}

test('partial receipt records damage, shortage and outstanding quantity and rejects a retry', async t => {
  const req = receiptFixture(t);
  const result = await service.submitReceipt(req);
  assert.equal(result.items[0].quantity_missing, '0.500');
  assert.equal(result.items[0].outstanding_quantity, '6.000');
  assert.equal(result.receipt.receipt_status, 'DISCREPANCY_REPORTED');
  assert.equal(db.DeliveryDiscrepancies.create.mock.callCount(), 1);
  assert.equal(db.AuditLogs.create.mock.callCount(), 1);
  await assert.rejects(service.submitReceipt(req), { statusCode: 409 });
});

test('shop assignment and receipt quantity limits are enforced before writes', async t => {
  const req = receiptFixture(t);
  req.accessScope.shopIds = [99];
  await assert.rejects(service.submitReceipt(req), { statusCode: 403 });
  req.accessScope.shopIds = [12];
  req.body.items[0].quantity_accepted = '3';
  await assert.rejects(service.submitReceipt(req), { statusCode: 409 });
  assert.equal(db.ShopReceipts.create.mock.callCount(), 0);
});

test('second batch shortage records an open exception', async t => {
  await service.submitReceipt(receiptFixture(t, true));
  const [exception, options] = db.DeliveryExceptions.create.mock.calls[0].arguments;
  assert.equal(exception.expected_quantity, '4.000');
  assert.equal(exception.actual_quantity, '2.000');
  assert.equal(options.transaction, transaction);
});

test('child write failure escapes the transaction callback before audit', async t => {
  const req = receiptFixture(t);
  db.ShopReceiptItems.create.mock.mockImplementation(async () => { throw new Error('write failed'); });
  await assert.rejects(service.submitReceipt(req), /write failed/);
  assert.equal(db.AuditLogs.create.mock.callCount(), 0);
});

test('safe receipt creates no purchasing notification', async t => {
  const req = receiptFixture(t);
  req.body.items[0] = { delivery_batch_item_id: 8, quantity_accepted: '3.000' };
  await service.submitReceipt(req);
  assert.equal(db.Notifications.create.mock.callCount(), 0);
});

test('shortage notification is only written once on a receipt retry', async t => {
  const req = receiptFixture(t);
  req.body.items[0] = { delivery_batch_item_id: 8, quantity_accepted: '2.000' };
  await service.submitReceipt(req);
  const [notice, options] = db.Notifications.create.mock.calls[0].arguments;
  assert.equal(JSON.parse(notice.message).quantity_missing, '1.000');
  assert.equal(options.transaction, transaction);
  await assert.rejects(service.submitReceipt(req), { statusCode: 409 });
  assert.equal(db.Notifications.create.mock.callCount(), 1);
});

test('notification write failure propagates through the receipt transaction', async t => {
  const req = receiptFixture(t);
  db.NotificationRecipients.bulkCreate.mock.mockImplementation(async () => { throw new Error('recipient failure'); });
  await assert.rejects(service.submitReceipt(req), /recipient failure/);
  assert.equal(db.AuditLogs.create.mock.callCount(), 0);
  const [, options] = db.ShopReceiptItems.create.mock.calls[0].arguments;
  assert.equal(options.transaction, transaction);
});

for (const [quantity, outcome] of [
  ['0.000', 'DISCREPANCY_REPORTED'],
  ['2.999', 'DISCREPANCY_REPORTED'],
  ['3.000', 'CONFIRMED'],
  ['3.001', null]
]) {
  test('second receipt respects prior accepted quantity and batch capacity at ' + quantity, async t => {
    const req = receiptFixture(t, true);
    db.PurchaseOrderAllocations.findAll.mock.mockImplementation(async ({ where }) => {
      assert.equal(where.shop_id, '12');
      return [{ id: 7, allocated_quantity: '7.000' }];
    });
    req.body.items[0] = { delivery_batch_item_id: 8, quantity_accepted: quantity };
    if (!outcome) {
      await assert.rejects(service.submitReceipt(req), { statusCode: 409 });
      assert.equal(db.ShopReceipts.create.mock.callCount(), 0);
      return;
    }
    const saved = await service.submitReceipt(req);
    assert.equal(saved.receipt.receipt_status, outcome);
    assert.equal(saved.items[0].quantity_accepted, quantity);
    await assert.rejects(service.submitReceipt(req), { statusCode: 409, message: 'Delivery item already confirmed.' });
    assert.equal(db.ShopReceiptItems.create.mock.callCount(), 1);
  });
}

test('receipt lookup stops on foreign association and scopes foreign items before writes', async t => {
  const req = receiptFixture(t);
  db.Areas.findOne.mock.mockImplementation(async () => null);
  await assert.rejects(service.submitReceipt(req), { statusCode: 404 });
  db.Areas.findOne.mock.mockImplementation(async () => ({ id: 4 }));
  db.DeliveryBatchItems.findAll.mock.mockImplementation(async ({ where }) => {
    assert.deepEqual(where, { delivery_batch_id: '5', id: ['8'], po_allocation_id: ['7'] });
    return [];
  });
  await assert.rejects(service.submitReceipt(req), { statusCode: 404 });
  assert.equal(db.ShopReceipts.create.mock.callCount(), 0);
});

test('Workstream B4: single-shop clean receipt sets arrived_at and transitions batch status to RECEIPT_CONFIRMED', async t => {
  const req = receiptFixture(t);
  req.body.items[0] = { delivery_batch_item_id: 8, quantity_accepted: '3.000' };
  const batchUpdates = [];
  const batch = {
    id: 5,
    delivery_schedule_id: 5,
    status: 'DISPATCHED',
    arrived_at: null,
    async update(values, options) {
      assert.equal(options.transaction, transaction);
      batchUpdates.push(values);
      Object.assign(this, values);
    }
  };
  const batchItem = {
    id: 8,
    po_allocation_id: 7,
    quantity_dispatched: '3.000',
    batch_number: 1,
    batch_item_status: 'DISPATCHED',
    async update(values) { Object.assign(this, values); }
  };
  t.mock.method(db.DeliveryBatches, 'findByPk', async () => batch);
  t.mock.method(db.DeliveryBatchItems, 'findAll', async () => [batchItem]);

  await service.submitReceipt(req);
  assert.equal(batchUpdates.length, 1);
  assert.ok(batchUpdates[0].arrived_at instanceof Date);
  assert.equal(batchUpdates[0].status, 'RECEIPT_CONFIRMED');
  assert.equal(batch.status, 'RECEIPT_CONFIRMED');
});

test('Workstream B4: multi-shop batch stays DISPATCHED until last shop confirms and preserves arrived_at', async t => {
  const reqShop1 = receiptFixture(t);
  reqShop1.body.items[0] = { delivery_batch_item_id: 8, quantity_accepted: '3.000' };
  const batch = {
    id: 5,
    delivery_schedule_id: 5,
    status: 'DISPATCHED',
    arrived_at: null,
    async update(values, options) {
      assert.equal(options.transaction, transaction);
      Object.assign(this, values);
    }
  };
  const itemShop1 = {
    id: 8,
    po_allocation_id: 7,
    quantity_dispatched: '3.000',
    batch_number: 1,
    batch_item_status: 'DISPATCHED',
    async update(values) { Object.assign(this, values); }
  };
  const itemShop2 = {
    id: 9,
    po_allocation_id: 17,
    quantity_dispatched: '2.000',
    batch_number: 1,
    batch_item_status: 'DISPATCHED',
    async update(values) { Object.assign(this, values); }
  };

  t.mock.method(db.DeliveryBatches, 'findByPk', async () => batch);
  t.mock.method(db.DeliveryBatchItems, 'findAll', async ({ where }) => {
    if (where.id) {
      return where.id.includes('8') ? [itemShop1] : [itemShop2];
    }
    assert.deepEqual(where, { delivery_batch_id: '5' });
    return [itemShop1, itemShop2];
  });

  // Shop 1 confirms first -> arrived_at set, batch status remains DISPATCHED
  await service.submitReceipt(reqShop1);
  const firstArrivedAt = batch.arrived_at;
  assert.ok(firstArrivedAt instanceof Date);
  assert.equal(batch.status, 'DISPATCHED');
  assert.equal(itemShop1.batch_item_status, 'RECEIPT_CONFIRMED');

  // Shop 2 confirms with shortage -> arrived_at preserved, batch transitions to DISCREPANCY_REPORTED
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: 17, allocated_quantity: '2.000' }]);
  const reqShop2 = {
    params: { batchId: 5, shopId: 13 },
    user: { id: 14 },
    accessScope: { associationId: 14, shopIds: [13] },
    body: { items: [{ delivery_batch_item_id: 9, quantity_accepted: '1.000' }] }
  };
  await service.submitReceipt(reqShop2);
  assert.equal(batch.arrived_at, firstArrivedAt);
  assert.equal(batch.status, 'DISCREPANCY_REPORTED');
  assert.equal(itemShop2.batch_item_status, 'DISCREPANCY_REPORTED');
});
