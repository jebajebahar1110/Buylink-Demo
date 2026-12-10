'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const service = require('../src/services/productProposal.service');
const routes = require('../src/routes/productProposal.routes');

const supplier = { supplier_organization_id: '21' };
const otherSupplier = { supplier_organization_id: '22' };
const admin = { id: '9', association_id: '8' };
const input = { product_name: 'Wholegrain Rice', category_id: '2', unit_id: '3', size_or_variant: '2 kg' };

function persistence(t) {
  const proposals = [];
  const reviews = [];
  const products = [{ id: 40, product_name: 'Existing catalogue product' }];
  const row = values => ({
    ...values,
    async update(changes) { Object.assign(this, changes); return this; },
    toJSON() { const { update, toJSON, ...data } = this; return data; }
  });
  const matches = (entry, where) => Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object') return entry[key] !== 'DRAFT';
    return String(entry[key]) === String(value);
  });
  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected database query'));
  let pending = Promise.resolve();
  t.mock.method(db.sequelize, 'transaction', (_options, work) => {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    const run = pending.then(() => work(tx));
    pending = run.catch(() => {});
    return run;
  });
  for (const model of [db.ProductCategories, db.ProductUnits, db.Brands]) {
    t.mock.method(model, 'findOne', async ({ where }) => ({ id: where.id }));
  }
  t.mock.method(db.ProductProposals, 'create', async values => {
    const proposal = row({ id: proposals.length + 1, master_product_id: null, ...values });
    proposals.push(proposal);
    return proposal;
  });
  t.mock.method(db.ProductProposals, 'findOne', async ({ where, transaction, lock }) => {
    if (transaction) assert.equal(lock, 'UPDATE');
    return proposals.find(entry => matches(entry, where));
  });
  t.mock.method(db.ProductProposals, 'findAndCountAll', async ({ where }) => {
    const rows = proposals.filter(entry => matches(entry, where));
    return { rows, count: rows.length };
  });
  t.mock.method(db.ProductProposalReviews, 'create', async values => {
    assert.ok(!reviews.some(entry => matches(entry, { proposal_id: values.proposal_id, revision: values.revision })));
    reviews.push(row(values));
  });
  t.mock.method(db.ProductProposalReviews, 'findOne', async ({ where }) => reviews.find(entry => matches(entry, where)));
  t.mock.method(db.ProductProposalReviews, 'findAll', async ({ where, attributes }) => reviews
    .filter(entry => matches(entry, where)).reverse()
    .map(entry => Object.fromEntries(attributes.map(key => [key, entry[key]]))));
  t.mock.method(db.Products, 'findOne', async ({ where, transaction, lock }) => {
    assert.ok(transaction);
    assert.equal(lock, 'UPDATE');
    return products.find(entry => matches(entry, where));
  });
  t.mock.method(db.Products, 'create', async (values, { transaction }) => {
    assert.ok(transaction);
    const item = { ...values, id: 40 + products.length };
    products.push(item);
    return item;
  });
  t.mock.method(db.Products, 'findByPk', async id => products.find(entry => entry.id === id));
  return { products };
}

test('supplier creates and submits only its proposals, with immutable pending details', async t => {
  persistence(t);
  await assert.rejects(service.create({ ...input, master_product_id: '20' }, supplier), { statusCode: 400 });
  const draft = await service.create(input, supplier);
  assert.equal(draft.status, 'DRAFT');
  assert.equal((await service.list({}, otherSupplier)).items.length, 0);
  assert.equal((await service.list({}, supplier)).items.length, 1);
  await assert.rejects(service.detail(draft.id, otherSupplier), { statusCode: 404 });
  await assert.rejects(service.edit(draft.id, input, otherSupplier), { statusCode: 404 });
  await assert.rejects(service.submit(draft.id, {}, otherSupplier), { statusCode: 404 });
  assert.equal((await service.list({})).items.length, 0);
  assert.equal((await service.submit(draft.id, {}, supplier)).status, 'PENDING_REVIEW');
  await assert.rejects(service.submit(draft.id, {}, supplier), { statusCode: 409 });
  await assert.rejects(service.edit(draft.id, { description: 'Changed' }, supplier), { statusCode: 409 });
  assert.equal((await service.list({ status: 'PENDING_REVIEW' })).items.length, 1);
});

