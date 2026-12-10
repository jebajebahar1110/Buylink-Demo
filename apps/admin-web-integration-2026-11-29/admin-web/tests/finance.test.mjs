import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { transformSync } from 'rolldown/utils'

const requireSupplier = createRequire(new URL('../../../supplier-web-integration-2026-11-29/package.json', import.meta.url))
const { JSDOM } = requireSupplier('jsdom')
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://admin.test.invalid/',
})
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: dom.window.navigator })
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.Event = dom.window.Event
globalThis.sessionStorage = dom.window.sessionStorage
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createElement, act } = await import('react')
const { createRoot } = await import('react-dom/client')

const srcRoot = new URL('../src/', import.meta.url).href
const baseUrl = 'https://admin.test.invalid/api/v1'
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(srcRoot) && specifier.startsWith('.')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
      for (const ext of ['', '.jsx', '.js']) {
        const candidate = path.resolve(parentDir, specifier + ext)
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true }
        }
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(srcRoot)) return nextLoad(url, context)
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
    const file = fileURLToPath(url)
    const raw = readFileSync(file, 'utf8')
    if (file.endsWith('.jsx')) {
      const compiled = transformSync(file, raw, { jsx: { runtime: 'automatic' } })
      return { format: 'module', source: compiled.code, shortCircuit: true }
    }
    if (url.endsWith('/api.js') || url.endsWith('/authSession.js')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `import.meta.env = ${JSON.stringify({ VITE_API_BASE_URL: baseUrl })};\n${raw}`,
      }
    }
    return nextLoad(url, context)
  },
})

const {
  getShopAdvances,
  getFinanceDeliveryHandoffs,
  getFinancePayments,
  getPoInvoices,
  getPoReconciliations,
  getInvoiceComparison,
  reviewSupplierInvoice,
  recordSupplierPayment,
  verifySupplierPayment,
  publishSupplierPayment,
  calculateShopLiabilities,
  verifyShopPayment,
  verifyShopAdvancePayment,
  escalateOverdueShopAdvances,
  getExcessShopAdvances,
  createShopAdvanceExcessRequest,
  recordCommitteeExcessReview,
  decideShopAdvanceExcessRequest,
  applyShopAdvanceAdjustment,
  executeShopAdvanceRefund,
  verifyShopAdvanceRefund,
} = await import(new URL('services/api/financeApi.js', srcRoot).href)
const { canAccessLive } = await import(new URL('utils/liveAccess.js', srcRoot).href)
const { default: FinanceLiveWorkspace } = await import(new URL('pages/finance/FinanceLiveWorkspace.jsx', srcRoot).href)
hooks.deregister()

function setupDom(t, { fetchImpl } = {}) {
  const { window } = dom
  const container = window.document.getElementById('root')
  container.innerHTML = ''
  const token = 'mock.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.sig'
  window.sessionStorage.setItem('buylink_admin_token', token)

  const prevFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch')
  const prevConfirm = window.confirm
  window.confirm = () => true
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: fetchImpl ?? (async () => Response.json({ success: true, data: {} })),
  })

  const root = createRoot(container)
  t.after(async () => {
    await act(async () => root.unmount())
    container.innerHTML = ''
    window.confirm = prevConfirm
    if (prevFetch) Object.defineProperty(globalThis, 'fetch', prevFetch)
    else delete globalThis.fetch
  })

  return {
    window,
    container,
    async flush() {
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    },
    async render(el) {
      await act(async () => { root.render(el) })
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    },
    setInput(input, value) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      return act(async () => {
        setter.call(input, value)
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
        input.dispatchEvent(new window.Event('change', { bubbles: true }))
      })
    },
    setCheckbox(input, checked) {
      return act(async () => {
        if (input.checked !== checked) input.click()
      })
    },
    setSelect(select, value) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      return act(async () => {
        setter.call(select, value)
        select.dispatchEvent(new window.Event('change', { bubbles: true }))
      })
    },
    async click(el) {
      await act(async () => {
        el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      })
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    },
    async submit(form) {
      await act(async () => {
        form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
      })
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    },
  }
}

function findButton(container, label) {
  return [...container.querySelectorAll('button')].find(btn => btn.textContent.trim() === label)
}

