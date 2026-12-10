import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supplierLogin } from '../src/services/authService.js';
import { apiRequest } from '../src/services/apiClient.js';
import { SESSION_KEY, clearSupplierToken, restoreSupplierSession, storeSupplierToken } from '../src/services/supplierSession.js';

const options = { baseUrl: 'http://localhost:5000/api/v1' };
const user = { id: 4, email: 'fixture@example.invalid', supplier_organization_id: 50,
  organization_name: 'Server name', organization_status: 'APPROVED' };
const token = suffix => 'header.' + Buffer.from(JSON.stringify({ accountType: 'SUPPLIER', sub: '4',
  supplierOrganizationId: '50', exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url') + '.' + suffix;
const response = (status, data) => Response.json({ success: status === 200, data }, { status });
function storageFixture() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key) };
}

test('login token and refresh use the server identity and bearer contract', async t => {
  const storage = storageFixture();
  const value = token('current');
  const fetch = t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(request.credentials, 'omit');
    if (url.endsWith('/login')) {
      assert.equal(request.method, 'POST');
      assert.deepEqual(JSON.parse(request.body), { email: user.email, password: 'fixture' });
      return response(200, { user, token: value });
    }
    assert.equal(url, options.baseUrl + '/supplier/auth/me');
    assert.equal(request.headers.Authorization, 'Bearer ' + value);
    return response(200, { user: { ...user, organization_name: 'Updated server name' } });
  });
  const login = await supplierLogin(user.email, 'fixture', options);
  storeSupplierToken(storage, login.token);
  assert.equal(storage.getItem(SESSION_KEY), value);
  const restored = await restoreSupplierSession(storage, options);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(restored.state, 'ready');
  assert.equal(restored.session.supplier.name, 'Updated server name');
  assert.equal(restored.session.supplier.id, 50);
  clearSupplierToken(storage);
  assert.equal(storage.getItem(SESSION_KEY), null);
  assert.deepEqual(await restoreSupplierSession(storage, options), { state: 'signedOut' });
});

test('missing and malformed tokens close the workspace without fetching', async t => {
  const storage = storageFixture();
  const fetch = t.mock.method(globalThis, 'fetch', async () => {});
  assert.deepEqual(await restoreSupplierSession(storage, options), { state: 'signedOut' });
  storeSupplierToken(storage, 'malformed');
  assert.deepEqual(await restoreSupplierSession(storage, options), { state: 'signedOut', status: 401 });
  assert.equal(storage.getItem(SESSION_KEY), null);
  assert.equal(fetch.mock.callCount(), 0);
});

for (const status of [401, 403]) {
  test('session verification ' + status + ' clears the token and retains the error status', async t => {
    const storage = storageFixture();
    storeSupplierToken(storage, token('current'));
    t.mock.method(globalThis, 'fetch', async () => response(status));
    assert.deepEqual(await restoreSupplierSession(storage, options), { state: 'signedOut', status });
    assert.equal(storage.getItem(SESSION_KEY), null);
  });
}

test('business 403 preserves the token and network/5xx can retry verification', async t => {
  const storage = storageFixture();
  const value = token('current');
  storeSupplierToken(storage, value);
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/purchase-orders')) return response(403);
    attempts += 1;
    if (attempts === 1) throw new Error('offline');
    if (attempts === 2) return response(503);
    return response(200, { user });
  });
  await assert.rejects(apiRequest('/supplier/purchase-orders', { ...options, token: value }), { status: 403 });
  for (const attempt of [1, 2]) {
    assert.deepEqual(await restoreSupplierSession(storage, options), { state: 'retry' });
    assert.equal(attempts, attempt);
    assert.equal(storage.getItem(SESSION_KEY), value);
  }
  assert.equal((await restoreSupplierSession(storage, options)).state, 'ready');
});

test('stale 401 cannot clear the newer login', async t => {
  const storage = storageFixture();
  const oldToken = token('old');
  const newToken = token('new');
  storeSupplierToken(storage, oldToken);
  let finish;
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { finish = resolve; }));
  const pending = restoreSupplierSession(storage, options);
  storeSupplierToken(storage, newToken);
  finish(response(401));
  assert.deepEqual(await pending, { state: 'obsolete' });
  assert.equal(clearSupplierToken(storage, oldToken), false);
  assert.equal(storage.getItem(SESSION_KEY), newToken);
});
test('expired and unauthorized sessions discard Supplier route context', async () => {
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../src/App.jsx',import.meta.url),'utf8');
  const expiry=source.split('function checkExpiry()')[1].split('const handleUnauthorized')[0];
  const unauthorized=source.split('const handleUnauthorized')[1].split('async function handleLogin')[0];
  for(const block of [expiry,unauthorized]){
    assert.match(block,/setActivePage\('Dashboard'\);\s*setTarget\(null\);\s*setDispatchMode\(false\);/);
  }
});
test('delayed successful restoration cannot replace a newer sign-in', async t => {
  const storage = storageFixture();
  const oldToken = token('old');
  const newToken = token('new');
  storeSupplierToken(storage, oldToken);
  let finishRestore;
  const delayed = new Promise(resolve => { finishRestore = resolve; });
  const fetch = t.mock.method(globalThis, 'fetch', async (url, request) => {
    if (url.endsWith('/login')) {
      return response(200, { user: { ...user, organization_name: 'New session' }, token: newToken });
    }
    assert.ok(url.endsWith('/supplier/auth/me'));
    assert.equal(request.headers.Authorization, 'Bearer ' + oldToken);
    return delayed;
  });
  const pending = restoreSupplierSession(storage, options);
  const latest = await supplierLogin(user.email, 'fixture', options);
  storeSupplierToken(storage, latest.token);
  finishRestore(response(200, { user }));
  assert.deepEqual(await pending, { state: 'obsolete' });
  assert.equal(storage.getItem(SESSION_KEY), latest.token);
  assert.equal(latest.supplier.name, 'New session');
  assert.equal(fetch.mock.callCount(), 2);
});
