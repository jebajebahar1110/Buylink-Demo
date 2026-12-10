'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../models');
const purchasingService = require('../src/services/purchasing.service');
const purchasingRoutes = require('../src/routes/purchasing.routes');

function withMocks(mocks, fn) {
  const originals = [];
  for (const [object, property, replacement] of mocks) {
    originals.push([object, property, object[property]]);
    object[property] = replacement;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => originals.forEach(([object, property, original]) => {
      object[property] = original;
    }));
}

test('shop cancellation changes an owned submitted request to CANCELLED and writes history', async () => {
  const updates = [];
  const history = [];
  const request = {
    id: 12,
    purchasing_cycle_id: 8,
    shop_id: 5,
    status: 'SUBMITTED',
    reviewed_by: null,
    reviewed_at: null,
    async update(values) { updates.push(values); }
  };
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const req = {
    user: { id: 9 },
    accessScope: {
      associationId: 3,
      isAssociationWide: true,
      shopIds: [],
      representativeAreaIds: []
    }
  };

  await withMocks([
    [db.sequelize, 'transaction', async callback => callback(transaction)],
    [db.PurchaseRequests, 'findByPk', async () => request],
    [db.PurchasingCycles, 'findByPk', async () => ({ id: 8 })],
    [db.Shops, 'findOne', async () => ({ id: 5, area_id: 2 })],
    [db.ShopUserAssignments, 'findAll', async () => []],
    [db.PurchaseRequestHistory, 'create', async values => { history.push(values); return values; }]
  ], () => purchasingService.cancelRequest(req, 12));

  assert.equal(updates.length, 1);
  assert.equal(updates[0].status, 'CANCELLED');
  assert.ok(updates[0].locked_at instanceof Date);
  assert.equal(history.length, 1);
  assert.equal(history[0].action_type, 'CANCELLED');
  assert.equal(history[0].previous_status, 'SUBMITTED');
  assert.equal(history[0].new_status, 'CANCELLED');
});

test('shop cancellation rejects a request that has already been accepted or reviewed', async () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const request = {
    id: 12,
    purchasing_cycle_id: 8,
    shop_id: 5,
    status: 'APPROVED',
    reviewed_by: 4,
    reviewed_at: new Date(),
    async update() { throw new Error('must not update'); }
  };
  const req = {
    user: { id: 9 },
    accessScope: {
      associationId: 3,
      isAssociationWide: true,
      shopIds: [],
      representativeAreaIds: []
    }
  };

  await withMocks([
    [db.sequelize, 'transaction', async callback => callback(transaction)],
    [db.PurchaseRequests, 'findByPk', async () => request],
    [db.PurchasingCycles, 'findByPk', async () => ({ id: 8 })],
    [db.Shops, 'findOne', async () => ({ id: 5, area_id: 2 })]
  ], async () => {
    await assert.rejects(
      purchasingService.cancelRequest(req, 12),
      /Only submitted requests can be cancelled/
    );
  });
});

test('purchase request cancellation route rejects callers without the shop cancellation permission', () => {
  const route = purchasingRoutes.stack.find(layer =>
    layer.route && layer.route.path === '/requests/:requestId/cancel'
  );
  const response = {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let nextCalled = false;

  assert.ok(route);
  assert.equal(route.route.methods.post, true);
  route.route.stack[1].handle({ user: { permissions: [] } }, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body.requiredPermissions, ['shop.requests.cancel']);
});
test('approved change request restores SUBMITTED request editability by clearing locked_at', async () => {
  const requestUpdates = [];
  const itemUpdates = [];
  const changeUpdates = [];
  const history = [];
  const requestItem = {
    id: 31,
    product_id: 44,
    async update(values) { itemUpdates.push(values); }
  };
  const request = {
    id: 12,
    purchasing_cycle_id: 8,
    status: 'APPROVED',
    items: [requestItem],
    async update(values) { requestUpdates.push(values); }
  };
  const changeItem = {
    action_type: 'UPDATE',
    request_item_id: 31,
    product_id: 44,
    requested_quantity: 6,
    toJSON() { return { action_type: this.action_type, request_item_id: this.request_item_id }; }
  };
  const change = {
    id: 20,
    status: 'SUBMITTED',
    change_reason: 'Correct requested quantity.',
    purchaseRequest: request,
    items: [changeItem],
    async update(values) { changeUpdates.push(values); }
  };
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const req = { user: { id: 9 }, accessScope: { associationId: 3 }, body: { decision: 'APPROVE' } };

  await withMocks([
    [db.sequelize, 'transaction', async callback => callback(transaction)],
    [db.PurchaseRequestChangeRequests, 'findByPk', async () => change],
    [db.PurchasingCycles, 'findByPk', async () => ({ id: 8 })],
    [db.PurchaseRequestHistory, 'create', async values => { history.push(values); return values; }]
  ], () => purchasingService.decideChangeRequest(req, 20));

  assert.equal(itemUpdates.length, 1);
  assert.equal(requestUpdates.length, 1);
  assert.equal(requestUpdates[0].status, 'SUBMITTED');
  assert.equal(requestUpdates[0].reviewed_by, null);
  assert.equal(requestUpdates[0].reviewed_at, null);
  assert.equal(requestUpdates[0].locked_at, null);
  assert.equal(changeUpdates[0].status, 'APPROVED');
  assert.equal(history[0].action_type, 'CHANGE_REQUEST_APPROVE');
});
test('review history retains the prior status and matches persisted quantity precision', async () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const item = { id: 4, requested_quantity: '1.000', async update(values) { Object.assign(this, values); } };
  const record = { id: 12, status: 'SUBMITTED', purchasing_cycle_id: 2, items: [item],
    async update(values) { Object.assign(this, values); } };
  const req = { user: { id: 7 }, accessScope: { associationId: 3 }, body: {
    items: [{ item_id: 4, approved_quantity: '0.0001' }]
  } };
  await withMocks([
    [db.sequelize, 'transaction', fn => fn(transaction)],
    [db.PurchaseRequests, 'findByPk', async () => record],
    [db.PurchasingCycles, 'findByPk', async () => ({ id: 2 })],
    [db.ShopUserAssignments, 'findAll', async () => []],
    [db.PurchaseRequestHistory, 'create', async (event, options) => {
      assert.equal(options.transaction, transaction);
      assert.equal(event.previous_status, 'SUBMITTED');
      assert.equal(event.new_status, 'REJECTED');
    }]
  ], () => purchasingService.reviewRequest(req, 12));
  assert.equal(item.approved_quantity, 0);
  assert.equal(record.status, 'REJECTED');
});

test('request edits and submissions lock the request before evaluating transition state', async () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  let reads = 0;
  await withMocks([
    [db.sequelize, 'transaction', fn => fn(transaction)],
    [db.PurchaseRequests, 'findByPk', async (_id, options) => {
      assert.equal(options.transaction, transaction);
      assert.equal(options.lock, 'UPDATE');
      reads++;
      return null;
    }]
  ], async () => {
    const req = { body: { items: [{ product_id: 4, requested_quantity: 1 }] } };
    await assert.rejects(purchasingService.replaceRequestItems(req, 1), { statusCode: 404 });
    await assert.rejects(purchasingService.submitRequest(req, 1), { statusCode: 404 });
  });
  assert.equal(reads, 2);
});
