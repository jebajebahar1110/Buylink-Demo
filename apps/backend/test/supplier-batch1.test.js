'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const quotes = require('../src/services/rfqQuotation.service');
const orders = require('../src/services/purchaseOrder.service');
const routes = require('../src/routes/purchaseOrder.routes');
const { Op } = db.Sequelize;

for (const submitRevision of [true, false]) test('officer and supplier handoff to issued PO, revision submitted: ' + submitRevision, async t => {
  let nextId = 10;
  let lockOwner;
  let queue = Promise.resolve();
  const rfqItems = [{ id: 31, consolidation_item_id: 57, product_id: 15, unit_id: 12, requested_quantity: '20.000' }];
  const invite = { id: 5, rfq_id: 2, supplier_organization_id: 7, status: 'INVITED', response_deadline: new Date(Date.now() + 60000) };
  const other = { id: 6, rfq_id: 2, supplier_organization_id: 8, status: 'INVITED', response_deadline: invite.response_deadline };
  const rfq = { id: 2, rfq_number: 'RFQ-2', status: 'OPEN', items: rfqItems, purchasing_cycle_id: 3,
    supplierInvitations: [invite, other] };
  const versions = [];
  let decision;
  let po;
  let poItems;
  const entity = data => data && { ...data, update: async values => Object.assign(data, values) };
  const eq = (actual, expected) => {
    if (expected && typeof expected === 'object') {
      if (expected[Op.in]) return expected[Op.in].includes(actual);
      if (expected[Op.gt] != null) return actual > expected[Op.gt];
      if (expected[Op.lt] != null) return actual < expected[Op.lt];
    }
    return actual === expected || (Number.isInteger(actual) && typeof expected === 'string' && String(actual) === expected);
  };
  const matches = (row, query) => Object.entries(query).every(([key, value]) => eq(row[key], value));
  const mapped = row => row && { ...entity(row), invitation: { ...entity(row.invitation_id === 5 ? invite : other), rfq } };
  const locked = options => {
    assert.equal(options.transaction, lockOwner);
    assert.equal(options.lock, 'UPDATE');
  };
  t.mock.method(db.sequelize, 'query', () => assert.fail('Unexpected database access'));
  t.mock.method(db.sequelize, 'transaction', async work => {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    const next = queue.then(async () => {
      try { return await work(tx); } finally { lockOwner = undefined; }
    });
    queue = next.catch(() => {});
    return next;
  });
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 19 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 3 }]);
  t.mock.method(db.RFQs, 'findOne', async options => {
    if (options.lock) lockOwner = options.transaction;
    return entity(rfq);
  });
  t.mock.method(db.RFQItems, 'findAll', async () => rfqItems);
  t.mock.method(db.RFQSupplierInvitations, 'findOne', async options => {
    if (options.lock) locked(options);
    return [invite, other].find(row => matches(row, options.where));
  });
  t.mock.method(db.RFQSupplierInvitations, 'update', async (data, { where }) => {
    for (const row of [invite, other].filter(row => matches(row, where))) Object.assign(row, data);
  });
  t.mock.method(db.SupplierQuotations, 'findOne', async options => {
    if (options.transaction) locked(options);
    const visible = options.include?.find(include => include.as === 'invitation')?.where || {};
    return versions.map(mapped).find(row => matches(row, options.where) && matches(row.invitation, visible));
  });
  t.mock.method(db.SupplierQuotations, 'findAll', async options => {
    locked(options);
    return versions.filter(row => matches(row, options.where)).sort((a,b) => b.revision_number - a.revision_number).map(mapped);
  });
  t.mock.method(db.SupplierQuotations, 'findByPk', async id => mapped(versions.find(row => row.id === id)));
  t.mock.method(db.SupplierQuotations, 'create', async data => {
    const row = { ...data, id: nextId++, items: [] };
    versions.push(row);
    return row;
  });
  t.mock.method(db.SupplierQuotations, 'update', async (data, { where }) => {
    const rows = versions.filter(row => matches(row, where));
    for (const row of rows) Object.assign(row, data);
    return [rows.length];
  });
  t.mock.method(db.SupplierQuotationItems, 'destroy', async options => {
    versions.find(row => row.id === options.where.quotation_id).items = [];
  });
  t.mock.method(db.SupplierQuotationItems, 'bulkCreate', async lines => {
    for (const line of lines) versions.find(row => row.id === line.quotation_id).items.push({ ...line, id: nextId++ });
  });
  t.mock.method(db.QuotationDecisions, 'findOne', async () => decision && {
    ...decision, selectedQuotation: mapped(versions.find(row => row.id === decision.selected_quotation_id))
  });
  t.mock.method(db.QuotationDecisions, 'update', async () => {});
  t.mock.method(db.QuotationDecisions, 'create', async data => { decision = data; return data; });
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ where }) => po && matches(po, where) ? { ...entity(po), rfq, items: poItems } : null);
  t.mock.method(db.PurchaseOrders, 'create', async data => { po = { ...data, id: 80 }; return po; });
  t.mock.method(db.PurchaseOrderItems, 'bulkCreate', async rows => { poItems = rows; });
  t.mock.method(db.AuditLogs, 'create', async () => {});
  t.mock.method(db.ShopAdvances, 'findOne', async () => null);
  t.mock.method(db.ShopAdvances, 'create', async data => ({ id: data.po_allocation_id || 1, ...data }));
  t.mock.method(db.ShopAdvanceHistory, 'create', async data => data);

  const supplier = { id: 9, supplier_organization_id: 7 };
  const officer = { id: 11, association_id: 12 };
  const lines = [{ rfq_item_id: 31, offered_quantity: '5.125', unit_price: '12.30' }];
  for (const invalid of [{ unit_price: '1.234' }, { currency_code: 'USDD' }, { offered_quantity: '1.0001' }, { estimated_delivery_days: 4294967296 }]) {
    await assert.rejects(quotes.createOrUpdateDraft({ invitation_id: 5, items: [{ ...lines[0], ...invalid }] }, supplier), { statusCode: 400 });
  }
  await assert.rejects(quotes.createOrUpdateDraft({ invitation_id: 5, valid_until: '2026-02-30', items: lines }, supplier), { statusCode: 400 });
  const original = await quotes.createOrUpdateDraft({ invitation_id: 5, items: lines }, supplier);
  assert.match(original.draft_version, /^[a-f0-9]{64}$/);
  await assert.rejects(quotes.submitQuotation(original.id, supplier, {}), { statusCode: 409 });
  const firstSave = { invitation_id: 5, items: lines, draft_version: original.draft_version };
  const saves = await Promise.allSettled([quotes.createOrUpdateDraft(firstSave, supplier), quotes.createOrUpdateDraft(firstSave, supplier)]);
  assert.equal(saves.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(saves.find(result => result.status === 'rejected').reason.statusCode, 409);
  const current = saves.find(result => result.status === 'fulfilled').value;
  await quotes.submitQuotation(current.id, supplier, { draft_version: current.draft_version });
  const rev = await quotes.reviseQuotation(current.id, { revision_reason: 'New price', items: lines }, supplier);
  assert.equal(rev.is_current, false);
  assert.equal(versions[0].status, 'SUBMITTED');
  assert.equal(versions[0].is_current, true);
  await assert.rejects(quotes.decideQuotation(2, { selected_quotation_id: rev.id, justification: 'Draft' }, officer), { statusCode: 404 });
  await assert.rejects(quotes.reviseQuotation(current.id, { revision_reason: 'Again', items: lines }, supplier), { statusCode: 409 });
  await assert.rejects(quotes.submitQuotation(rev.id, { id: 9, supplier_organization_id: 8 }, { draft_version: rev.draft_version }), { statusCode: 404 });
  if (submitRevision) {
    await quotes.submitQuotation(rev.id, supplier, { draft_version: rev.draft_version });
    assert.equal(versions[0].status, 'SUPERSEDED');
    assert.equal(versions[0].is_current, false);
    assert.equal(versions[1].status, 'SUBMITTED');
  }
  const otherDraft = await quotes.createOrUpdateDraft({ invitation_id: 6, items: lines }, { id: 17, supplier_organization_id: 8 });
  const selectedId = submitRevision ? rev.id : current.id;
  const pick = () => quotes.decideQuotation(2, { selected_quotation_id: selectedId, justification: 'Current submitted offer' }, officer);
  const selections = await Promise.allSettled([pick(), pick()]);
  assert.equal(selections.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(selections.find(result => result.status === 'rejected').reason.statusCode, 409);
  assert.equal(decision.selected_quotation_id, selectedId);
  if (!submitRevision) assert.equal(versions[1].status, 'CLOSED');
  assert.equal(versions.find(row => row.id === otherDraft.id).status, 'CLOSED');
  assert.equal(other.status, 'NOT_SELECTED');
  await assert.rejects(quotes.submitQuotation(otherDraft.id, { id: 17, supplier_organization_id: 8 }, { draft_version: otherDraft.draft_version }), { statusCode: 409 });
  await orders.createPurchaseOrder({ body: { rfq_id: 2 }, user: officer, accessScope: { associationId: 12 } });
  assert.equal(po.supplier_organization_id, 7);
  assert.equal(po.status, 'DRAFT');
  assert.equal(poItems[0].ordered_quantity, '5.125');
  assert.equal(poItems[0].unit_price, '12.30');
  const supplierRequest = { params: { purchaseOrderId: '80' }, supplierUser: supplier };
  await assert.rejects(orders.getSupplierPurchaseOrder(supplierRequest), { statusCode: 404 });
  poItems[0].allocations = [
    { id: 1, consolidation_allocation_id: 101, shop_id: 1, allocated_quantity: '2.125', status: 'ACTIVE', update: async () => {} },
    { id: 2, consolidation_allocation_id: 102, shop_id: 2, allocated_quantity: '3.000', status: 'ACTIVE', update: async () => {} }
  ];
  await orders.issuePurchaseOrder({ user: officer, accessScope: { associationId: 12 } }, 80);
  t.mock.method(db.PurchaseOrderSupplierResponses, 'findOne', async () => null);
  const issued = await orders.getSupplierPurchaseOrder(supplierRequest);
  assert.equal(issued.status, 'ISSUED');
  assert.equal(issued.acknowledgement, null);
  assert.equal(issued.items[0].allocations.length, 2);
});

