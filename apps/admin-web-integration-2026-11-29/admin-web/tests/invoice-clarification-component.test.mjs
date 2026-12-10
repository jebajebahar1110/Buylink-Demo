import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { createElement, act } from 'react'
import { createRoot } from 'react-dom/client'
import { transformSync } from 'rolldown/utils'

const requireSupplier = createRequire(new URL('../../../supplier-web-integration-2026-11-29/package.json', import.meta.url))
const { JSDOM } = requireSupplier('jsdom')
const file = new URL('../src/pages/finance/FinanceClarifications.jsx', import.meta.url)
const api = new URL('../src/services/api/api.js', import.meta.url)
const base = 'https://finance.test.invalid/api/v1'
const hooks = registerHooks({
  load(url, context, nextLoad) {
    if (url === file.href) {
      const compiled = transformSync('FinanceClarifications.jsx', readFileSync(file, 'utf8'), { jsx: { runtime: 'automatic' } })
      return { format: 'module', source: compiled.code, shortCircuit: true }
    }
    if (url === api.href) return {
      format: 'module', shortCircuit: true,
      source: 'import.meta.env = ' + JSON.stringify({ VITE_API_BASE_URL: base }) + ';\n' + readFileSync(api, 'utf8'),
    }
    return nextLoad(url, context)
  },
})
const { default: Panel } = await import(file.href)
hooks.deregister()

test('Finance recovers a lost partial resolution and distinguishes queued escalation from delivery', async t => {
  const dom = new JSDOM('<main></main>', { url: 'https://finance.test.invalid/' })
  const { window } = dom
  const container = window.document.querySelector('main')
  const token = 'mock.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.sig'
  window.sessionStorage.setItem('buylink_admin_token', token)
  const invoice = {
    id: '10', purchase_order_id: '2', invoice_total: '20.00', invoice_status: 'SUBMITTED', is_current: 1,
    SupplierInvoiceItems: [{ id: '8', purchase_order_item_id: '18', line_total: '20.00' }],
    ledger_balances: {
      held_amount: '1.01', authorized_amount: '2.00', active_pending_reservations: '0.25',
      active_verified_reservations: '0.50', remaining_authorized_capacity: '1.25',
      lines: [{ supplier_invoice_item_id: '8', held_amount: '1.01', authorized_amount: '2.00' }],
    },
  }
  const row = {
    id: '3', invoice_id: '10', status: 'OVERDUE',
    delivery: { state: 'SENT', sent_at: '2026-12-03T04:00:00.000Z', due_at: '2026-12-04T04:00:00.000Z' },
    outbox: [{ type: 'ESCALATION', acknowledged_at: null }],
    lines: [{ invoice_item_id: '8', amount_cents: '101', unresolved_cents: '101', reason: 'QUANTITY', evidence_ref: 'GRN-7' }],
    actions: [{ id: '6', type: 'RESPONSE', explanation: 'Receipt attached by reference', evidence_ref: 'GRN-8' }],
  }
  const endpoint = base + '/finance/supplier-invoices/10/clarifications'
  let posts = 0
  const response = data => Response.json({ success: true, data })
  const globals = {
    window, document: window.document, navigator: window.navigator, sessionStorage: window.sessionStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url, options) => {
      assert.equal(options.headers.get('Authorization'), 'Bearer ' + token)
      if (url === endpoint) return response([row])
      if (url === base + '/finance/purchase-orders/2/invoices') return response([invoice])
      assert.equal(url, endpoint + '/3/resolution')
      assert.equal(options.method, 'POST')
      assert.ok(options.headers.get('Idempotency-Key'))
      const body = JSON.parse(options.body)
      const first = posts === 0
      assert.deepEqual(body.lines, [{ invoice_item_id: '8', amount_cents: first ? '1' : '100' }])
      posts++
      const action = { id: first ? '7' : '8', type: 'RESOLUTION', ...body }
      row.actions.push(action)
      row.lines[0].unresolved_cents = first ? '100' : '0'
      row.status = first ? 'FINANCE_RESOLUTION_PENDING' : 'INACTIVE'
      invoice.ledger_balances.held_amount = first ? '1.00' : '0.00'
      if (first) throw new Error('response lost')
      row.closed_at = '2026-12-04T05:00:00.000Z'
      return response(action)
    },
  }
  const original = new Map(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
  }
  const root = createRoot(container)
  t.after(async () => {
    await act(async () => root.unmount())
    window.close()
    for (const [name, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete globalThis[name]
    }
  })
  const user = { id: '7', associationId: '2', roleCodes: ['FINANCE_OFFICER'], permissionCodes: ['supplier_invoices.verify'] }
  await act(async () => root.render(createElement(Panel, { user, invoice, onLogout: () => assert.fail('Unexpected logout') })))
  const button = name => [...container.querySelectorAll('button')].find(node => node.textContent === name)
  await act(async () => button('Load clarifications').click())
  assert.match(container.textContent, /Escalation: Queued, delivery unconfirmed/)
  const form = [...container.querySelectorAll('form')].find(item => item.querySelector('select'))
  await act(async () => {
    form.elements['amount-8'].value = '0.01'
    form.elements.reason.value = 'Matched'
    form.elements.evidence.value = 'GRN-8'
    button('Record Finance decision').click()
  })
  assert.equal(posts, 1)
  assert.equal(form.querySelector('fieldset').disabled, true)
  await act(async () => button('Check server status').click())
  assert.match(container.textContent, /Resolved amounts return to unreviewed status/)
  assert.match(container.textContent, /Still held LKR 1\.00/)
  assert.match(container.textContent, /AuthorizedLKR 2\.00/)
  assert.equal(posts, 1)
  await act(async () => {
    form.elements['amount-8'].value = '1.00'
    form.elements.reason.value = 'Remaining quantity matched'
    form.elements.evidence.value = 'GRN-8'
    button('Record Finance decision').click()
  })
  assert.match(container.textContent, /Resolved/)
  assert.match(container.textContent, /Still held LKR 0\.00/)
  assert.match(container.textContent, /AuthorizedLKR 2\.00/)
  assert.equal(button('Record Finance decision'), undefined)
  assert.equal(posts, 2)
})

