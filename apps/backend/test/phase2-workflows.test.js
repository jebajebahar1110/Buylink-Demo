'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const purchasingService = require('../src/services/purchasing.service');
const rfqService = require('../src/services/rfqQuotation.service');
const poService = require('../src/services/purchaseOrder.service');
const purchasingRoutes = require('../src/routes/purchasing.routes');

const tx = () => ({ LOCK: { UPDATE: 'UPDATE' } });

test('replaceRequestItems rejects quantities that round to zero (0.0001)', async t => {
  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected DB access'));
  const req = {
    user: { id: 1 },
    accessScope: { associationId: 1, isAssociationWide: true, shopIds: [], representativeAreaIds: [] },
    body: { items: [{ product_id: 5, requested_quantity: 0.0001 }] }
  };
  await assert.rejects(
    purchasingService.replaceRequestItems(req, 10),
    /greater than zero/
  );
});

test('decideChangeRequest nulls FK references before REMOVE, blocks last-item REMOVE, and records prior status', async t => {
  const transaction = tx();
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ id: 8, area_id: 1 }));

  const nulled = [];
  const destroyed = [];
  const historyRows = [];
  const itemA = { id: 101, product_id: 11, async destroy() { destroyed.push(this.id); } };
  const itemB = { id: 102, product_id: 12, async destroy() { destroyed.push(this.id); } };
  const request = {
    id: 15, purchasing_cycle_id: 8, shop_id: 4, status: 'APPROVED',
    items: [itemA, itemB],
    async update(values) { Object.assign(this, values); }
  };
  const change = {
    id: 30, status: 'SUBMITTED', change_reason: 'Drop itemA',
    purchaseRequest: request,
    items: [{ id: 1, action_type: 'REMOVE', request_item_id: 101, product_id: 11, toJSON: () => ({ id: 1 }) }],
    async update(values) { Object.assign(this, values); }
  };

  t.mock.method(db.PurchaseRequestChangeRequests, 'findByPk', async () => change);
  t.mock.method(db.PurchaseRequestChangeRequestItems, 'update', async (values, opts) => {
    nulled.push({ values, where: opts.where });
    return [1];
  });
  t.mock.method(db.PurchaseRequestHistory, 'create', async row => {
    historyRows.push(row);
    return row;
  });

  const req = {
    user: { id: 99 },
    accessScope: { associationId: 3, isAssociationWide: true, shopIds: [], representativeAreaIds: [] },
    body: { decision: 'APPROVE' }
  };
  await purchasingService.decideChangeRequest(req, 30);

  assert.equal(nulled.length, 1);
  assert.deepEqual(nulled[0].values, { request_item_id: null });
  assert.deepEqual(nulled[0].where, { request_item_id: 101 });
  assert.deepEqual(destroyed, [101]);
  assert.equal(historyRows[0].previous_status, 'APPROVED');
  assert.equal(historyRows[0].new_status, 'SUBMITTED');

  // Trying to REMOVE the final remaining item fails cleanly with 409
  change.status = 'SUBMITTED';
  change.items = [{ id: 2, action_type: 'REMOVE', request_item_id: 102, product_id: 12, toJSON: () => ({ id: 2 }) }];
  await assert.rejects(
    purchasingService.decideChangeRequest(req, 30),
    err => err.statusCode === 409 && /last remaining product/i.test(err.message)
  );
});

