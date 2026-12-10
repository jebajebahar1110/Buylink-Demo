'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const catalogueService = require('../src/services/catalogue.service');
const catalogueRoutes = require('../src/routes/catalogue.routes');

test('catalogue product codes are system generated and unique', () => {
  const codes = new Set(Array.from({ length: 20 }, () => catalogueService._internals.generateProductCode()));
  assert.equal(codes.size, 20);
  for (const code of codes) assert.match(code, /^PRD-[0-9a-f-]{36}$/);
});

test('catalogue product listing defaults to active products and applies category and search filters', async () => {
  const originalFindAll = db.Products.findAll;
  let receivedQuery;
  db.Products.findAll = async query => { receivedQuery = query; return []; };
  try { await catalogueService.listProducts({ query: { category_id: '7', search: 'rice' } }); }
  finally { db.Products.findAll = originalFindAll; }
  assert.equal(receivedQuery.where.status, 'ACTIVE');
  assert.equal(receivedQuery.where.category_id, 7);
  assert.equal(receivedQuery.include[0].as, 'category');
  assert.equal(receivedQuery.include[2].as, 'unit');
});

test('catalogue validation rejects unsupported status and negative supplier availability values', () => {
  assert.throws(() => catalogueService._internals.status('ARCHIVED'), /ACTIVE or INACTIVE/);
  assert.throws(() => catalogueService._internals.decimal(-1, 'indicative_unit_price'), /non-negative/);
});

test('catalogue routes expose authenticated browsing and supplier-owned availability endpoints', () => {
  const paths = catalogueRoutes.stack.filter(layer => layer.route).map(layer => layer.route.path);
  assert.deepEqual(paths, ['/catalogue/categories', '/catalogue/brands', '/catalogue/units', '/catalogue/products', '/catalogue/categories', '/catalogue/brands', '/catalogue/units', '/catalogue/products', '/catalogue/products/:productId', '/supplier/catalogue/products', '/supplier/catalogue/categories', '/supplier/catalogue/products/:productId/availability/history', '/supplier/catalogue/availability', '/supplier/catalogue/products/:productId/availability']);
});

test('proposal-only duplicate guard uses existing identity fields and locks before rejecting a repeat', async t => {
  const lock = { LOCK: { UPDATE: 'fixture-update' } };
  const reference = t.mock.method(db.ProductCategories, 'findOne', async () => ({}));
  t.mock.method(db.ProductUnits, 'findOne', async () => ({}));
  t.mock.method(db.Brands, 'findOne', async () => ({}));
  const find = t.mock.method(db.Products, 'findOne', async () => ({ id: 1 }));
  const create = t.mock.method(db.Products, 'create', async () => assert.fail('A repeat must not create a product'));
  const input = { category_id: 2, unit_id: 3, brand_id: 4, product_name: '  Rice-A  ',
    size_or_variant: ' 1 kg ', packaging_description: ' bag ', description: 'ignored for identity' };
  await assert.rejects(catalogueService.createProduct(input, { transaction: lock, rejectDuplicate: true }), { statusCode: 409 });
  assert.equal(reference.mock.calls[0].arguments[0].lock, lock.LOCK.UPDATE);
  assert.deepEqual(find.mock.calls[0].arguments[0].where, {
    category_id: 2, unit_id: 3, brand_id: 4, product_name: 'Rice-A', size_or_variant: '1 kg', packaging_description: 'bag'
  });
  assert.equal(create.mock.callCount(), 0);
});
