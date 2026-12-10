'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const service = require('../src/services/purchaseOrder.service');
const routes = require('../src/routes/purchaseOrder.routes');

function withMocks(mocks, fn) {
  const originals = [];
  for (const [object, property, replacement] of mocks) {
    originals.push([object, property, object[property]]);
    object[property] = object === db.ConsolidationAllocations && property === 'findAll'
      ? async (...args) => (await replacement(...args)).map(row => ({
        allocation_status: 'ELIGIBLE',
        purchaseRequestItem: { product_id: row.consolidationItem.product_id, purchaseRequest: { shop_id: row.shop_id } },
        ...row
      }))
      : replacement;
  }
  return Promise.resolve().then(fn).finally(() => {
    for (const [object, property, original] of originals.reverse()) object[property] = original;
  });
}

const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const req = {
  user: { id: 9 },
  accessScope: { associationId: 3, shopIds: [7] },
  query: {},
  body: { rfq_id: 30 }
};

test('bulk allocation validates eligibility, product, and shop before any batch insert', async () => {
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [
    { id: 201, product_id: 10, rfqItem: { consolidation_item_id: 501 }, ordered_quantity: '5.000', unit_price: '1.00', line_total: '5.00', allocations: [] }
  ] };
  const base = { id: 301, shop_id: 7, allocation_status: 'ELIGIBLE', eligible_quantity: '5.000',
    consolidationItem: { id: 501, product_id: 10 }, purchaseRequestItem: { product_id: 10, purchaseRequest: { shop_id: 7 } } };
  let writes = 0;
  for (const source of [
    { ...base, allocation_status: 'REJECTED' },
    { ...base, consolidationItem: { id: 501, product_id: 11 } },
    { ...base, purchaseRequestItem: { product_id: 10, purchaseRequest: { shop_id: 8 } } }
  ]) {
    await withMocks(scopedModels([
      [db.PurchaseOrders, 'findOne', async () => po],
      [db.ConsolidationAllocations, 'findAll', async () => [source]],
      [db.PurchaseOrderAllocations, 'findAll', async () => []],
      [db.PurchaseOrderAllocations, 'bulkCreate', async () => { writes++; }]
    ]), async () => assert.rejects(service.addAllocations({ ...req, body: { allocations: [
      { po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '1.000' }
    ] } }, 71), /not eligible|product does not match/));
  }
  assert.equal(writes, 0);
});

test('one bulk transaction accepts multiple products and shops without exceeding remaining quantities', async () => {
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [
    { id: 201, product_id: 10, rfqItem: { consolidation_item_id: 501 }, ordered_quantity: '5.000', unit_price: '1.00', line_total: '5.00', allocations: [] },
    { id: 202, product_id: 11, rfqItem: { consolidation_item_id: 502 }, ordered_quantity: '4.000', unit_price: '2.00', line_total: '8.00', allocations: [] }
  ] };
  const sources = [
    { id: 301, shop_id: 7, product_id: 10, consolidation_item_id: 501 },
    { id: 302, shop_id: 8, product_id: 10, consolidation_item_id: 501 },
    { id: 303, shop_id: 8, product_id: 11, consolidation_item_id: 502 }
  ].map(s => ({ ...s, allocation_status: 'ELIGIBLE', eligible_quantity: '3.000',
    consolidationItem: { id: s.consolidation_item_id, product_id: s.product_id },
    purchaseRequestItem: { product_id: s.product_id, purchaseRequest: { shop_id: s.shop_id } } }));
  let inserted = [];
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => sources],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async rows => { inserted = rows; }]
  ]), () => service.addAllocations({ ...req, body: { allocations: [
    { po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '2.000' },
    { po_item_id: 201, consolidation_allocation_id: 302, allocated_quantity: '3.000' },
    { po_item_id: 202, consolidation_allocation_id: 303, allocated_quantity: '2.000' }
  ] } }, 71));
  assert.deepEqual(inserted.map(row => [row.po_item_id, row.shop_id, row.allocated_quantity]), [
    [201, 7, '2.000'], [201, 8, '3.000'], [202, 8, '2.000']
  ]);
  assert.equal(po.allocation_balances.length, 2);
});

