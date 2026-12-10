import test from 'node:test';
import assert from 'node:assert/strict';
import { listProducts, listAvailability, listOwnedCatalogue, joinCatalogue, completePayload, saveAvailability } from '../src/services/catalogueService.js';

const baseUrl = 'http://localhost:5000/api/v1';
const options = { baseUrl, token: 'synthetic-test-token' };
const product = { id: 42, product_code: 'PRD-42', product_name: 'Rice', category: { category_name: 'Grocery' }, unit: { abbreviation: 'kg' }, status: 'ACTIVE' };
const version = "a".repeat(64);
const nextVersion = "b".repeat(64);
const record = { version, id: 7, product_id: 42, supplier_organization_id: 9, supplier_product_code: 'X-42', supplier_product_name: null, is_available: false, minimum_order_quantity: '12.500', indicative_unit_price: '220.00', currency_code: 'LKR', status: 'ACTIVE', updated_at: '2026-11-25T00:00:00Z' };
const row = () => joinCatalogue([product], [record])[0];
const response = (data, status = 200) => new Response(JSON.stringify({ success: status < 400, data }), { status });
function mock(t, fn) { t.mock.method(globalThis, 'fetch', fn); }

test('My Catalogue reads only authenticated supplier offers and keeps inactive product and offer details', async t => {
  const inactiveProduct={...product,status:'INACTIVE',category:{id:2,category_name:'Grocery'}};
  mock(t,async (url,request)=>{
    assert.equal(url,baseUrl+'/supplier/catalogue/availability');
    assert.equal(request.method,'GET');
    assert.equal(request.headers.Authorization,'Bearer '+options.token);
    return response([{...record,status:'INACTIVE',product:inactiveProduct}]);
  });
  const [owned]=await listOwnedCatalogue(options);
  assert.equal(owned.databaseId,42);
  assert.equal(owned.id,'PRD-42');
  assert.equal(owned.categoryId,2);
  assert.equal(owned.status,'INACTIVE');
  assert.equal(owned.availability.status,'INACTIVE');
  assert.equal(owned.availability.is_available,false);
  assert.equal(owned.availability.supplier_product_code,'X-42');
});

test('My Catalogue rejects mismatched and duplicate offers and distinguishes access denial from empty results', async t => {
  const own={...record,product};
  const replies=[response([{...own,product_id:43}]),response([own,own]),response(null,403),response([])];
  mock(t,async()=>replies.shift());
  await assert.rejects(listOwnedCatalogue(options),/Invalid supplier catalogue response/);
  await assert.rejects(listOwnedCatalogue(options),/Invalid supplier catalogue response/);
  await assert.rejects(listOwnedCatalogue(options),{status:403});
  assert.deepEqual(await listOwnedCatalogue(options),[]);
});

test('catalogue GET routes use Bearer token and parse data envelope', async t => {
  const paths = [];
  mock(t, async (url, init) => { paths.push(url); assert.equal(init.method, 'GET'); assert.equal(init.headers.Authorization, 'Bearer synthetic-test-token'); return response(url.endsWith('/products') ? [product] : [record]); });
  assert.deepEqual(await listProducts(options), [product]);
  assert.deepEqual(await listAvailability(options), [record]);
  assert.deepEqual(paths, [`${baseUrl}/supplier/catalogue/products`, `${baseUrl}/supplier/catalogue/availability`]);
});
test('join uses real database ID, product code, nested category/unit; no invented stock or price', () => {
  const unconfigured = { ...product, id: 43, product_code: 'PRD-43' };
  const [first, second] = joinCatalogue([product, unconfigured], [{ ...record, product_id: '42' }]);
  assert.equal(first.databaseId, 42); assert.equal(first.id, 'PRD-42'); assert.equal(first.unit, 'kg'); assert.equal(first.category, 'Grocery'); assert.equal(first.price, '220.00');
  assert.equal(second.price, null); assert.equal(second.availability, null); assert.equal(Object.hasOwn(first, 'quantity'), false);
});
test('price-only payload leaves availability, MOQ, metadata and currency to the server', () => {
  assert.deepEqual(completePayload(record, { indicative_unit_price: '250.5' }), { version, indicative_unit_price: '250.50' });
});
test('availability-only payload leaves existing price intact and distinguishes clearing from zero', () => {
  assert.deepEqual(completePayload(record, { is_available: true, minimum_order_quantity: '1' }),
    { version, is_available: true, minimum_order_quantity: '1.000' });
  assert.equal(completePayload(record, { minimum_order_quantity: null }).minimum_order_quantity, null);
  assert.throws(() => completePayload(record, { minimum_order_quantity: '0' }));
});
test('first-time setup requires price and availability; inactive and unsupported fields are rejected', () => {
  assert.deepEqual(completePayload(null, { is_available: false, indicative_unit_price: '1' }),
    { version: null, is_available: false, indicative_unit_price: '1.00' });
  assert.throws(() => completePayload(null, { is_available: true }));
  assert.throws(() => completePayload({ ...record, status: 'INACTIVE' }, { is_available: true }));
  assert.throws(() => completePayload({ ...record, version: undefined }, { is_available: true }));
  assert.throws(() => completePayload(record, { quantity: 500 }));
  assert.throws(() => completePayload(record, { currency_code: 'USD' }));
  assert.throws(() => completePayload(record, { minimum_order_quantity: '-1' }));
  assert.throws(() => completePayload(record, { indicative_unit_price: '1.234' }));
  assert.throws(() => completePayload(record, { indicative_unit_price: '0' }));
});
test('save PUTs a versioned partial payload only and confirms returned values', async t => {
  const calls = [];
  mock(t, async (url, init) => {
    calls.push([url, init]);
    assert.deepEqual(JSON.parse(init.body), { version, indicative_unit_price: '250.00' });
    return response({ ...record, version: nextVersion, indicative_unit_price: 250 }, 201);
  });
  const saved = await saveAvailability(row(), { indicative_unit_price: '250.00' }, options);
  assert.equal(saved.indicative_unit_price, 250);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], baseUrl + '/supplier/catalogue/products/42/availability');
  assert.equal(calls[0][1].method, 'PUT');
  assert.equal(calls[0][1].headers.Authorization, 'Bearer synthetic-test-token');
});
test('server stale record conflict propagates without retry', async t => {
  let count = 0;
  mock(t, async () => { count++; return response(null, 409); });
  await assert.rejects(saveAvailability(row(), { indicative_unit_price: '250.00' }, options), { status: 409 });
  assert.equal(count, 1);
});

