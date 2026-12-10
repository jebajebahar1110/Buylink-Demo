'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const purchasing = require('../src/services/purchasing.service');
const orders = require('../src/services/purchaseOrder.service');
const { Op } = require('sequelize');

test('consolidation batches all source IDs and maps zero, one and multiple links regardless of status', async t => {
  const sources = [1, 2, 3, 4].map(id => ({ id, setDataValue(key, value) { this[key] = value; } }));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ area_id: 5 }));
  t.mock.method(db.ConsolidationRuns, 'findAll', async () => [{ items: [{ allocations: sources.slice(0, 2) }, { allocations: sources.slice(2) }] }]);
  let calls = 0;
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async options => {
    calls++;
    assert.deepEqual(options.where.consolidation_allocation_id[Op.in], ['1', '2', '3', '4']);
    assert.equal(Object.hasOwn(options.where, 'status'), false);
    return [{ consolidation_allocation_id: 2, status: 'ACTIVE' }, { consolidation_allocation_id: 3, status: 'INACTIVE' }, { consolidation_allocation_id: '3', status: 'ACTIVE' }];
  });
  const result = await purchasing.getConsolidation({ accessScope: { associationId: 1, isAssociationWide: true } }, 8);
  assert.equal(result.length, 1);
  assert.deepEqual(sources.map(s => s.linked_to_purchase_order), [false, true, true, false]);
  assert.equal(calls, 1);
});

test('allocation rejects cross-PO and differing current-PO links, but accepts an exact retry', async t => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [{ id: 201, product_id: 10, rfqItem: { consolidation_item_id: 501 }, ordered_quantity: '5.000', unit_price: '1.00', line_total: '5.00', allocations: [] }] };
  t.mock.method(db.sequelize, 'transaction', async callback => callback(tx));
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.PurchaseOrders, 'findOne', async options => { assert.equal(options.lock, 'UPDATE'); return po; });
  t.mock.method(db.ConsolidationAllocations, 'findAll', async options => { assert.equal(options.lock, 'UPDATE'); return [{ id: 301, shop_id: 7, eligible_quantity: '5.000', allocation_status: 'ELIGIBLE', consolidationItem: { id: 501, product_id: 10 }, purchaseRequestItem: { product_id: 10, purchaseRequest: { shop_id: 7 } } }]; });
  let existing;
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async options => { assert.equal(options.lock, 'UPDATE'); return existing; });
  let writes = 0;
  t.mock.method(db.PurchaseOrderAllocations, 'bulkCreate', async () => { writes++; });
  const request = { user: { id: 9 }, accessScope: { associationId: 3 }, body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '2.000' }] } };
  for (const row of [{ po_item_id: 999, status: 'ACTIVE', allocated_quantity: '2.000' }, { po_item_id: 201, status: 'ACTIVE', allocated_quantity: '1.000' }, { po_item_id: 201, status: 'INACTIVE', allocated_quantity: '2.000' }]) {
    existing = [{ consolidation_allocation_id: 301, shop_id: 7, ...row }];
    await assert.rejects(orders.addAllocations(request, 71), error => error.statusCode === 409);
  }
  existing = [{ consolidation_allocation_id: 301, shop_id: 7, po_item_id: 201, status: 'ACTIVE', allocated_quantity: '2.000' }];
  assert.equal(await orders.addAllocations(request, 71), po);
  assert.equal(writes, 0);
});