function scopedModels(extra = {}) {
  return [
    [db.sequelize, 'transaction', async callback => callback(transaction)],
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.ShopAdvances, 'findOne', async () => null],
    [db.ShopAdvances, 'create', async data => ({ id: data.po_allocation_id || 1, ...data })],
    [db.ShopAdvanceHistory, 'create', async data => data],
    [db.AuditLogs, 'create', async values => values],
    ...extra
  ];
}

function selectedRfq(status = 'SELECTED') {
  return {
    id: 30, rfq_number: 'RFQ-30', status, purchasing_cycle_id: 2,
    items: [{ id: 41, consolidation_item_id: 501, product_id: 10, unit_id: 2, requested_quantity: '5.000' }]
  };
}
function selectedDecision() {
  return {
    selectedQuotation: {
      status: 'ACCEPTED',
      invitation: { supplier_organization_id: 60 },
      items: [{ rfq_item_id: 41, offered_quantity: '5.000', unit_price: '12.50' }]
    }
  };
}

test('authorized PO creation links the selected quotation and creates priced item lines', async () => {
  const created = [];
  const bulk = [];
  const detail = { id: 71, rfq: { purchasing_cycle_id: 2 }, items: [] };
  await withMocks(scopedModels([
    [db.RFQs, 'findOne', async () => selectedRfq()],
    [db.PurchaseOrders, 'findOne', async query => query.where.rfq_id ? null : detail],
    [db.QuotationDecisions, 'findOne', async () => selectedDecision()],
    [db.PurchaseOrders, 'create', async values => { created.push(values); return { id: 71 }; }],
    [db.PurchaseOrderItems, 'bulkCreate', async values => { bulk.push(...values); return values; }]
  ]), () => service.createPurchaseOrder(req));
  assert.equal(created.length, 1);
  assert.equal(created[0].rfq_id, 30);
  assert.equal(created[0].supplier_organization_id, 60);
  assert.equal(created[0].status, 'DRAFT');
  assert.equal(bulk.length, 1);
  assert.equal(bulk[0].rfq_item_id, 41);
  assert.equal(bulk[0].ordered_quantity, '5.000');
  assert.equal(bulk[0].line_total, '62.50');
});

test('PO creation rejects an RFQ without an accepted selected quotation', async () => {
  await withMocks(scopedModels([
    [db.RFQs, 'findOne', async () => selectedRfq()],
    [db.PurchaseOrders, 'findOne', async () => null],
    [db.QuotationDecisions, 'findOne', async () => ({ selectedQuotation: { ...selectedDecision().selectedQuotation, status: 'SUBMITTED' } })]
  ]), async () => {
    await assert.rejects(service.createPurchaseOrder(req), /selected supplier quotation is not available/);
  });
});

test('PO creation rejects duplicate creation for the same RFQ', async () => {
  await withMocks(scopedModels([
    [db.RFQs, 'findOne', async () => selectedRfq()],
    [db.PurchaseOrders, 'findOne', async () => ({ id: 71 })]
  ]), async () => {
    await assert.rejects(service.createPurchaseOrder(req), /already exists for this RFQ/);
  });
});

test('PO creation rejects an RFQ outside the authenticated association', async () => {
  await withMocks([
    [db.sequelize, 'transaction', async callback => callback(transaction)],
    [db.Areas, 'findAll', async () => []]
  ], async () => {
    await assert.rejects(service.createPurchaseOrder(req), /RFQ not found/);
  });
});

test('PO allocation links the matching consolidation allocation and preserves its shop', async () => {
  const bulk = [];
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [{
    id: 201, rfqItem: { consolidation_item_id: 501 }, ordered_quantity: '5.000', unit_price: '12.50', line_total: '62.50', allocations: []
  }] };
  const allocationReq = { ...req, body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: 5 }] } };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [{ id: 301, shop_id: 7, eligible_quantity: '5.000', consolidationItem: { id: 501 } }]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async values => { bulk.push(...values); return values; }]
  ]), () => service.addAllocations(allocationReq, 71));
  assert.equal(bulk.length, 1);
  assert.equal(bulk[0].shop_id, 7);
  assert.equal(bulk[0].consolidation_allocation_id, 301);
  assert.equal(bulk[0].allocated_goods_value, '62.50');
});