test('updateCycleStatus enforces pending change request check and consolidation run prerequisite', async t => {
  t.mock.method(db.sequelize, 'transaction', fn => fn(tx()));
  t.mock.method(db.Areas, 'findOne', async () => ({ id: 2 }));
  let cycleStatus = 'OPEN';
  let pendingRequests = 0;
  let pendingChanges = 1;
  let completedRuns = 0;

  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({
    id: 7, status: cycleStatus, area_id: 2,
    async update(values) { Object.assign(this, values); }
  }));
  t.mock.method(db.PurchaseRequests, 'count', async () => pendingRequests);
  t.mock.method(db.PurchaseRequestChangeRequests, 'count', async () => pendingChanges);
  t.mock.method(db.ConsolidationRuns, 'count', async () => completedRuns);

  const req = { accessScope: { associationId: 1, isAssociationWide: true }, body: { status: 'CLOSED' } };
  await assert.rejects(
    purchasingService.updateCycleStatus(req, 7),
    /change requests are pending review/i
  );

  cycleStatus = 'CLOSED';
  req.body = { status: 'CONSOLIDATED' };
  await assert.rejects(
    purchasingService.updateCycleStatus(req, 7),
    err => err.statusCode === 409 && /Run consolidation/i.test(err.message)
  );

  completedRuns = 1;
  const updated = await purchasingService.updateCycleStatus(req, 7);
  assert.equal(updated.status, 'CONSOLIDATED');
});

test('runConsolidation evaluates MOQ only for APPROVED/ACTIVE supplier organizations', async t => {
  const transaction = tx();
  let capturedAvailabilityQuery;
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({
    id: 7, status: 'CLOSED', area_id: 2, async update(values) { Object.assign(this, values); }
  }));
  t.mock.method(db.PurchaseRequestChangeRequests, 'count', async () => 0);
  t.mock.method(db.PurchaseRequests, 'findAll', async () => [{
    id: 1, shop_id: 4, status: 'APPROVED',
    items: [{ id: 10, product_id: 50, requested_quantity: '10.000', approved_quantity: '10.000' }]
  }]);
  t.mock.method(db.ConsolidationRuns, 'max', async () => 0);
  t.mock.method(db.ConsolidationRuns, 'create', async v => ({ id: 2, ...v, async update(x) { Object.assign(this, x); } }));
  t.mock.method(db.ConsolidationItems, 'create', async v => ({ id: 3, ...v }));
  t.mock.method(db.ConsolidationAllocations, 'create', async v => v);
  t.mock.method(db.SupplierProductAvailability, 'findAll', async opts => {
    capturedAvailabilityQuery = opts;
    return [];
  });

  await purchasingService.runConsolidation({ user: { id: 9 }, accessScope: { associationId: 1, isAssociationWide: true }, body: {} }, 7);
  assert.equal(capturedAvailabilityQuery.include[0].model, db.SupplierOrganizations);
  assert.equal(capturedAvailabilityQuery.include[0].required, true);
});

test('createRfq enforces completed consolidation run and blocks duplicate active RFQs', async t => {
  const transaction = {
    LOCK: { UPDATE: 'UPDATE' },
    async commit() {},
    async rollback() {}
  };
  let runStatus = 'IN_PROGRESS';
  let duplicateRfq = null;

  t.mock.method(db.sequelize, 'transaction', async () => transaction);
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findOne', async () => ({ id: 7 }));
  t.mock.method(db.ConsolidationRuns, 'findOne', async () => ({ id: 5, status: runStatus }));
  t.mock.method(db.RFQs, 'findOne', async () => duplicateRfq);

  const validBody = {
    purchasing_cycle_id: 7,
    consolidation_run_id: 5,
    title: 'Rice RFQ',
    quotation_deadline: new Date(Date.now() + 86400000).toISOString(),
    supplier_organization_ids: [11]
  };

  await assert.rejects(
    rfqService.createRfq(validBody, { id: 1, association_id: 1 }),
    err => err.statusCode === 409 && /completed/i.test(err.message)
  );

  runStatus = 'COMPLETED';
  duplicateRfq = { id: 99, status: 'DRAFT' };
  await assert.rejects(
    rfqService.createRfq(validBody, { id: 1, association_id: 1 }),
    err => err.statusCode === 409 && /active RFQ already exists/i.test(err.message)
  );
});

