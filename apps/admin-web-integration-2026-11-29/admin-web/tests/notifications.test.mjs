import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getNotifications, markNotificationRead } from '../src/services/api/notificationsApi.js'

test('dashboard notifications use the paginated list and read-state API', async t => {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url')
  const token = `test.${payload}.test`
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: { getItem: () => token },
  })
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'sessionStorage', storage)
    else delete globalThis.sessionStorage
  })
  const signal = new AbortController().signal
  const data = { items: [{ id: '42', read: false }], pagination: { total: 21 } }
  assert.equal(await getNotifications(20, { signal }, async (path, options) => {
    assert.equal(path, '/notifications?limit=20&offset=20')
    assert.equal(options.signal, signal)
    assert.equal(options.token, token)
    return { success: true, data }
  }), data)
  const marked = await markNotificationRead('42', async (path, options) => {
    assert.equal(path, '/notifications/42/read')
    assert.equal(options.method, 'PATCH')
    return { success: true, data: { id: '42', read: true } }
  })
  assert.equal(marked.read, true)
  await assert.rejects(markNotificationRead('42', async () => ({
    success: true, data: { id: '42', read: false },
  })), /did not confirm/)
})