test('PO allocation rejects a consolidation allocation from another RFQ item', async () => {
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [{
    id: 201, rfqItem: { consolidation_item_id: 501 }, ordered_quantity: '5.000', unit_price: '12.50', line_total: '62.50', allocations: []
  }] };
  const allocationReq = { ...req, body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: 5 }] } };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [{ id: 301, shop_id: 7, eligible_quantity: '5.000', consolidationItem: { id: 999 } }]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []]
  ]), async () => {
    await assert.rejects(service.addAllocations(allocationReq, 71), /does not belong to the purchase-order item/);
  });
});

test('PO issue accepts only a draft with valid recorded allocations', async () => {
  const updates = [];
  const po = { id: 71, status: 'DRAFT', rfq: { purchasing_cycle_id: 2 }, items: [{ id: 201, ordered_quantity: '5.000', unit_price: '1.00', line_total: '5.00', allocations: [{ consolidation_allocation_id: 301, shop_id: 7, status: 'ACTIVE', allocated_quantity: '5.000', allocated_goods_value: '5.00' }] }], async update(values) { updates.push(values); } };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po]
  ]), () => service.issuePurchaseOrder(req, 71));
  assert.equal(updates.length, 1);
  assert.equal(updates[0].status, 'ISSUED');
  assert.ok(updates[0].issued_at instanceof Date);
});

test('PO creation propagates a child-write failure so the transaction can roll back', async () => {
  let completed = false;
  const detail = { id: 71, rfq: { purchasing_cycle_id: 2 }, items: [] };
  await withMocks([
    [db.sequelize, 'transaction', async callback => { try { const value = await callback(transaction); completed = true; return value; } catch (error) { throw error; } }],
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.RFQs, 'findOne', async () => selectedRfq()],
    [db.PurchaseOrders, 'findOne', async query => query.where.rfq_id ? null : detail],
    [db.QuotationDecisions, 'findOne', async () => selectedDecision()],
    [db.PurchaseOrders, 'create', async () => ({ id: 71 })],
    [db.PurchaseOrderItems, 'bulkCreate', async () => { throw new Error('child write failed'); }],
    [db.AuditLogs, 'create', async values => values]
  ], async () => {
    await assert.rejects(service.createPurchaseOrder(req), /child write failed/);
  });
  assert.equal(completed, false);
});

test('PO routes enforce existing purchasing and shop permissions', () => {
  const create = routes.stack.find(layer => layer.route && layer.route.path === '/purchase-orders' && layer.route.methods.post);
  const shop = routes.stack.find(layer => layer.route && layer.route.path === '/shop/purchase-orders');
  const response = { statusCode: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  assert.ok(create);
  create.route.stack.at(-2).handle({ user: { permissions: [] } }, response, () => {});
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body.requiredPermissions, ['purchase_orders.issue']);
  assert.ok(shop);
});
test('PO retrieval scopes results to the association and applies a requested status filter', async () => {
  let received;
  const listReq = { ...req, query: { status: 'issued' } };
  await withMocks([
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.RFQs, 'findAll', async () => [{ id: 30 }]],
    [db.PurchaseOrders, 'findAll', async query => { received = query; return []; }]
  ], () => service.listPurchaseOrders(listReq));
  assert.deepEqual(received.where.rfq_id[Object.getOwnPropertySymbols(received.where.rfq_id)[0]], [30]);
  assert.equal(received.where.status, 'ISSUED');
});

test('supplier PO listing returns only issued orders for the authenticated supplier organization', async () => {
  const issued = {
    id: 71, supplier_organization_id: 60, status: 'ISSUED',
    items: [{ id: 201, allocations: [{ id: 301 }] }]
  };
  const orders = [
    issued,
    { id: 72, supplier_organization_id: 60, status: 'DRAFT' },
    { id: 73, supplier_organization_id: 60, status: 'CANCELLED' },
    { id: 74, supplier_organization_id: 61, status: 'ISSUED' }
  ];

  await withMocks([[db.PurchaseOrders, 'findAll', async query => {
    assert.deepEqual(query.where, { supplier_organization_id: 60, status: 'ISSUED' });
    assert.deepEqual(query.order, [['created_at', 'DESC']]);
    assert.deepEqual(query.include.map(entry => entry.as), ['rfq', 'supplierOrganization', 'items']);
    assert.deepEqual(query.include[2].include.map(entry => entry.as), ['rfqItem', 'product', 'unit', 'allocations']);
    return orders.filter(order => Object.entries(query.where)
      .every(([field, value]) => order[field] === value));
  }]], async () => {
    const result = await service.listSupplierPurchaseOrders({
      supplierUser: { supplier_organization_id: 60 },
      query: { status: 'DRAFT' }
    });
    assert.deepEqual(result, [issued]);
  });
});