test('createOrUpdateDraft rejects past valid_until and decideQuotation rejects expired quotes + audits selection', async t => {
  const transaction = tx();
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));

  // Past valid_until rejected
  t.mock.method(db.RFQSupplierInvitations, 'findOne', async ({ attributes }) => attributes ? { rfq_id: 1 } : {
    id: 5, rfq_id: 1, response_deadline: new Date(Date.now() + 86400000)
  });
  t.mock.method(db.RFQs, 'findOne', async () => ({ id: 1, status: 'OPEN', items: [{ id: 20, requested_quantity: '10.000' }], quotation_deadline: new Date(Date.now() + 86400000), supplierInvitations: [{ id: 5 }] }));
  t.mock.method(db.SupplierQuotations, 'findOne', async () => null);
  t.mock.method(db.RFQItems, 'findAll', async () => [{ id: 20, requested_quantity: '10.000' }]);

  await assert.rejects(
    rfqService.createOrUpdateDraft({
      invitation_id: 5,
      valid_until: '2020-01-01',
      items: [{ rfq_item_id: 20, offered_quantity: '10.000', unit_price: '100.00', currency_code: 'LKR' }]
    }, { id: 4, supplier_organization_id: 7 }),
    err => err.statusCode === 400 && /past/i.test(err.message)
  );

  // decideQuotation rejects expired quote and audits valid quote
  const audits = [];
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.RFQs, 'findOne', async () => ({
    id: 1, status: 'OPEN', supplierInvitations: [{ id: 5 }],
    async update(v) { Object.assign(this, v); }
  }));
  let selectedQuote = {
    id: 10, invitation_id: 5, status: 'SUBMITTED', revision_number: 1, valid_until: '2020-01-01',
    items: [{ currency_code: 'LKR' }]
  };
  t.mock.method(db.SupplierQuotations, 'findOne', async ({ where }) => {
    if (where.id === 10) return selectedQuote;
    return null;
  });
  await assert.rejects(
    rfqService.decideQuotation(1, { selected_quotation_id: 10, justification: 'Best price' }, { id: 8, association_id: 1 }),
    err => err.statusCode === 409 && /expired/i.test(err.message)
  );

  selectedQuote.valid_until = '2099-01-01';
  t.mock.method(db.QuotationDecisions, 'findOne', async ({ where }) => where.is_current ? { id: 50, decision_number: 1 } : null);
  t.mock.method(db.QuotationDecisions, 'update', async () => [0]);
  t.mock.method(db.QuotationDecisions, 'create', async v => v);
  t.mock.method(db.SupplierQuotations, 'findAll', async () => [{ id: 10, invitation_id: 5, status: 'SUBMITTED', async update() {} }]);
  t.mock.method(db.RFQSupplierInvitations, 'update', async () => [1]);
  t.mock.method(db.AuditLogs, 'create', async row => { audits.push(row); return row; });

  await rfqService.decideQuotation(1, { selected_quotation_id: 10, justification: 'Best price' }, { id: 8, association_id: 1 });
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, 'QUOTATION_SELECTED');
});

test('listShopPurchaseOrders hides DRAFT orders and returns empty when non-ISSUED status requested', async t => {
  let seenWhere;
  let seenInclude;
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.RFQs, 'findAll', async () => [{ id: 30 }]);
  t.mock.method(db.PurchaseOrders, 'findAll', async opts => {
    seenWhere = opts.where;
    seenInclude = opts.include;
    return [{ id: 70, status: 'ISSUED' }];
  });

  const req = { accessScope: { associationId: 1, shopIds: [5] }, query: {} };
  const list = await poService.listShopPurchaseOrders(req);
  assert.equal(list.length, 1);
  assert.equal(seenWhere.status, 'ISSUED');
  const allocInclude = seenInclude.find(i => i.as === 'items').include.find(i => i.as === 'allocations');
  assert.equal(allocInclude.include[0].as, 'shop');

  const draftQueryResult = await poService.listShopPurchaseOrders({ ...req, query: { status: 'DRAFT' } });
  assert.deepEqual(draftQueryResult, []);
});

