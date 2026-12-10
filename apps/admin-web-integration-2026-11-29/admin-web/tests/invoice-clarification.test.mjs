import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformSync } from 'rolldown/utils'
import {
  clarificationCents, createInvoiceClarification, getInvoiceClarifications, processOverdueClarification,
  resolveInvoiceClarification, sendInvoiceClarification,
} from '../src/services/api/financeApi.js'

const file = new URL('../src/pages/finance/FinanceClarifications.jsx', import.meta.url)
const hooks = registerHooks({
  load(url, context, nextLoad) {
    if (url !== file.href) return nextLoad(url, context)
    const result = transformSync('FinanceClarifications.jsx', readFileSync(file, 'utf8'), { jsx: { runtime: 'automatic' } })
    assert.deepEqual(result.errors, [])
    return { format: 'module', source: result.code, shortCircuit: true }
  },
})
const { default: FinanceClarifications } = await import(file.href)
hooks.deregister()
const root = '/finance/supplier-invoices/10/clarifications'
const finance = { id: '7', associationId: '2', roleCodes: ['FINANCE_OFFICER'], permissionCodes: ['supplier_invoices.verify'] }
const invoice = {
  id: '10', invoice_total: '20.00', invoice_status: 'SUBMITTED', is_current: 1,
  ledger_balances: {
    held_amount: '1.01', authorized_amount: '2.00', active_pending_reservations: '0.25',
    active_verified_reservations: '0.50', remaining_authorized_capacity: '1.25', lines: [],
  },
}

test('Finance clarification APIs send partial multi-line disputes and scoped resolution with the actual contract', async () => {
  const calls = []
  const request = async (path, options) => { calls.push([path, options]); return [] }
  const lines = ['8', '9'].map(invoice_item_id => ({
    invoice_item_id, amount_cents: clarificationCents('1.01'), reason: 'QUANTITY', evidence_ref: 'GRN-42',
  }))
  const resolution = {
    response_id: '6', decision: 'ACCEPT', reason: 'Confirmed', evidence_ref: 'GRN-42',
    lines: [{ invoice_item_id: '8', amount_cents: clarificationCents('0.01') }],
  }
  await getInvoiceClarifications('10', {}, request)
  await createInvoiceClarification('10', lines, 'create-1', request)
  await sendInvoiceClarification('10', '3', request)
  await resolveInvoiceClarification('10', '3', resolution, 'resolve-1', request)
  await processOverdueClarification('10', '3', request)
  assert.deepEqual(calls, [
    [root, {}], [root, { method: 'POST', headers: { 'Idempotency-Key': 'create-1' }, body: { lines } }],
    [root + '/3/send', { method: 'POST', body: {} }],
    [root + '/3/resolution', { method: 'POST', headers: { 'Idempotency-Key': 'resolve-1' }, body: resolution }],
    [root + '/3/overdue', { method: 'POST', body: {} }],
  ])
  assert.equal(clarificationCents('9999999999999.99'), '999999999999999')
  assert.throws(() => clarificationCents('1.001'), /at most two/)
  assert.throws(() => clarificationCents('0.00'), /positive/)
});

test('Finance list refuses foreign invoice results and propagates API conflicts and session expiry', async () => {
  await assert.rejects(getInvoiceClarifications('10', {}, async () => [
    { id: '3', invoice_id: '99', lines: [], actions: [] }
  ]), /Invalid clarification list/)
  for (const status of [401, 403, 404, 409, 503]) {
    const error = Object.assign(new Error('API denied'), { status })
    await assert.rejects(getInvoiceClarifications('10', {}, async () => { throw error }),
      error => error.status === status)
  }
});

test('Finance clarification panel requires Finance role, review permission and enrolled ledger evidence', () => {
  const render = (user, record = invoice) => renderToStaticMarkup(createElement(FinanceClarifications, {
    user, invoice: record, onLogout() {},
  }))
  const html = render(finance)
  assert.match(html, /Invoice clarifications/)
  assert.match(html, /LKR 18\.99/)
  assert.match(html, /Remaining authorized capacity/)
  assert.match(html, /Corrected invoice creation is unavailable/)
  assert.doesNotMatch(html, /Verify Invoice|Release Hold/)
  assert.equal(render({ ...finance, roleCodes: ['ASSOCIATION_ADMIN'] }), '')
  assert.equal(render({ ...finance, permissionCodes: [] }), '')
  assert.equal(render(finance, { ...invoice, ledger_balances: undefined }), '')
  const workspace = readFileSync(new URL('../src/pages/finance/FinanceLiveWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /!selectedInvoice\.ledger_balances/)
});

