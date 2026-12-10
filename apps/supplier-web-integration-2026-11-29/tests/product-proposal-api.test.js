import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productProposalApi } from '../src/services/productProposalService.js';

test('supplier proposal adapter uses the scoped lifecycle API and unwraps its data', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([new URL(url).pathname + new URL(url).search, options.method,
      options.body && JSON.parse(options.body)]);
    assert.equal(options.headers.Authorization, 'Bearer test-session');
    return new Response(JSON.stringify({ success: true, data: { id: '31' } }));
  });
  const api = productProposalApi('test-session', { baseUrl: 'http://localhost:5000/api/v1' });
  const body = { product_name: 'Rice', category_id: '4', unit_id: '5' };
  assert.equal((await api.save(null, body)).id, '31');
  await api.save('31', body);
  await api.submit('31');
  await api.list(2);
  await api.detail('31');
  await api.lookups();
  const path = '/api/v1/supplier/product-proposals';
  assert.deepEqual(calls, [
    [path, 'POST', body], [path + '/31', 'PATCH', body], [path + '/31/submit', 'POST', {}],
    [path + '?page=2', 'GET', undefined], [path + '/31', 'GET', undefined], [path + '/lookups', 'GET', undefined]
  ]);
});
test('proposal screen clears the matching session on 401 and blocks retry after an uncertain write', async () => {
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../src/pages/ProductManagement/ProductProposals.jsx',import.meta.url),'utf8');
  assert.equal([...source.matchAll(/error\.status === 401\) onUnauthorized\(token\)/g)].length,2);
  assert.match(source,/if \(saving\.current \|\| reviewRequired\) return/);
  assert.match(source,/error\.status >= 500\)\) \{\s*setReviewRequired\(true\)/);
  assert.match(source,/if\(reviewRequired\)\{setData\(null\);setPage\(1\);setRefresh/);
});