test('request detail and change request routes enforce shop scope and expose data safely', async t => {
  const reqDetailRoute = purchasingRoutes.stack.find(l => l.route?.path === '/requests/:requestId' && l.route.methods.get);
  const crListRoute = purchasingRoutes.stack.find(l => l.route?.path === '/requests/:requestId/change-requests' && l.route.methods.get);
  assert.ok(reqDetailRoute);
  assert.ok(crListRoute);

  t.mock.method(db.PurchaseRequests, 'findByPk', async () => ({ id: 9, purchasing_cycle_id: 2, shop_id: 22 }));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ id: 2, area_id: 1 }));
  t.mock.method(db.Shops, 'findOne', async () => ({ id: 22, area_id: 1 }));

  const shopBReq = {
    accessScope: { associationId: 1, isAssociationWide: false, shopIds: [11], representativeAreaIds: [] }
  };
  await assert.rejects(purchasingService.getRequestDetails(shopBReq, 9), err => err.statusCode === 403);
  await assert.rejects(purchasingService.listRequestChangeRequests(shopBReq, 9), err => err.statusCode === 403);
});

test('replaceRequestItems & submitChangeRequest enforce unit_id consistency and valid/invalid quantities', async t => {
  const transaction = tx();
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({
    id: 8, area_id: 1, status: 'OPEN',
    request_open_at: new Date(Date.now() - 60000),
    request_close_at: new Date(Date.now() + 86400000)
  }));
  t.mock.method(db.Shops, 'findOne', async () => ({ id: 4, area_id: 1 }));
  t.mock.method(db.Shops, 'findByPk', async () => ({ id: 4, area_id: 1 }));
  t.mock.method(db.PurchaseRequests, 'findByPk', async () => ({
    id: 10, purchasing_cycle_id: 8, shop_id: 4, status: 'DRAFT', reviewed_by: null, reviewed_at: null, locked_at: null
  }));
  t.mock.method(db.Products, 'findAll', async () => [{ id: 5, unit_id: 2 }]);

  const baseReq = {
    user: { id: 1 },
    accessScope: { associationId: 1, isAssociationWide: false, shopIds: [4], representativeAreaIds: [] },
  };

  for (const invalidQty of [0, -5, 0.0001]) {
    await assert.rejects(
      purchasingService.replaceRequestItems({ ...baseReq, body: { items: [{ product_id: 5, requested_quantity: invalidQty }] } }, 10),
      err => err.statusCode === 400
    );
  }

  await assert.rejects(
    purchasingService.replaceRequestItems({ ...baseReq, body: { items: [{ product_id: 5, unit_id: 99, requested_quantity: 2.5 }] } }, 10),
    /does not match the product catalogue unit/i
  );

  // Valid fractional quantity 0.001 with matching unit_id persists cleanly
  let persistedRows = [];
  t.mock.method(db.PurchaseRequestItems, 'destroy', async () => 0);
  t.mock.method(db.PurchaseRequests, 'findByPk', async () => ({
    id: 10, purchasing_cycle_id: 8, shop_id: 4, status: 'DRAFT', reviewed_by: null, reviewed_at: null, locked_at: null,
    async update() {}
  }));
  t.mock.method(db.PurchaseRequestItems, 'bulkCreate', async rows => { persistedRows = rows; return rows; });
  t.mock.method(db.PurchaseRequestHistory, 'create', async () => ({}));

  await purchasingService.replaceRequestItems({ ...baseReq, body: { items: [{ product_id: 5, unit_id: 2, requested_quantity: 0.001 }] } }, 10);
  assert.equal(persistedRows[0].requested_quantity, 0.001);
});