const workspaceSource = readFileSync(
  new URL('../src/pages/finance/FinanceLiveWorkspace.jsx', import.meta.url),
  'utf8'
)

test('finance payment directories use scoped paginated read endpoints', async () => {
  const data = { items: [{ id: '42' }], pagination: { total: 51, limit: 50, offset: 50 } }
  for (const kind of ['supplier', 'shop']) {
    assert.equal(await getFinancePayments(kind, 50, async path => {
      assert.equal(path, `/finance/${kind}-payments?limit=50&offset=50`)
      return data
    }), data)
  }
  await assert.rejects(getFinancePayments('shop', 0, async () => []), /Invalid payment records/)
})

test('finance read endpoints call verified URLs and validate responses', async () => {
  const calls = []
  const mock = async path => {
    calls.push(path)
    return []
  }

  const advances = await getShopAdvances({ limit: 50, offset: 0 }, async path => {
    calls.push(path)
    return { items: [], pagination: { total: 0, limit: 50, offset: 0 } }
  })
  assert.deepEqual(advances, { items: [], pagination: { total: 0, limit: 50, offset: 0 } })

  await getFinanceDeliveryHandoffs(mock)
  await getPoInvoices(71, mock)
  await getPoReconciliations(71, mock)
  await getInvoiceComparison(71, 9, async path => {
    calls.push(path)
    return { supplier_invoice_id: 9 }
  })

  assert.deepEqual(calls, [
    '/finance/shop-advances?limit=50&offset=0',
    '/finance/delivery-handoffs',
    '/finance/purchase-orders/71/invoices',
    '/finance/purchase-orders/71/reconciliations',
    '/finance/purchase-orders/71/invoices/9/comparison',
  ])
})

test('shop advances UI in FinanceLiveWorkspace enables Phase A verification and PD-026/PD-029 Phase B controls', () => {
  const start = workspaceSource.indexOf('{isShopAdvancesPage && (')
  const end = workspaceSource.indexOf('{!isInvoicesPage && !isShopAdvancesPage && (')
  assert.ok(start !== -1 && end > start)
  const block = workspaceSource.slice(start, end)
  assert.match(block, /Phase A Shop Advances active/i)
  assert.match(block, /Phase B Excess Advance Resolution/i)
  assert.match(block, /Committee review is advisory\/read-only/i)
  assert.doesNotMatch(block, /Phase B adjustments and refunds remain disabled/i)
  assert.equal(block.includes('WorkflowForm'), false)
  assert.equal(block.includes('record_payment'), false)
  assert.equal(block.includes('adjust_advance'), false)
  assert.equal(block.includes('refund_advance'), false)
})

test('reviewSupplierInvoice sends VERIFY/REJECT payloads and validates reason codes', async () => {
  const calls = []
  const mock = async (path, options) => {
    calls.push([path, options])
    return { id: '9', invoice_status: 'VERIFIED' }
  }

  await reviewSupplierInvoice(9, { decision: 'VERIFY' }, mock)
  await reviewSupplierInvoice(9, { decision: 'REJECT', reasonCode: 'QUANTITY_MISMATCH' }, mock)

  assert.deepEqual(calls, [
    ['/finance/supplier-invoices/9/review', { method: 'POST', body: { decision: 'VERIFY' } }],
    ['/finance/supplier-invoices/9/review', { method: 'POST', body: { decision: 'REJECT', reason_code: 'QUANTITY_MISMATCH' } }],
  ])

  assert.throws(
    () => reviewSupplierInvoice(9, { decision: 'REJECT', reasonCode: 'OTHER' }, mock),
    /valid rejection reason code/
  )
})