test('PO allocation uses BigInt fixed-point precision for 0.10 + 0.20 and multiple shops', async () => {
  const bulk = [];
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201,
      rfqItem: { consolidation_item_id: 501 },
      ordered_quantity: '0.300',
      unit_price: '100.00', line_total: '30.00',
      allocations: []
    }]
  };
  const allocationReq = {
    ...req,
    body: {
      allocations: [
        { po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '0.10' },
        { po_item_id: 201, consolidation_allocation_id: 302, allocated_quantity: '0.20' }
      ]
    }
  };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [
      { id: 301, shop_id: 7, eligible_quantity: '0.100', consolidationItem: { id: 501 } },
      { id: 302, shop_id: 8, eligible_quantity: '0.200', consolidationItem: { id: 501 } }
    ]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async values => { bulk.push(...values); return values; }]
  ]), () => service.addAllocations(allocationReq, 71));
  assert.equal(bulk.length, 2);
  assert.equal(bulk[0].allocated_quantity, '0.100');
  assert.equal(bulk[0].allocated_goods_value, '10.00');
  assert.equal(bulk[1].allocated_quantity, '0.200');
  assert.equal(bulk[1].allocated_goods_value, '20.00');
  assert.equal(require('../src/services/financeValues').money(bulk[0].allocated_goods_value) +
    require('../src/services/financeValues').money(bulk[1].allocated_goods_value), 3000n);
});

test('PO allocation rounds half-up consistently with BigInt cents', async () => {
  const bulk = [];
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201,
      rfqItem: { consolidation_item_id: 501 },
      ordered_quantity: '1.005',
      unit_price: '1.00', line_total: '1.01',
      allocations: []
    }]
  };
  const allocationReq = {
    ...req,
    body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '1.005' }] }
  };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [
      { id: 301, shop_id: 7, eligible_quantity: '1.005', consolidationItem: { id: 501 } }
    ]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async values => { bulk.push(...values); return values; }]
  ]), () => service.addAllocations(allocationReq, 71));
  assert.equal(bulk[0].allocated_goods_value, '1.01');
});

test('PO allocation rejects invalid decimal, zero, and negative quantities', async () => {
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201,
      rfqItem: { consolidation_item_id: 501 },
      ordered_quantity: '5.000',
      unit_price: '12.50', line_total: '62.50',
      allocations: []
    }]
  };
  for (const badQty of ['1.2345', 'abc', '', null, 0, '0.000', -1, '-0.500']) {
    const badReq = {
      ...req,
      body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: badQty }] }
    };
    await withMocks(scopedModels([
      [db.PurchaseOrders, 'findOne', async () => po],
      [db.ConsolidationAllocations, 'findAll', async () => [
        { id: 301, shop_id: 7, eligible_quantity: '5.000', consolidationItem: { id: 501 } }
      ]],
      [db.PurchaseOrderAllocations, 'findAll', async () => []]
    ]), async () => {
      await assert.rejects(service.addAllocations(badReq, 71), /Invalid decimal string|positive number/);
    });
  }
});

test('PO allocation rejects when existing + new allocations exceed ordered quantity', async () => {
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201,
      rfqItem: { consolidation_item_id: 501 },
      ordered_quantity: '0.300',
      unit_price: '10.00',
      allocations: [{ consolidation_allocation_id: 301, shop_id: 7, status: 'ACTIVE', allocated_quantity: '0.100', allocated_goods_value: '1.00' }], line_total: '3.00'
    }]
  };
  const overReq = {
    ...req,
    body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 302, allocated_quantity: '0.201' }] }
  };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [
      { id: 302, shop_id: 8, eligible_quantity: '0.500', consolidationItem: { id: 501 } }
    ]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []]
  ]), async () => {
    await assert.rejects(service.addAllocations(overReq, 71), /cannot exceed the purchase-order quantity/);
  });
});