test('runConsolidation eliminates floating-point drift on decimal sums (0.1 + 0.2 === 0.3)', async t => {
  const transaction = tx();
  let createdItem;
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({
    id: 7, status: 'CLOSED', area_id: 2, async update(v) { Object.assign(this, v); }
  }));
  t.mock.method(db.PurchaseRequestChangeRequests, 'count', async () => 0);
  t.mock.method(db.PurchaseRequests, 'findAll', async () => [
    { id: 1, shop_id: 4, status: 'APPROVED', items: [{ id: 10, product_id: 50, requested_quantity: '0.100', approved_quantity: '0.100' }] },
    { id: 2, shop_id: 5, status: 'APPROVED', items: [{ id: 11, product_id: 50, requested_quantity: '0.200', approved_quantity: '0.200' }] },
  ]);
  t.mock.method(db.ConsolidationRuns, 'max', async () => 0);
  t.mock.method(db.ConsolidationRuns, 'create', async v => ({ id: 2, ...v, async update(x) { Object.assign(this, x); } }));
  t.mock.method(db.ConsolidationItems, 'create', async v => { createdItem = v; return { id: 3, ...v }; });
  t.mock.method(db.ConsolidationAllocations, 'create', async v => v);
  t.mock.method(db.SupplierProductAvailability, 'findAll', async () => []);

  await purchasingService.runConsolidation({ user: { id: 9 }, accessScope: { associationId: 1, isAssociationWide: true }, body: {} }, 7);
  assert.equal(createdItem.total_requested_quantity, 0.3);
  assert.equal(createdItem.eligible_quantity, 0.3);
  assert.equal(createdItem.rejected_quantity, 0);
});

test('cross-shop write isolation blocks foreign Shop Owner from editing, submitting, cancelling, or changing requests', async t => {
  const transaction = tx();
  t.mock.method(db.sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ id: 8, area_id: 1, status: 'OPEN', request_open_at: new Date(Date.now() - 60000), request_close_at: new Date(Date.now() + 86400000) }));
  t.mock.method(db.Shops, 'findOne', async () => ({ id: 22, area_id: 1 }));
  t.mock.method(db.PurchaseRequests, 'findByPk', async () => ({ id: 9, purchasing_cycle_id: 8, shop_id: 22, status: 'DRAFT' }));

  const shopBReq = {
    user: { id: 55 },
    accessScope: { associationId: 1, isAssociationWide: false, shopIds: [11], representativeAreaIds: [] },
    body: { items: [{ product_id: 5, requested_quantity: 2 }], change_reason: 'Steal', items_change: [] }
  };
  await assert.rejects(purchasingService.replaceRequestItems(shopBReq, 9), err => err.statusCode === 403);
  await assert.rejects(purchasingService.submitRequest(shopBReq, 9), err => err.statusCode === 403);
  await assert.rejects(purchasingService.cancelRequest(shopBReq, 9), err => err.statusCode === 403);
  await assert.rejects(
    purchasingService.submitChangeRequest({ ...shopBReq, body: { change_reason: 'Unauthorized', items: [{ action_type: 'REMOVE', request_item_id: 1 }] } }, 9),
    err => err.statusCode === 403
  );
});

test('synthetic E2E cleanup ledger refuses non-synthetic and unregistered historical records', () => {
  const {
    createSyntheticCleanupLedger,
    registerSyntheticRecord,
    assertEligibleForSyntheticCleanup,
    buildSyntheticCleanupPlan,
  } = require('../scripts/phase2-e2e-cleanup-ledger');

  const ledger = createSyntheticCleanupLedger({ runTag: 'P2E2E-TESTRUN1' });
  registerSyntheticRecord(ledger, 'cycle', { id: 500, cycle_code: 'P2E2E-TESTRUN1' });
  registerSyntheticRecord(ledger, 'purchase_request', { id: 600, cycleId: 500 });
  registerSyntheticRecord(ledger, 'purchase_order', { id: 700, cycleId: 500, po_number: 'PO-TEST' });

  const plan = buildSyntheticCleanupPlan(ledger);
  assert.deepEqual(plan.cycleIds, [500]);
  assert.deepEqual(plan.purchaseRequestIds, [600]);
  assert.deepEqual(plan.purchaseOrderIds, [700]);

  assert.throws(
    () => registerSyntheticRecord(ledger, 'cycle', { id: 1, cycle_code: 'DEMO-CYC-REAL1' }),
    /does not match synthetic runTag/
  );
  assert.throws(
    () => assertEligibleForSyntheticCleanup(ledger, 'cycle', { id: 47, cycle_code: 'P2E2E-742236' }),
    /not registered in run ledger/
  );
  assert.throws(
    () => assertEligibleForSyntheticCleanup(ledger, 'shop', { id: 17 }),
    /cannot be targeted by synthetic cleanup/
  );
});