test('supplier payment record, verify, and publish match backend contracts', async () => {
  const calls = []
  const mock = async (path, options) => {
    calls.push([path, options])
    return { id: '15' }
  }

  await recordSupplierPayment({
    supplierOrganizationId: 60,
    paymentNumber: 'PAY-100',
    paymentMethod: 'BANK_TRANSFER',
    paymentAmount: '125.50',
    paymentDate: '2026-12-01',
    allocations: [{ supplierInvoiceId: 9, allocatedAmount: '125.50' }],
  }, mock)

  await verifySupplierPayment(15, {
    paymentNumber: 'PAY-100',
    paymentAmount: '125.50',
    evidenceReviewed: true,
  }, mock)

  await publishSupplierPayment(15, mock)

  assert.deepEqual(calls, [
    ['/finance/supplier-payments', {
      method: 'POST',
      body: {
        payment_number: 'PAY-100',
        payment_method: 'BANK_TRANSFER',
        payment_amount: '125.50',
        payment_date: '2026-12-01',
        supplier_organization_id: '60',
        allocations: [{ supplier_invoice_id: '9', allocated_amount: '125.50' }],
      },
    }],
    ['/finance/supplier-payments/15/verify', {
      method: 'POST',
      body: {
        evidence_reviewed: true,
        payment_number: 'PAY-100',
        payment_amount: '125.50',
      },
    }],
    ['/finance/supplier-payments/15/publication', { method: 'POST' }],
  ])

  assert.throws(
    () => verifySupplierPayment(15, { paymentNumber: 'PAY-100', paymentAmount: '125.50', evidenceReviewed: false }, mock),
    /payment evidence/
  )
})

test('shop liabilities and shop payment verification match backend contracts', async () => {
  const calls = []
  await calculateShopLiabilities(71, async (path, options) => {
    calls.push([path, options])
    return [{ id: 1, outstanding_amount: '50.00' }]
  })

  await verifyShopPayment(22, { decision: 'VERIFY', remarks: 'Bank slip matched' }, async (path, options) => {
    calls.push([path, options])
    return { id: '22', verification_status: 'VERIFIED' }
  })

  assert.deepEqual(calls, [
    ['/finance/purchase-orders/71/shop-liabilities/calculate', { method: 'POST' }],
    ['/finance/shop-payments/22/verify', { method: 'POST', body: { decision: 'VERIFY', remarks: 'Bank slip matched' } }],
  ])
})

test('liveAccess restricts /invoices and /payments to Finance Officer with matching permissions', () => {
  const financeUser = {
    accessScope: { associationId: 1 },
    roleCodes: ['FINANCE_OFFICER'],
    permissionCodes: ['supplier_invoices.view', 'supplier_payments.manage'],
  }

  assert.equal(canAccessLive(financeUser, '/invoices'), true)
  assert.equal(canAccessLive(financeUser, '/payments'), true)
  assert.equal(canAccessLive(financeUser, '/shop-advances'), false)
  assert.equal(canAccessLive(financeUser, '/supplier-advances'), false)
  assert.equal(canAccessLive(financeUser, '/adjustments'), false)
  assert.equal(canAccessLive(financeUser, '/reports'), false)
  assert.equal(canAccessLive({ ...financeUser, permissionCodes: [] }, '/invoices'), false)
  for (const permission of ['supplier_payments.view', 'shop_payments.view']) {
    assert.equal(canAccessLive({ ...financeUser, permissionCodes: [permission] }, '/payments'), true)
    assert.equal(canAccessLive({
      ...financeUser,
      permissionCodes: [permission],
      roleCodes: ['ASSOCIATION_ADMIN'],
    }, '/payments'), false)
  }

  for (const role of ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER', 'ASSOCIATION_COMMITTEE']) {
    assert.equal(canAccessLive({ ...financeUser, roleCodes: [role] }, '/invoices'), false)
    assert.equal(canAccessLive({ ...financeUser, roleCodes: [role] }, '/payments'), false)
  }
})

test('FinanceLiveWorkspace guards submissions and preserves backend-calculated values', () => {
  assert.match(workspaceSource, /pending\.current/)
  assert.match(workspaceSource, /selectedInvoice\.invoice_status === 'SUBMITTED'/)
  assert.match(workspaceSource, /Number\(selectedInvoice\.is_current\) === 1/)
  assert.match(workspaceSource, /Load Purchase Order Financial Records/)
})