test('supplier detail and repeated acknowledgement are organization and issuance scoped', async t => {
  let queue = Promise.resolve();
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let receipt;
  const po = { id: 81, status: 'ISSUED', supplier_organization_id: 7, items: [{ allocations: [{ shop_id: 1 }, { shop_id: 2 }] }] };
  t.mock.method(db.sequelize, 'transaction', work => {
    const next = queue.then(() => work(tx));
    queue = next.catch(() => {});
    return next;
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ where, lock }) => {
    if (lock) assert.equal(lock, 'UPDATE');
    return Object.entries(where).every(([key, value]) => po[key] === value) ? po : null;
  });
  t.mock.method(db.PurchaseOrderSupplierResponses, 'findOne', async ({ where }) => {
    assert.deepEqual(where, { purchase_order_id: 81, response_type: 'ACKNOWLEDGEMENT' });
    return receipt;
  });
  const create = t.mock.method(db.PurchaseOrderSupplierResponses, 'create', async values => {
    receipt = { ...values, id: 19 };
    return receipt;
  });
  const req = { params: { purchaseOrderId: '81' }, supplierUser: { id: 9, supplier_organization_id: 7 } };
  for (const action of [orders.getSupplierPurchaseOrder, orders.acknowledgeSupplierPurchaseOrder]) {
    await assert.rejects(action({ ...req, supplierUser: { id: 12, supplier_organization_id: 8 } }), { statusCode: 404 });
    po.status = 'DRAFT';
    await assert.rejects(action(req), { statusCode: 404 });
    po.status = 'ISSUED';
  }
  await assert.rejects(orders.acknowledgeSupplierPurchaseOrder({ ...req, body: { status: 'ACCEPTED' } }), { statusCode: 400 });
  const [first, second] = await Promise.all([orders.acknowledgeSupplierPurchaseOrder(req), orders.acknowledgeSupplierPurchaseOrder(req)]);
  assert.deepEqual(first, second);
  assert.equal(create.mock.callCount(), 1);
  assert.equal(first.response_status, 'ACKNOWLEDGED');
  const detail = await orders.getSupplierPurchaseOrder(req);
  assert.equal(detail.acknowledgement.id, 19);
  assert.equal(detail.items[0].allocations.length, 2);
  assert.equal(po.status, 'ISSUED');
  for (const suffix of ['', '/acknowledge']) {
    const path = '/supplier/purchase-orders/:purchaseOrderId' + suffix;
    const layer = routes.stack.find(entry => entry.route?.path === path);
    assert.equal(layer.route.stack[0].name, 'authenticateSupplier');
  }
});

