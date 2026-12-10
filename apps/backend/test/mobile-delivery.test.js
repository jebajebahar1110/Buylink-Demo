'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const service = require('../src/services/mobileDelivery.service');

test('mobile delivery detail denies invisible batches and constrains shop and association joins', async t => {
  t.mock.method(db.DeliveryBatchItems, 'findAll', async query => {
    assert.equal(query.where.delivery_batch_id, '99');
    assert.deepEqual(query.include[0].where.shop_id, [2]);
    let join = query.include[1];
    while (join.include) {
      assert.equal(join.required, true);
      join = join.include[0];
    }
    assert.equal(join.where.association_id, 4);
    return [];
  });
  await assert.rejects(service.detail({ params: { deliveryId: 99 }, accessScope: { shopIds: [2], associationId: 4 } }), { statusCode: 404 });
});
