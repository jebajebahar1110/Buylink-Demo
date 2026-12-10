'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const db = require('../models');
const app = require('../src/app');
const analyticsService = require('../src/services/purchasingAnalytics.service');

test('getPurchasingAnalytics excludes DRAFT/CANCELLED, avoids replaced PO double-counting, and omits completionRate', async t => {
  let capturedCycleWhere = null;
  let capturedAssocId = null;
  let capturedReqWhere = null;
  let capturedPoWhere = null;

  t.mock.method(db.PurchasingCycles, 'findAll', async options => {
    capturedCycleWhere = options.where;
    capturedAssocId = options.include[0].where.association_id;
    return [
      { id: 10, area_id: 1, cycle_code: 'CY-10', cycle_name: 'Cycle 10', status: 'COMPLETED', area: { area_name: 'Central' } },
      { id: 11, area_id: 1, cycle_code: 'CY-11', cycle_name: 'Cycle 11', status: 'OPEN', area: { area_name: 'Central' } }
    ];
  });
  t.mock.method(db.PurchaseRequests, 'findAll', async options => {
    capturedReqWhere = options.where;
    return [
      { id: 1, purchasing_cycle_id: 10, shop_id: 5 },
      { id: 2, purchasing_cycle_id: 10, shop_id: 6 },
      { id: 3, purchasing_cycle_id: 11, shop_id: 5 }
    ];
  });
  t.mock.method(db.RFQs, 'findAll', async () => [
    { id: 100, purchasing_cycle_id: 10 },
    { id: 101, purchasing_cycle_id: 11 }
  ]);
  t.mock.method(db.PurchaseOrders, 'findAll', async options => {
    capturedPoWhere = options.where;
    return [
      { id: 200, rfq_id: 100, total_goods_value: '5000.00', replacement_for_po_id: null },
      { id: 201, rfq_id: 100, total_goods_value: '5500.50', replacement_for_po_id: 200 },
      { id: 202, rfq_id: 101, total_goods_value: '2500.25', replacement_for_po_id: null }
    ];
  });

  const result = await analyticsService.getPurchasingAnalytics({ accessScope: { associationId: 7 } });

  assert.equal(capturedAssocId, '7');
  assert.deepEqual(capturedCycleWhere.status[Op.notIn], ['DRAFT', 'CANCELLED']);
  assert.deepEqual(capturedReqWhere.status[Op.notIn], ['DRAFT', 'CANCELLED']);
  assert.equal(capturedPoWhere.status, 'ISSUED');

  assert.equal('completionRate' in result.summary, false);
  assert.deepEqual(result.summary, {
    totalCycles: 2,
    completedCycles: 1,
    participatingShops: 2,
    totalPurchaseValue: '8000.75',
    currency: 'LKR'
  });
  assert.equal('completionRate' in result.items[0], false);
  assert.equal(result.items[0].purchaseValue, '5500.50');
  assert.equal(result.items[1].purchaseValue, '2500.25');
});

test('getDemandAnalysis uses latest consolidation run per cycle, preserves units, and handles empty state', async t => {
  t.mock.method(db.PurchasingCycles, 'findAll', async () => []);
  const empty = await analyticsService.getDemandAnalysis({ accessScope: { associationId: 7 } });
  assert.deepEqual(empty, {
    summary: { totalProducts: 0, totalRequests: 0, participatingShops: 0, moqMetProducts: 0 },
    items: []
  });

  t.mock.method(db.PurchasingCycles, 'findAll', async () => [
    { id: 10, cycle_name: 'Cycle 10', status: 'CONSOLIDATED' }
  ]);
  t.mock.method(db.PurchaseRequests, 'findAll', async () => [
    { id: 1, shop_id: 5 },
    { id: 2, shop_id: 6 }
  ]);
  t.mock.method(db.ConsolidationRuns, 'findAll', async () => [
    { id: 22, purchasing_cycle_id: 10, run_number: 2 },
    { id: 21, purchasing_cycle_id: 10, run_number: 1 }
  ]);
  let capturedRunIds = null;
  t.mock.method(db.ConsolidationItems, 'findAll', async options => {
    capturedRunIds = options.where.consolidation_run_id[Op.in];
    return [
      {
        id: 300,
        consolidation_run_id: 22,
        product_id: 41,
        total_requested_quantity: '120.500',
        eligible_quantity: '100.000',
        status: 'MOQ_MET',
        product: {
          id: 41,
          product_code: 'PRD-41',
          product_name: 'Samba Rice',
          category: { category_name: 'Grains' },
          unit: { unit_code: 'KG', unit_name: 'Kilogram' }
        },
        allocations: [
          { id: 1, shop_id: 5, allocation_status: 'ELIGIBLE' },
          { id: 2, shop_id: 6, allocation_status: 'CANCELLED' }
        ]
      }
    ];
  });

  const demand = await analyticsService.getDemandAnalysis({ accessScope: { associationId: 7 } });
  assert.deepEqual(capturedRunIds, [22]);
  assert.deepEqual(demand.summary, {
    totalProducts: 1,
    totalRequests: 2,
    participatingShops: 2,
    moqMetProducts: 1
  });
  assert.deepEqual(demand.items[0], {
    id: '300',
    cycleName: 'Cycle 10',
    productCode: 'PRD-41',
    productName: 'Samba Rice',
    categoryName: 'Grains',
    shopCount: 1,
    requestedQuantity: '120.500',
    consolidatedQuantity: '100.000',
    unit: 'KG',
    moqStatus: 'MOQ_MET'
  });
});

test('HTTP RBAC boundaries for /purchasing/analytics/cycles and /purchasing/analytics/demand', async t => {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  const sign = sub =>
    jwt.sign({ sub, accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 }, process.env.JWT_SECRET, { expiresIn: 60 });

  const committeeToken = sign('30');
  const purchasingToken = sign('31');
  const committeeNoPermToken = sign('32');
  const adminToken = sign('33');
  const financeToken = sign('34');

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 12,
    full_name: 'Test User',
    email: 'test@buylink.invalid',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    if (where.user_id === 30) {
      return [{ role: { id: 5, role_code: 'ASSOCIATION_COMMITTEE', permissions: [{ permission_code: 'purchasing.summary.read' }] } }];
    }
    if (where.user_id === 31) {
      return [{ role: { id: 2, role_code: 'PURCHASING_OFFICER', permissions: [{ permission_code: 'purchasing.summary.read' }] } }];
    }
    if (where.user_id === 32) {
      return [{ role: { id: 5, role_code: 'ASSOCIATION_COMMITTEE', permissions: [{ permission_code: 'association.dashboard.read' }] } }];
    }
    if (where.user_id === 33) {
      return [{ role: { id: 1, role_code: 'ASSOCIATION_ADMIN', permissions: [{ permission_code: 'purchasing.summary.read' }] } }];
    }
    return [{ role: { id: 4, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'purchasing.summary.read' }] } }];
  });
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => []);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/purchasing/analytics`;

  for (const endpoint of ['/cycles', '/demand']) {
    assert.equal((await fetch(base + endpoint)).status, 401);

    for (const token of [committeeNoPermToken, adminToken, financeToken]) {
      assert.equal(
        (await fetch(base + endpoint, { headers: { authorization: `Bearer ${token}` } })).status,
        403
      );
    }

    for (const token of [committeeToken, purchasingToken]) {
      const res = await fetch(base + endpoint, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.ok(Array.isArray(body.data.items));
    }
  }
});