test('global review requires a reason, records it, and preserves the rejected revision after correction', async t => {
  const { products } = persistence(t);
  const draft = await service.create(input, supplier);
  await service.submit(draft.id, {}, supplier);
  await assert.rejects(service.decide(draft.id, { revision: 1, reason: '  ' }, admin, 'REJECTED'), { statusCode: 400 });
  assert.equal((await service.decide(draft.id, { revision: 1, reason: 'Confirm pack size' }, admin, 'REJECTED')).status, 'REJECTED');
  await assert.rejects(service.decide(draft.id, { revision: 1, reason: 'Same decision' }, admin, 'REJECTED'), { statusCode: 409 });
  assert.equal(products.length, 1);
  const rejected = await service.detail(draft.id, supplier);
  assert.equal(rejected.history[0].rejection_reason, 'Confirm pack size');
  assert.equal(Object.hasOwn(rejected.history[0], 'reviewed_by'), false);
  assert.equal((await service.detail(draft.id)).history[0].reviewed_by, admin.id);
  await assert.rejects(service.submit(draft.id, {}, supplier), { statusCode: 409 });
  await service.edit(draft.id, { size_or_variant: '3 kg' }, supplier);
  assert.equal((await service.submit(draft.id, {}, supplier)).revision, 2);
  await assert.rejects(service.decide(draft.id, { revision: 1 }, admin, 'APPROVED'), { statusCode: 409 });
  const updated = await service.detail(draft.id, supplier);
  assert.deepEqual(updated.history.map(review => review.submitted_product.size_or_variant), ['3 kg', '2 kg']);
  assert.equal(updated.history[1].decision, 'REJECTED');
});

test('serialized concurrent approval and retry return one global active master and preserve existing IDs', async t => {
  const { products } = persistence(t);
  for (const model of [db.SupplierProductAvailability, db.PurchaseRequestItems, db.PurchaseOrderItems]) {
    t.mock.method(model, 'create', async () => assert.fail('Approval must not write to existing workflows'));
  }
  const draft = await service.create(input, supplier);
  await service.submit(draft.id, {}, supplier);
  const decide = () => service.decide(draft.id, { revision: 1 }, admin, 'APPROVED');
  const results = await Promise.all([decide(), decide()]);
  assert.deepEqual(results.map(row => row.master_product_id), [41, 41]);
  assert.equal((await decide()).master_product_id, 41);
  assert.equal(products.length, 2);
  assert.equal(products[0].id, 40);
  assert.equal(products[1].status, 'ACTIVE');
  assert.equal(products[1].product_name, input.product_name);
  await assert.rejects(service.edit(draft.id, { product_name: 'Changed' }, supplier), { statusCode: 409 });
  const duplicate = await service.create(input, otherSupplier);
  await service.submit(duplicate.id, {}, otherSupplier);
  await assert.rejects(service.decide(duplicate.id, { revision: 1 }, admin, 'APPROVED'), { statusCode: 409 });
  assert.equal(duplicate.status, 'PENDING_REVIEW');
  assert.equal(products.length, 2);
});

test('review routes require Association Admin and the corresponding permissions', () => {
  function status(path, roles, keys) {
    const route = routes.stack.find(layer => layer.route?.path === path).route;
    const req = { accessScope: { associationId: '8' },
      user: { association_id: '8', roles: roles.map(code => ({ code })), permissions: keys.map(code => ({ code })) } };
    const res = { status(code) { this.code = code; return this; }, json() {} };
    for (const { handle } of route.stack.slice(1, -1)) {
      handle(req, res, () => {});
      if (res.code) return res.code;
    }
    return 200;
  }
  for (const decision of ['approve', 'reject']) {
    const path = '/admin/product-proposals/:id/' + decision;
    const keys = ['product_proposals.review', 'product_proposals.' + decision];
    assert.equal(status(path, ['ASSOCIATION_ADMIN'], keys), 200);
    assert.equal(status(path, ['ASSOCIATION_ADMIN'], keys.slice(0, 1)), 403);
    for (const role of ['PURCHASING_OFFICER', 'ASSOCIATION_COMMITTEE', 'FINANCE_OFFICER', 'SUPPLIER']) {
      assert.equal(status(path, [role], keys), 403);
    }
  }
  assert.equal(status('/admin/product-proposals', ['ASSOCIATION_ADMIN'], ['product_proposals.review']), 200);
  assert.equal(routes.stack.some(layer => /supplier.*(?:approve|reject)/.test(layer.route?.path)), false);
});