test('Phase A shop advance verification and SLA sweep helpers validate payloads and call expected endpoints', async () => {
  const calls = []
  const mock = async (path, options) => {
    calls.push({ path, options })
    return { ok: true }
  }

  assert.throws(() => verifyShopAdvancePayment(10, { decision: 'INVALID' }, mock))
  assert.throws(() => verifyShopAdvancePayment(10, { decision: 'REJECTED', verification_remarks: ' ' }, mock))

  await verifyShopAdvancePayment(10, { decision: 'VERIFIED', verification_remarks: 'Bank slip verified' }, mock)
  await escalateOverdueShopAdvances(mock)

  assert.deepEqual(calls, [
    {
      path: '/finance/shop-advance-payments/10/verify',
      options: {
        method: 'POST',
        body: { decision: 'VERIFIED', verification_remarks: 'Bank slip verified' },
      },
    },
    {
      path: '/finance/shop-advances/escalate-overdue',
      options: {
        method: 'POST',
        body: {},
      },
    },
  ])

  assert.match(workspaceSource, /Pending Advance Payments/)
  assert.match(workspaceSource, /Run 24h SLA Escalation Sweep/)
})

test('Phase B excess advance API helpers validate payloads and workspace renders PD-026/PD-029 controls', async () => {
  const calls = []
  const mock = async (path, options) => {
    calls.push({ path, options })
    return { items: [] }
  }

  await getExcessShopAdvances(mock)
  await createShopAdvanceExcessRequest(55, { resolution_type: 'NEXT_PO_ADJUSTMENT', idempotency_key: 'idem-key-123' }, mock)
  await recordCommitteeExcessReview(801, { recommendation: 'RECOMMEND_APPROVE', comment: 'Checked' }, mock)
  await decideShopAdvanceExcessRequest(801, { decision: 'APPROVE' }, mock)
  await applyShopAdvanceAdjustment(801, 61, mock)
  await executeShopAdvanceRefund(802, {
    refund_method: 'CASH',
    refund_reference_number: 'REF-1',
    refund_date: '2026-12-03',
    proof_reference: 'VOUCH-1',
    recipient_name: 'Nimal',
    recipient_identification: 'NIC-1',
  }, mock)
  await verifyShopAdvanceRefund(901, { decision: 'VERIFIED', verification_remarks: 'OK' }, mock)

  assert.equal(calls.length, 7)
  assert.match(workspaceSource, /Excess Shop Advance Resolution \(PD-026 \/ PD-029\)/)
  assert.match(workspaceSource, /Submit Recommendation/)
})

test('FinanceLiveWorkspace isolates comparison loading/errors, quick-loads handoff POs, and tracks session payment actions with PD-027 lock', () => {
  assert.match(workspaceSource, /comparisonLoading/)
  assert.match(workspaceSource, /comparisonError/)
  assert.match(workspaceSource, /Retry Comparison/)
  assert.match(workspaceSource, /Quick Load Handoff Purchase Order/)
  assert.match(workspaceSource, /Recent Payment Actions \(Current Session\)/)
  assert.match(workspaceSource, /selectedInvoice\?\.ledger_balances && canVerifyInvoices/)
  assert.match(workspaceSource, /handleUnauthorized/)
})

const financeAllPermsUser = {
  id: 4,
  associationId: 1,
  roleCodes: ['FINANCE_OFFICER'],
  permissionCodes: [
    'supplier_invoices.view',
    'supplier_invoices.verify',
    'reconciliation.view',
    'reconciliation.manage',
    'supplier_payments.view',
    'supplier_payments.manage',
    'shop_payments.view',
    'shop_payments.verify',
    'shop_advances.view',
    'shop_advances.excess.request',
    'shop_advances.excess.decide',
    'shop_advances.adjustment.apply',
    'shop_advances.refund.execute',
    'shop_advances.refund.verify',
  ],
  accessScope: { associationId: 1 },
}

