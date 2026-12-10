import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SESSION_KEY, logoutSupplierSession, storeSupplierToken } from '../src/services/supplierSession.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

test('logoutSupplierSession calls POST /supplier/auth/logout and clears token', async t => {
  const storage = memoryStorage();
  storeSupplierToken(storage, 'sup-jwt-1');
  let calledUrl = null;
  let calledMethod = null;
  let calledAuth = null;

  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calledUrl = url;
    calledMethod = init.method;
    calledAuth = init.headers.Authorization;
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });

  const result = await logoutSupplierSession(storage, { baseUrl: 'http://localhost:5000/api/v1' });
  assert.equal(calledUrl, 'http://localhost:5000/api/v1/supplier/auth/logout');
  assert.equal(calledMethod, 'POST');
  assert.equal(calledAuth, 'Bearer sup-jwt-1');
  assert.equal(result.serverRevoked, true);
  assert.equal(storage.getItem(SESSION_KEY), null);
});

test('logoutSupplierSession clears token and reports failure when server logout fails', async t => {
  const storage = memoryStorage();
  storeSupplierToken(storage, 'sup-jwt-2');

  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Offline');
  });

  const result = await logoutSupplierSession(storage, { baseUrl: 'http://localhost:5000/api/v1' });
  assert.equal(result.serverRevoked, false);
  assert.ok(result.error);
  assert.equal(storage.getItem(SESSION_KEY), null);
});
