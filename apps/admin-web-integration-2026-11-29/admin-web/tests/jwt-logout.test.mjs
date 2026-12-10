import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getToken, logoutSession, saveToken } from '../src/utils/authSession.js'

function mockSessionStorage() {
  const store = new Map()
  globalThis.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
}

function futureJwt() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 300 })).toString('base64url')
  return `h.${payload}.s`
}

test('logoutSession revokes active token on server and clears sessionStorage', async () => {
  mockSessionStorage()
  const tok = futureJwt()
  saveToken(tok)
  let calledWith = null
  const result = await logoutSession(async t => { calledWith = t })
  assert.equal(calledWith, tok)
  assert.equal(result.serverRevoked, true)
  assert.equal(getToken(), null)
})

test('logoutSession clears sessionStorage and reports failure honestly when backend fails', async () => {
  mockSessionStorage()
  saveToken(futureJwt())
  const result = await logoutSession(async () => { throw new Error('Network error') })
  assert.equal(result.serverRevoked, false)
  assert.ok(result.error instanceof Error)
  assert.equal(getToken(), null)
})