test('401 and 403 propagate without write retries', async t => {
  let status = 401; let count = 0; mock(t, async () => { count++; return response(null, status); });
  await assert.rejects(listProducts(options), { status: 401 }); status = 403;
  await assert.rejects(saveAvailability(row(), { indicative_unit_price: '250.00' }, options), { status: 403 }); assert.equal(count, 2);
});
test('network error does not report success or retry', async t => {
  let count = 0; mock(t, async () => { count++; throw Error('offline'); });
  await assert.rejects(saveAvailability(row(), { indicative_unit_price: '250.00' }, options)); assert.equal(count, 1);
});
test('incorrect update response does not report success', async t => {
  mock(t, async () => response({ ...record, version: nextVersion }, 201));
  await assert.rejects(saveAvailability(row(), { indicative_unit_price: '250.00' }, options), /did not confirm/);
});
test('invalid response envelope shape cannot produce a catalogue', async t => {
  mock(t, async () => response({ products: [] })); await assert.rejects(listProducts(options), /Invalid catalogue response/);
});

test('server-side filters and read-only history pagination build the expected requests', async t => {
  const { listAvailabilityHistory, listCategories } = await import('../src/services/catalogueService.js');
  const calls = [];
  mock(t, async (url, init) => {
    calls.push([url, init.method]);
    return response(url.includes('/history') ? { items: [], next_cursor: null } : []);
  });
  await listProducts(options, { search: 'Rice & beans', category_id: '3', status: 'ACTIVE', availability_state: 'inactive' });
  await listCategories(options);
  assert.deepEqual(await listAvailabilityHistory(42, options, '10'), { items: [], next_cursor: null });
  assert.deepEqual(calls, [
    [baseUrl + '/supplier/catalogue/products?search=Rice+%26+beans&category_id=3&status=ACTIVE&availability_state=inactive', 'GET'],
    [baseUrl + '/supplier/catalogue/categories', 'GET'],
    [baseUrl + '/supplier/catalogue/products/42/availability/history?before=10', 'GET']
  ]);
});

test('maps central distinguishing fields and localizes new supported states in all languages', async () => {
  const { catalogueLabels } = await import('../src/services/catalogueLabels.js');
  const enriched = { ...product, brand: { brand_name: 'Brand' }, size_or_variant: 'Large', packaging_description: 'Sack' };
  const [mapped] = joinCatalogue([enriched], []);
  assert.deepEqual([mapped.brand, mapped.variant, mapped.packaging], ['Brand', 'Large', 'Sack']);
  for (const key of ['inactive', 'adminHelp', 'configure', 'positiveMoq', 'positivePrice', 'noHistory', 'historyError']) {
    assert.ok(catalogueLabels.en[key] && catalogueLabels.ta[key] && catalogueLabels.si[key]);
    assert.equal(new Set(['en', 'ta', 'si'].map(lang => catalogueLabels[lang][key])).size, 3);
  }
});