test('PO allocation handles large 64-bit database IDs without Number precision loss', async () => {
  const bulk = [];
  const bigPoItemId = '9007199254740993';
  const bigAllocId = '9007199254740995';
  const bigConsolItemId = '9007199254740997';
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: bigPoItemId,
      rfqItem: { consolidation_item_id: bigConsolItemId },
      ordered_quantity: '2.000',
      unit_price: '10.00', line_total: '20.00',
      allocations: []
    }]
  };
  const bigReq = {
    ...req,
    body: { allocations: [{ po_item_id: bigPoItemId, consolidation_allocation_id: bigAllocId, allocated_quantity: '2.000' }] }
  };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [
      { id: bigAllocId, shop_id: 7, eligible_quantity: '2.000', consolidationItem: { id: bigConsolItemId } }
    ]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async values => { bulk.push(...values); return values; }]
  ]), () => service.addAllocations(bigReq, 71));
  assert.equal(bulk.length, 1);
  assert.equal(bulk[0].po_item_id, bigPoItemId);
  assert.equal(bulk[0].consolidation_allocation_id, bigAllocId);
  assert.equal(bulk[0].allocated_goods_value, '20.00');
});

test('PO allocation propagates child-write failure so the transaction can roll back', async () => {
  let completed = false;
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201,
      rfqItem: { consolidation_item_id: 501 },
      ordered_quantity: '5.000',
      unit_price: '12.50', line_total: '62.50',
      allocations: []
    }]
  };
  const allocationReq = {
    ...req,
    body: { allocations: [{ po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: 5 }] }
  };
  await withMocks([
    [db.sequelize, 'transaction', async callback => {
      const value = await callback(transaction);
      completed = true;
      return value;
    }],
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.PurchaseOrders, 'findOne', async () => po],
    [db.ConsolidationAllocations, 'findAll', async () => [
      { id: 301, shop_id: 7, eligible_quantity: '5.000', consolidationItem: { id: 501 } }
    ]],
    [db.PurchaseOrderAllocations, 'findAll', async () => []],
    [db.PurchaseOrderAllocations, 'bulkCreate', async () => { throw new Error('allocation write failed'); }]
  ], async () => {
    await assert.rejects(service.addAllocations(allocationReq, 71), /allocation write failed/);
  });
  assert.equal(completed, false);
});

test('PO issue uses BigInt precision when summing 0.100 + 0.200 allocations', async () => {
  const updates = [];
  const po = {
    id: 71,
    status: 'DRAFT',
    rfq: { purchasing_cycle_id: 2 },
    items: [{
      id: 201, ordered_quantity: '0.300', unit_price: '1.00', line_total: '0.30',
      allocations: [
        { consolidation_allocation_id: 301, shop_id: 7, status: 'ACTIVE', allocated_quantity: '0.100', allocated_goods_value: '0.10' },
        { consolidation_allocation_id: 302, shop_id: 8, status: 'ACTIVE', allocated_quantity: '0.200', allocated_goods_value: '0.20' }
      ]
    }],
    async update(values) { updates.push(values); }
  };
  await withMocks(scopedModels([
    [db.PurchaseOrders, 'findOne', async () => po]
  ]), () => service.issuePurchaseOrder(req, 71));
  assert.equal(updates.length, 1);
  assert.equal(updates[0].status, 'ISSUED');
});

test('Batch 1: listRfqQuotations excludes DRAFT quotations and keeps current submitted quotes', async () => {
  const rfqQuotationService = require('../src/services/rfqQuotation.service');
  const { Op } = db.Sequelize;
  let capturedOptions;
  await withMocks([
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.RFQs, 'findOne', async () => ({ id: 30, status: 'OPEN', supplierInvitations: [{ id: 10 }, { id: 11 }] })],
    [db.SupplierQuotations, 'findAll', async options => {
      capturedOptions = options;
      return [
        { id: 101, invitation_id: 10, status: 'SUBMITTED', is_current: true },
        { id: 102, invitation_id: 11, status: 'ACCEPTED', is_current: true }
      ];
    }]
  ], async () => {
    const result = await rfqQuotationService.listRfqQuotations(30, 3);
    assert.equal(result.length, 2);
    assert.equal(capturedOptions.where.is_current, true);
    assert.equal(capturedOptions.where.status[Op.ne], 'DRAFT');
    const invitationInclude = capturedOptions.include.find(
      include => include.model === db.RFQSupplierInvitations && include.as === 'invitation'
    );
    assert.ok(invitationInclude);
    assert.equal(invitationInclude.where.rfq_id, 30);
    assert.equal(invitationInclude.required, true);
  });
});