test('mounted supplier acknowledgement and detail routes require a Supplier bearer token', async t => {
  const { randomBytes } = require('node:crypto');
  const { once } = require('node:events');
  const jwt = require('jsonwebtoken');
  const key = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = key;
  t.after(() => { delete process.env.JWT_SECRET; });
  t.mock.method(db.sequelize, 'query', () => assert.fail('Unexpected database access'));
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.SupplierUsers, 'findOne', async () => ({
    id: '9', supplier_organization_id: '7', token_version: 1, organization: { status: 'APPROVED' }
  }));
  const detail = t.mock.method(orders, 'getSupplierPurchaseOrder', async req => {
    assert.equal(req.params.purchaseOrderId, '81');
    assert.equal(req.supplierUser.supplier_organization_id, '7');
    return { id: '81', acknowledgement: null };
  });
  const acknowledgement = t.mock.method(orders, 'acknowledgeSupplierPurchaseOrder', async req => {
    assert.equal(req.supplierUser.id, '9');
    assert.deepEqual(req.body, {});
    return { id: '20', response_status: 'ACKNOWLEDGED' };
  });
  const server = require('../src/app').listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/supplier/purchase-orders/81';
  const { randomUUID } = require('node:crypto');
  const association = jwt.sign({ accountType: 'ASSOCIATION', sub: '9', jti: randomUUID(), tokenVersion: 1 }, key, { expiresIn: 60 });
  const supplier = jwt.sign({ accountType: 'SUPPLIER', sub: '9', supplierOrganizationId: '7', jti: randomUUID(), tokenVersion: 1 }, key, { expiresIn: 60 });
  assert.equal((await fetch(base)).status, 401);
  assert.equal((await fetch(base + '/acknowledge', { method: 'POST', headers: { Authorization: 'Bearer ' + association } })).status, 401);
  const request = async (url, method, data) => {
    const response = await fetch(url, { method, headers: { Authorization: 'Bearer ' + supplier } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data });
  };
  await request(base, 'GET', { id: '81', acknowledgement: null });
  await request(base + '/acknowledge', 'POST', { id: '20', response_status: 'ACKNOWLEDGED' });
  assert.equal(detail.mock.callCount(), 1);
  assert.equal(acknowledgement.mock.callCount(), 1);
});
