import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('Mobile AuthService.logout calls POST /auth/logout, clears SecureStore in finally, and has no AsyncStorage fallback', async () => {
  const src = await readFile(new URL('../src/services/authService.ts', import.meta.url), 'utf8');
  assert.match(src, /apiRequest\('\/auth\/logout',\s*\{\s*method:\s*'POST',\s*requiresAuth:\s*true/);
  assert.match(src, /finally\s*\{\s*await TokenStorage\.clearToken\(\);/);
  assert.match(src, /Signed out locally; server session revocation could not be confirmed\./);
  assert.doesNotMatch(src, /AsyncStorage/);
});