test('Batch 1: Association listPurchaseOrders and getPurchaseOrderDetails attach acknowledgement and dispatch_summary without breaking shop orders', async () => {
  const poRow = { id: 71, po_number: 'PO-71', status: 'ISSUED', supplier_organization_id: 60 };
  const ackRow = {
    id: 901,
    purchase_order_id: 71,
    response_type: 'ACKNOWLEDGEMENT',
    response_status: 'ACKNOWLEDGED',
    responded_at: '2026-12-03T08:00:00Z'
  };
  const scheduleRow = {
    id: 801,
    purchase_order_id: 71,
    batches: [
      { id: 811, batch_number: 1, delivery_reference: 'DEL-811', status: 'DISPATCHED', dispatched_at: '2026-12-03T09:00:00Z', arrived_at: null }
    ]
  };
  let shopLookups = 0;

  await withMocks([
    [db.Areas, 'findAll', async () => [{ id: 1 }]],
    [db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]],
    [db.RFQs, 'findAll', async () => [{ id: 30 }]],
    [db.PurchaseOrders, 'findAll', async () => [poRow]],
    [db.PurchaseOrders, 'findOne', async () => ({ ...poRow, rfq: { id: 30, purchasing_cycle_id: 2 }, items: [] })],
    [db.PurchaseOrderSupplierResponses, 'findAll', async options => {
      shopLookups += 1;
      assert.equal(options.where.response_type, 'ACKNOWLEDGEMENT');
      return [ackRow];
    }],
    [db.DeliverySchedules, 'findAll', async () => [scheduleRow]]
  ], async () => {
    const list = await service.listPurchaseOrders({ ...req, query: {} });
    assert.equal(list.length, 1);
    assert.ok(list[0].acknowledgement);
    assert.equal(list[0].acknowledgement.response_status, 'ACKNOWLEDGED');
    assert.ok(list[0].dispatch_summary);

    const detail = await service.getPurchaseOrderDetails({ ...req, query: {} }, 71);
    assert.ok(detail.acknowledgement);
    assert.equal(detail.acknowledgement.response_status, 'ACKNOWLEDGED');
    assert.ok(detail.dispatch_summary);

    const beforeShop = shopLookups;
    const shopOrders = await service.listShopPurchaseOrders({
      accessScope: { shopIds: [7] },
      query: {}
    });
    assert.equal(shopOrders.length, 1);
    assert.equal(shopLookups, beforeShop);
  });
});

test('Workstream E: createPurchaseOrder enforces strict calendar YYYY-MM-DD validation for expected_delivery_date', async () => {
  for (const invalidDate of ['2026-02-31', '2026-02-29', '2026-04-31', '2026-13-01', '2026-2-5', 20260215, 'not-a-date']) {
    await assert.rejects(
      () => service.createPurchaseOrder({
        ...req,
        body: { rfq_id: 30, expected_delivery_date: invalidDate }
      }),
      err => err.statusCode === 400 && /YYYY-MM-DD/.test(err.message)
    );
  }

  for (const validDate of ['2026-02-28', '2024-02-29']) {
    const created = [];
    const detail = { id: 71, rfq: { purchasing_cycle_id: 2 }, items: [] };
    await withMocks(scopedModels([
      [db.RFQs, 'findOne', async () => selectedRfq()],
      [db.PurchaseOrders, 'findOne', async query => query.where.rfq_id ? null : detail],
      [db.QuotationDecisions, 'findOne', async () => selectedDecision()],
      [db.PurchaseOrders, 'create', async values => { created.push(values); return { id: 71 }; }],
      [db.PurchaseOrderItems, 'bulkCreate', async values => values]
    ]), () => service.createPurchaseOrder({
      ...req,
      body: { rfq_id: 30, expected_delivery_date: validDate }
    }));
    assert.equal(created[0].expected_delivery_date, validDate);
  }
});