test('FinanceLiveWorkspace CASH refund enforces recipient fields, supports editable refund_date, and keeps BANK_TRANSFER recipient optional', async t => {
  const posts = []
  let excessItems = [
    {
      id: 11,
      purchase_order_id: 71,
      po_number: 'PO-71',
      shop_id: 5,
      shop_name: 'Shop Five',
      verified_paid_amount: '150.00',
      required_advance_amount: '100.00',
      eligible_excess_amount: '50.00',
      excess_requests: [{ id: 802, resolution_type: 'REFUND', status: 'APPROVED', ShopAdvanceRefund: null }],
    },
  ]

  const ui = setupDom(t, {
    fetchImpl: async (url, init = {}) => {
      if (url.includes('/finance/shop-advances/excess')) {
        return Response.json({ success: true, data: { items: excessItems } })
      }
      if (url.includes('/finance/shop-advances?')) {
        return Response.json({ success: true, data: { items: [], pagination: { total: 0, limit: 50, offset: 0 } } })
      }
      if (url.endsWith('/execute-refund') && init.method === 'POST') {
        const body = JSON.parse(init.body)
        posts.push(body)
        return Response.json({ success: true, data: { id: 901 } })
      }
      return Response.json({ success: true, data: {} })
    },
  })

  await ui.render(createElement(FinanceLiveWorkspace, { user: financeAllPermsUser, path: '/shop-advances', onLogout: () => {} }))

  const methodSelect = ui.container.querySelector('select[aria-label="Refund Method"]')
  const dateInput = ui.container.querySelector('input[aria-label="Refund Date"]')
  const refInput = ui.container.querySelector('input[aria-label="Refund Reference Number"]')
  const proofInput = ui.container.querySelector('input[aria-label="Proof Reference"]')
  const nameInput = ui.container.querySelector('input[aria-label="Recipient Name"]')
  const idInput = ui.container.querySelector('input[aria-label="Recipient Identification"]')

  assert.equal(dateInput.value, new Date().toISOString().slice(0, 10))
  await ui.setSelect(methodSelect, 'CASH')
  assert.equal(nameInput.required, true)
  assert.equal(idInput.required, true)

  await ui.setInput(refInput, 'REF-CASH-1')
  await ui.setInput(proofInput, 'VOUCHER-1')
  await ui.setInput(dateInput, '2026-12-05')

  await ui.click(findButton(ui.container, 'Record Refund Execution'))
  assert.equal(posts.length, 0)
  assert.match(ui.container.querySelector('[role="alert"]').textContent, /Recipient name and identification are required for CASH refunds/)

  await ui.setInput(nameInput, 'Nimal Perera')
  await ui.setInput(idInput, 'NIC-199012345V')
  await ui.click(findButton(ui.container, 'Record Refund Execution'))
  assert.equal(posts.length, 1)
  assert.deepEqual(posts[0], {
    refund_method: 'CASH',
    refund_reference_number: 'REF-CASH-1',
    refund_date: '2026-12-05',
    proof_reference: 'VOUCHER-1',
    recipient_name: 'Nimal Perera',
    recipient_identification: 'NIC-199012345V',
  })

  await ui.setSelect(methodSelect, 'BANK_TRANSFER')
  assert.equal(nameInput.required, false)
  assert.equal(idInput.required, false)
  await ui.setInput(refInput, 'REF-BANK-2')
  await ui.setInput(proofInput, 'SLIP-2')
  await ui.click(findButton(ui.container, 'Record Refund Execution'))
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[1], {
    refund_method: 'BANK_TRANSFER',
    refund_reference_number: 'REF-BANK-2',
    refund_date: new Date().toISOString().slice(0, 10),
    proof_reference: 'SLIP-2',
  })
})

