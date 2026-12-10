import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register } from 'node:module'
import { test } from 'node:test'
import { canAccessLive } from '../src/utils/liveAccess.js'
import { saveToken } from '../src/utils/authSession.js'

// Inject Vite DEV environment into api.js in-memory during offline unit tests without touching production files
const loaderCode = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function load(url, context, nextLoad) {
  if (url.endsWith('/src/services/api/api.js')) {
    const src = readFileSync(fileURLToPath(url), 'utf8')
      .replace('import.meta.env?.VITE_API_BASE_URL', '"http://localhost:5000/api/v1"');
    return { format: 'module', shortCircuit: true, source: src };
  }
  return nextLoad(url, context);
}
`
register(`data:text/javascript,${encodeURIComponent(loaderCode)}`)

const {
  getCycles,
  getCycle,
  createCycle,
  updateCycleStatus,
  getCycleRequests,
  getRequestHistory,
  getRequestDetails,
  getRequestChangeRequests,
  reviewRequest,
  decideChangeRequest,
  getConsolidation,
  runConsolidation,
} = await import('../src/services/api/purchasingApi.js')

function setupSessionStorage(tokenValue) {
  const store = new Map()
  globalThis.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
  if (tokenValue) {
    saveToken(tokenValue)
  }
}

function futureJwt() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 300 })).toString('base64url')
  return `h.${payload}.s`
}

test('purchasingApi calls verified purchasing cycle, request review, and consolidation contracts', async t => {
  const origFetch = globalThis.fetch
  const origStorage = globalThis.sessionStorage
  t.after(() => {
    globalThis.fetch = origFetch
    globalThis.sessionStorage = origStorage
  })

  const token = futureJwt()
  setupSessionStorage(token)

  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined })
    const data = url.endsWith('/cycles/9')
      ? { id: 9, status: 'OPEN' }
      : url.endsWith('/consolidate')
        ? { id: 50, status: 'COMPLETED' }
        : url.includes('/review')
          ? { id: 12, status: 'REVIEWED' }
          : [{ id: 9, cycle_code: 'CYC-09' }]
    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }

  const cycles = await getCycles()
  assert.equal(cycles.length, 1)
  await getCycle(9)
  await createCycle({
    areaId: 2,
    code: 'CYC-10',
    name: 'December Cycle',
    description: '  Monthly bulk buy ',
    openAt: '2026-12-01T00:00:00.000Z',
    closeAt: '2026-12-10T00:00:00.000Z',
  })
  await updateCycleStatus(9, 'OPEN')
  await getCycleRequests(9)
  await getRequestHistory(12)
  await reviewRequest(12, [{ purchase_request_item_id: 101, action: 'APPROVE', approved_quantity: '5.000' }])
  await getConsolidation(9)
  await runConsolidation(9, '  First consolidation ')

  assert.deepEqual(
    calls.map(c => [c.method || 'GET', c.url.replace('http://localhost:5000/api/v1', '')]),
    [
      ['GET', '/purchasing/cycles'],
      ['GET', '/purchasing/cycles/9'],
      ['POST', '/purchasing/cycles'],
      ['PATCH', '/purchasing/cycles/9/status'],
      ['GET', '/purchasing/cycles/9/requests'],
      ['GET', '/purchasing/requests/12/history'],
      ['POST', '/purchasing/requests/12/review'],
      ['GET', '/purchasing/cycles/9/consolidation'],
      ['POST', '/purchasing/cycles/9/consolidate'],
    ]
  )
  assert.equal(calls[0].headers.get('Authorization'), `Bearer ${token}`)
  assert.deepEqual(calls[2].body, {
    area_id: 2,
    cycle_code: 'CYC-10',
    cycle_name: 'December Cycle',
    description: 'Monthly bulk buy',
    request_open_at: '2026-12-01T00:00:00.000Z',
    request_close_at: '2026-12-10T00:00:00.000Z',
  })
  assert.deepEqual(calls[3].body, { status: 'OPEN' })
  assert.deepEqual(calls[8].body, { remarks: 'First consolidation' })
})

test('purchasingApi enforces client validation, session expiry, and backend error propagation', async t => {
  const origFetch = globalThis.fetch
  const origStorage = globalThis.sessionStorage
  t.after(() => {
    globalThis.fetch = origFetch
    globalThis.sessionStorage = origStorage
  })

  // Missing session token throws 401 without calling fetch
  setupSessionStorage(null)
  let fetchCount = 0
  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response('{}', { status: 200 })
  }
  await assert.rejects(() => getCycles(), err => err.status === 401)
  assert.equal(fetchCount, 0)

  // With valid token, input validation rejects invalid parameters before HTTP
  setupSessionStorage(futureJwt())
  assert.throws(() => getCycle('invalid'), /Select a valid record/)
  assert.throws(() => updateCycleStatus(9, 'ARCHIVED'), /Invalid cycle operation/)
  assert.throws(() => reviewRequest(12, []), /Every request item must be reviewed/)
  assert.throws(
    () =>
      createCycle({
        areaId: 2,
        code: 'C1',
        name: 'Bad Dates',
        openAt: '2026-12-10T00:00:00.000Z',
        closeAt: '2026-12-01T00:00:00.000Z',
      }),
    /Closing time must be later/
  )
  assert.equal(fetchCount, 0)

  // Invalid non-array response for list endpoints rejected
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ success: true, data: { items: [] } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  await assert.rejects(() => getCycles(), /Invalid purchasing records/)

  // 403 / 409 backend error propagation
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ success: false, message: 'Cycle already consolidated.' }), {
      status: 409,
      headers: { 'content-type': 'application/json' },
    })
  await assert.rejects(() => runConsolidation(9), err => err.status === 409 && /Cycle already consolidated/.test(err.message))
})

test('PurchasingLiveWorkspace handles 401 logout and enforces Purchasing role permissions', () => {
  const workspace = readFileSync(new URL('../src/pages/purchasing/PurchasingLiveWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /error\.status === 401/)
  assert.match(workspace, /consolidation\.manage/)
  assert.match(workspace, /purchase_requests\.review/)

  const poUser = {
    accessScope: { associationId: 1 },
    roleCodes: ['PURCHASING_OFFICER'],
    permissionCodes: ['purchase_requests.view', 'consolidation.view'],
  }
  assert.equal(canAccessLive(poUser, '/cycles'), true)
  assert.equal(canAccessLive(poUser, '/requests'), true)
  assert.equal(canAccessLive(poUser, '/consolidation'), true)
  assert.equal(canAccessLive({ ...poUser, roleCodes: ['FINANCE_OFFICER'] }, '/consolidation'), false)
})

test('Admin Web Phase 2 enhancements wire change-request decisions, shop allocations, and acknowledgement tracking', async t => {
  const origFetch = globalThis.fetch
  const origStorage = globalThis.sessionStorage
  t.after(() => {
    globalThis.fetch = origFetch
    globalThis.sessionStorage = origStorage
  })

  setupSessionStorage(futureJwt())
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined })
    const data = url.endsWith('/change-requests') ? [{ id: 88, status: 'SUBMITTED' }] : { id: 88, status: 'APPROVED' }
    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }

  await getRequestDetails(15)
  await getRequestChangeRequests(15)
  assert.throws(() => decideChangeRequest(88, 'INVALID'), /APPROVE or REJECT/)
  await decideChangeRequest(88, 'APPROVE', ' Approved for quantity bump ')

  assert.deepEqual(
    calls.map(c => [c.method, c.url.replace('http://localhost:5000/api/v1', '')]),
    [
      ['GET', '/purchasing/requests/15'],
      ['GET', '/purchasing/requests/15/change-requests'],
      ['POST', '/purchasing/change-requests/88/decision'],
    ]
  )
  assert.deepEqual(calls[2].body, { decision: 'APPROVE', review_remarks: 'Approved for quantity bump' })

  const purchasingSrc = readFileSync(new URL('../src/pages/purchasing/PurchasingLiveWorkspace.jsx', import.meta.url), 'utf8')
  const procurementSrc = readFileSync(new URL('../src/pages/purchasing/ProcurementLiveWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(purchasingSrc, /purchase_requests\.decide/)
  assert.match(purchasingSrc, /Shop Demand Allocations/)
  assert.match(procurementSrc, /Quotation Selection Decision History|Quotation Decision History/)
  assert.match(procurementSrc, /Supplier Acknowledgement History/)
  assert.match(procurementSrc, /eligibleAllocationOptions/)
})
