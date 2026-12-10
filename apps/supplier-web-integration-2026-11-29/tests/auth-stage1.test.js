import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { supplierLogin, tokenExpiry } from '../src/services/authService.js';
const user = { id: 12, supplier_organization_id: 5, organization_name: 'Example', organization_status: 'ACTIVE' };
const makeToken = (overrides = {}) => `e30.${Buffer.from(JSON.stringify({ sub: '12', supplierOrganizationId: 5, accountType: 'SUPPLIER', exp: Math.floor(Date.now()/1000)+60, ...overrides })).toString('base64url')}.fixture`;
const baseUrl = 'http://localhost:5000/api/v1';
test('login maps ACTIVE organization and sends correct request', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, req) => {
      assert.equal(url, baseUrl + '/supplier/auth/login');
      assert.equal(req.method, 'POST');
      assert.deepEqual(JSON.parse(req.body), { email: 'example@test.invalid', password: 'fixture-only' });
      return new Response(JSON.stringify({ success: true, data: { token: makeToken(), user } }), { status: 200 });
    };
    const session = await supplierLogin(' example@test.invalid ', 'fixture-only', { baseUrl });
    assert.equal(session.supplier.id, 5); assert.equal(session.supplier.userId, 12); assert.equal(session.supplier.name, 'Example');
  } finally { globalThis.fetch = original; }
});
test('401 is a generic failure; no session returned', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false }), { status: 401 });
    await assert.rejects(supplierLogin('example@test.invalid','fixture-only',{baseUrl}), { status: 401 });
  } finally { globalThis.fetch = original; }
});
test('reject expired, wrong account type and wrong organization JWT', () => {
  for (const overrides of [{exp: 1}, {accountType:'ASSOCIATION'}, {supplierOrganizationId: 99}]) {
    assert.throws(() => tokenExpiry(makeToken(overrides), user), { status: 401 });
  }
});
test('network failure does not produce a session', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('offline'); };
    await assert.rejects(supplierLogin('example@test.invalid','fixture-only',{baseUrl}), {status:0});
  } finally { globalThis.fetch = original; }
});

test('login recovery keeps the existing managed-support message visible', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const callback = app.match(/onForgotPassword=\{\(\) => \{([^}]*\}[^\n]*\n[\s\S]*?)\}\}/)?.[1];
  assert.ok(callback?.includes('Contact your administrator for account recovery.'));
  assert.equal(callback.match(/setMessage\(/g)?.length, 1);
});