test('FinanceLiveWorkspace uses editable remarks for excess requests, decisions, and refund verification', async t => {
  const posts = []
  const excessItems = [
    {
      id: 10,
      purchase_order_id: 70,
      po_number: 'PO-70',
      shop_id: 4,
      shop_name: 'Shop Four',
      verified_paid_amount: '200.00',
      required_advance_amount: '100.00',
      eligible_excess_amount: '100.00',
      excess_requests: [],
    },
    {
      id: 11,
      purchase_order_id: 71,
      po_number: 'PO-71',
      shop_id: 5,
      shop_name: 'Shop Five',
      verified_paid_amount: '150.00',
      required_advance_amount: '100.00',
      eligible_excess_amount: '50.00',
      excess_requests: [{ id: 801, resolution_type: 'REFUND', status: 'REQUESTED', ShopAdvanceRefund: null }],
    },
    {
      id: 12,
      purchase_order_id: 72,
      po_number: 'PO-72',
      shop_id: 6,
      shop_name: 'Shop Six',
      verified_paid_amount: '150.00',
      required_advance_amount: '100.00',
      eligible_excess_amount: '50.00',
      excess_requests: [{ id: 803, resolution_type: 'REFUND', status: 'REFUND_EXECUTED', ShopAdvanceRefund: { id: 905 } }],
    },
  ]

  const ui = setupDom(t, {
    fetchImpl: async (url, init = {}) => {
      if (url.includes('/finance/shop-advances/excess')) {
        return Response.json({ success: true, data: { items: excessItems } })
      }
      if (url.includes('/finance/shop-advances?')) {
        return Response.json({ success: true, data: { items: [], pagination: { total: 0, limit: 50, offset: 0 } } })
      }
      if (init.method === 'POST') {
        posts.push([url, JSON.parse(init.body)])
        return Response.json({ success: true, data: { ok: true } })
      }
      return Response.json({ success: true, data: {} })
    },
  })

  await ui.render(createElement(FinanceLiveWorkspace, { user: financeAllPermsUser, path: '/shop-advances', onLogout: () => {} }))

  const reqRemarkInput = ui.container.querySelector('input[aria-label="Excess Request Remarks"]')
  await ui.setInput(reqRemarkInput, 'Custom excess request note')
  await ui.click(findButton(ui.container, 'Request PO Adjustment'))
  assert.equal(posts.length, 1)
  assert.equal(posts[0][1].remarks, 'Custom excess request note')

  await ui.click(findButton(ui.container, 'Reject'))
  assert.equal(posts.length, 1)
  assert.match(ui.container.querySelector('[role="alert"]').textContent, /Approval remarks are required when rejecting/)
  const decideRemarkInput = ui.container.querySelector('input[aria-label="Decision Remarks"]')
  await ui.setInput(decideRemarkInput, 'Custom decision reject note')
  await ui.click(findButton(ui.container, 'Reject'))
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[1][1], { decision: 'REJECT', approval_remarks: 'Custom decision reject note' })

  await ui.click(findButton(ui.container, 'Reject Refund'))
  assert.equal(posts.length, 2)
  assert.match(ui.container.querySelector('[role="alert"]').textContent, /Verification remarks are required when rejecting/)
  const refundVerifyInput = ui.container.querySelector('input[aria-label="Refund Verification Remarks"]')
  await ui.setInput(refundVerifyInput, 'Bank receipt mismatch')
  await ui.click(findButton(ui.container, 'Reject Refund'))
  assert.equal(posts.length, 3)
  assert.deepEqual(posts[2][1], { decision: 'REJECTED', verification_remarks: 'Bank receipt mismatch' })

  await ui.setInput(refundVerifyInput, 'Verified with voucher #19')
  await ui.click(findButton(ui.container, 'Verify Refund'))
  assert.equal(posts.length, 4)
  assert.deepEqual(posts[3][1], { decision: 'VERIFIED', verification_remarks: 'Verified with voucher #19' })
})

test('Verify Supplier Payment requires explicit evidenceReviewed checkbox before submitting', async t => {
  const verifyCalls = []
  const ui = setupDom(t, {
    fetchImpl: async (url, init = {}) => {
      if (url.includes('/finance/supplier-payments?') || url.includes('/finance/shop-payments?')) {
        return Response.json({ success: true, data: { items: [], pagination: { total: 0, limit: 50, offset: 0 } } })
      }
      if (url.endsWith('/finance/supplier-payments/15/verify') && init.method === 'POST') {
        verifyCalls.push(JSON.parse(init.body))
        return Response.json({ success: true, data: { id: 15, payment_number: 'PAY-15', payment_amount: '125.50', payment_status: 'VERIFIED' } })
      }
      return Response.json({ success: true, data: {} })
    },
  })

  await ui.render(createElement(FinanceLiveWorkspace, { user: financeAllPermsUser, path: '/payments', onLogout: () => {} }))

  await ui.click(findButton(ui.container, 'Verify Supplier Payment'))
  const form = ui.container.querySelector('form')
  const [idInput, refInput, amountInput, checkbox] = form.querySelectorAll('input')
  assert.equal(checkbox.type, 'checkbox')
  assert.equal(checkbox.checked, false)

  await ui.setInput(idInput, '15')
  await ui.setInput(refInput, 'PAY-15')
  await ui.setInput(amountInput, '125.50')
  await ui.submit(form)
  assert.equal(verifyCalls.length, 0)
  assert.match(form.querySelector('[role="alert"]').textContent, /Confirm that payment evidence has been reviewed/)

  await ui.setCheckbox(checkbox, true)
  assert.equal(checkbox.checked, true)
  await ui.submit(form)
  assert.equal(verifyCalls.length, 1)
  assert.deepEqual(verifyCalls[0], {
    evidence_reviewed: true,
    payment_number: 'PAY-15',
    payment_amount: '125.50',
  })
})

test('FinanceLiveWorkspace shows non-ledger notice on /invoices and Committee advisory notice on /shop-advances', async t => {
  const invoicesList = [
    {
      id: '101',
      purchase_order_id: '71',
      invoice_number: 'INV-LEGACY',
      supplier_organization_id: '6',
      invoice_date: '2026-12-01',
      invoice_total: '500.00',
      invoice_status: 'SUBMITTED',
      is_current: 1,
    },
    {
      id: '102',
      purchase_order_id: '71',
      invoice_number: 'INV-LEDGER',
      supplier_organization_id: '6',
      invoice_date: '2026-12-01',
      invoice_total: '800.00',
      invoice_status: 'SUBMITTED',
      is_current: 1,
      ledger_balances: {
        authorized_amount: '800.00',
        held_amount: '0.00',
        active_pending_reservations: '0.00',
        active_verified_reservations: '0.00',
        remaining_authorized_capacity: '800.00',
        lines: [],
      },
    },
  ]

  const ui = setupDom(t, {
    fetchImpl: async url => {
      if (url.includes('/finance/delivery-handoffs')) return Response.json({ success: true, data: [] })
      if (url.includes('/finance/purchase-orders/71/invoices/101/comparison') || url.includes('/finance/purchase-orders/71/invoices/102/comparison')) {
        return Response.json({ success: true, data: { supplier_invoice_id: 101, declared_invoice_total: '500.00', items: [] } })
      }
      if (url.includes('/finance/purchase-orders/71/invoices')) return Response.json({ success: true, data: invoicesList })
      if (url.includes('/finance/purchase-orders/71/reconciliations')) return Response.json({ success: true, data: [] })
      if (url.includes('/finance/shop-advances/excess')) return Response.json({ success: true, data: { items: [] } })
      return Response.json({ success: true, data: {} })
    },
  })

  await ui.render(createElement(FinanceLiveWorkspace, { user: financeAllPermsUser, path: '/invoices', onLogout: () => {} }))
  const poInput = ui.container.querySelector('input[aria-label="Purchase Order ID"]')
  await ui.setInput(poInput, '71')
  await ui.submit(poInput.closest('form'))

  const invoiceSelect = [...ui.container.querySelectorAll('select')].find(el =>
    el.textContent.includes('Select Supplier Invoice')
  )
  assert.ok(invoiceSelect)
  await ui.setSelect(invoiceSelect, '101')
  await ui.flush()
  assert.match(ui.container.textContent, /SupplierInvoiceLedgerVersions/)
  assert.match(ui.container.textContent, /Line-level PD-027 clarifications apply only to ledger-enrolled invoices/)
  assert.ok(findButton(ui.container, 'Verify Invoice'))

  await ui.setSelect(invoiceSelect, '102')
  await ui.flush()
  assert.match(ui.container.textContent, /Invoice clarifications/)
  assert.equal(findButton(ui.container, 'Verify Invoice'), undefined)

  const committeeUser = {
    id: 9,
    associationId: 1,
    roleCodes: ['ASSOCIATION_COMMITTEE'],
    permissionCodes: ['shop_advances.view', 'shop_advances.committee_review'],
    accessScope: { associationId: 1 },
  }
  await ui.render(createElement(FinanceLiveWorkspace, { user: committeeUser, path: '/shop-advances', onLogout: () => {} }))
  assert.match(ui.container.textContent, /Shop Advances \(Committee Advisory View\)/)
  assert.doesNotMatch(ui.container.textContent, /No shop advance records found/)
  assert.match(ui.container.textContent, /Excess Shop Advance Resolution \(PD-026 \/ PD-029\)/)
})
