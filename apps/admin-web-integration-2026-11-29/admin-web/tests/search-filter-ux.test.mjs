import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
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

const { default: ManagementPage } = await import(new URL('components/common/ManagementPage.jsx', srcRoot).href)
const { OperationTable } = await import(new URL('pages/purchasing/PurchasingWorkspace.jsx', srcRoot).href)
const { default: SupplierApplications } = await import(new URL('pages/administrator/SupplierApplications.jsx', srcRoot).href)
const { default: ProductApprovalWorkspace } = await import(new URL('pages/administrator/ProductApprovalWorkspace.jsx', srcRoot).href)
const { default: GovernanceLiveWorkspace } = await import(new URL('pages/administrator/GovernanceLiveWorkspace.jsx', srcRoot).href)
const { default: DeliveryLiveWorkspace } = await import(new URL('pages/purchasing/DeliveryLiveWorkspace.jsx', srcRoot).href)
const { default: AnalyticsLiveWorkspace } = await import(new URL('pages/committee/AnalyticsLiveWorkspace.jsx', srcRoot).href)
const { default: FinanceLiveWorkspace } = await import(new URL('pages/finance/FinanceLiveWorkspace.jsx', srcRoot).href)
hooks.deregister()

function setupDom(t, { fetchImpl } = {}) {
  const { window } = dom
  const container = window.document.getElementById('root')
  container.innerHTML = ''
  const token = 'mock.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.sig'
  window.sessionStorage.setItem('buylink_admin_token', token)

  const prevFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch')
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: fetchImpl ?? (async () => Response.json({ success: true, data: {} })),
  })

  let root = createRoot(container)
  t.after(async () => {
    await act(async () => root.unmount())
    container.innerHTML = ''
    if (prevFetch) Object.defineProperty(globalThis, 'fetch', prevFetch)
    else delete globalThis.fetch
  })

  return {
    window,
    container,
    async render(el) {
      await act(async () => { root.render(el) })
    },
    setInput(input, value) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      return act(async () => {
        setter.call(input, value)
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
        input.dispatchEvent(new window.Event('change', { bubbles: true }))
      })
    },
    setSelect(select, value) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      return act(async () => {
        setter.call(select, value)
        select.dispatchEvent(new window.Event('change', { bubbles: true }))
      })
    },
    click(el) {
      return act(async () => {
        el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      })
    },
    submit(form) {
      return act(async () => {
        form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
      })
    },
  }
}

function findButton(container, label) {
  return [...container.querySelectorAll('button')].find(btn => btn.textContent?.trim() === label)
}

test('ManagementPage supports clear search focus preservation, individual & combined filter reset, empty reset, and refresh', async t => {
  const ui = setupDom(t)
  const records = Array.from({ length: 12 }, (_, idx) => ({
    id: idx + 1,
    name: idx === 11 ? 'Basmati Rice' : `Item ${idx + 1}`,
    status: idx % 2 === 0 ? 'ACTIVE' : 'INACTIVE',
  }))
  let refreshCount = 0

  await ui.render(createElement(ManagementPage, {
    title: 'Products',
    description: 'Catalogue products',
    singular: 'Product',
    columns: [{ key: 'name', label: 'Name' }, { key: 'status', label: 'Status' }],
    fields: [{ key: 'name', label: 'Name' }],
    records,
    onRefresh: () => { refreshCount += 1 },
    refreshSignal: 0,
  }))

  const searchInput = ui.container.querySelector('input[type="search"]')
  const statusSelect = ui.container.querySelector('select[aria-label="Filter records by status"]')
  assert.equal(ui.container.querySelector('button[aria-label="Clear search"]'), null)

  await ui.setSelect(statusSelect, 'INACTIVE')
  await ui.setInput(searchInput, 'Basmati')

  assert.equal(ui.container.querySelector('.record-count').textContent, '1 records')
  const clearBtn = ui.container.querySelector('button[aria-label="Clear search"]')
  assert.ok(clearBtn)

  await ui.click(clearBtn)
  assert.equal(searchInput.value, '')
  assert.equal(ui.window.document.activeElement, searchInput)
  assert.equal(statusSelect.value, 'INACTIVE')
  assert.equal(ui.container.querySelector('.record-count').textContent, '6 records')

  await ui.setInput(searchInput, 'nomatchquery')
  assert.ok(ui.container.textContent.includes('No matching records match the current search or filters.'))
  const resetBtn = ui.container.querySelector('.bl-empty-filter-actions button:nth-child(2)')
  assert.equal(resetBtn.textContent.trim(), 'Reset Filters')
  await ui.click(resetBtn)
  assert.equal(searchInput.value, '')
  assert.equal(statusSelect.value, 'all')
  assert.equal(ui.container.querySelector('.record-count').textContent, '12 records')

  await ui.setInput(searchInput, 'Basmati')
  await ui.setSelect(statusSelect, 'INACTIVE')
  await ui.click(findButton(ui.container, 'Refresh'))
  assert.equal(refreshCount, 1)
  assert.equal(searchInput.value, '')
  assert.equal(statusSelect.value, 'all')
  assert.equal(ui.container.querySelector('.record-count').textContent, '12 records')
})

test('OperationTable & SupplierApplications standardize clear search, chips, reset, and refresh', async t => {
  const ui = setupDom(t)
  let opRefresh = 0
  await ui.render(createElement(OperationTable, {
    config: {
      title: 'Cycle Orders',
      description: 'Test operations',
      columns: [['code', 'Code'], ['status', 'Status']],
      actions: [],
    },
    records: [
      { id: 1, code: 'ORD-001', status: 'OPEN' },
      { id: 2, code: 'ORD-002', status: 'CLOSED' },
    ],
    onRefresh: () => { opRefresh += 1 },
  }))

  await ui.setInput(ui.container.querySelector('input[type="search"]'), 'NONE')
  assert.ok(findButton(ui.container, 'Clear Search'))
  await ui.click(findButton(ui.container, 'Clear Search'))
  assert.ok(ui.container.textContent.includes('2 records'))
  await ui.setSelect(ui.container.querySelector('select[aria-label="Filter by status"]'), 'CLOSED')
  await ui.click(findButton(ui.container, 'Refresh'))
  assert.equal(opRefresh, 1)
  assert.ok(ui.container.textContent.includes('2 records'))

  let appRefresh = 0
  await ui.render(createElement(SupplierApplications, {
    records: [
      { id: 1, name: 'Lanka Foods', status: 'PENDING' },
      { id: 2, name: 'Kandy Millers', status: 'APPROVED' },
    ],
    onRefresh: () => { appRefresh += 1 },
  }))
  await ui.setInput(ui.container.querySelector('input[aria-label="Search applications"]'), 'ZZZ')
  assert.ok(findButton(ui.container, 'Clear Search'))
  await ui.click(ui.container.querySelector('button[aria-label="Clear search"]'))
  assert.equal(ui.container.querySelectorAll('tbody tr').length, 2)
  await ui.click(findButton(ui.container, 'Refresh'))
  assert.equal(appRefresh, 1)
})

test('ProductApprovalWorkspace, GovernanceLiveWorkspace & DeliveryLiveWorkspace reset filters cleanly on Refresh and empty actions', async t => {
  const calls = []
  const ui = setupDom(t, {
    fetchImpl: async url => {
      calls.push(url)
      if (url.includes('/product-proposals')) {
        return Response.json({ success: true, data: { items: [], page: 1, totalPages: 1, total: 0 } })
      }
      if (url.includes('/audit-logs')) {
        return Response.json({ success: true, data: { items: [], pagination: { page: 1, total: 0, totalPages: 1 } } })
      }
      if (url.includes('/discrepancies')) {
        return Response.json({ success: true, data: [{ discrepancy_id: 9, discrepancy_type: 'SHORTAGE', status: 'OPEN', delivery_batch_id: 2 }] })
      }
      if (url.includes('/notifications')) return Response.json({ success: true, data: [] })
      if (url.includes('/receipt-items')) {
        return Response.json({ success: true, data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } } })
      }
      return Response.json({ success: true, data: {} })
    },
  })

  await ui.render(createElement(ProductApprovalWorkspace, {
    user: {
      id: 1,
      roleCodes: ['ASSOCIATION_ADMIN'],
      permissionCodes: ['product_proposals.approve', 'product_proposals.reject'],
      roles: [{ code: 'ASSOCIATION_ADMIN', role_code: 'ASSOCIATION_ADMIN' }],
      permissions: [{ code: 'product_proposals.approve', permission_code: 'product_proposals.approve' }],
      accessScope: { associationId: 1 },
    },
    onLogout: () => {},
  }))

  await ui.setSelect(ui.container.querySelector('select'), 'APPROVED')
  await ui.setInput(ui.container.querySelector('input[aria-label="Product name"]'), 'MissingRice')
  assert.ok(ui.container.querySelector('button[aria-label="Clear search"]'))
  await ui.click(findButton(ui.container, 'Refresh'))
  assert.equal(ui.container.querySelector('input[aria-label="Product name"]').value, '')
  assert.equal(ui.container.querySelector('select').value, 'PENDING_REVIEW')

  await ui.render(createElement(GovernanceLiveWorkspace, {
    user: {
      id: 1,
      roleCodes: ['ASSOCIATION_ADMIN'],
      permissionCodes: [],
      roles: [{ code: 'ASSOCIATION_ADMIN', role_code: 'ASSOCIATION_ADMIN' }],
      permissions: [],
      accessScope: { associationId: 1 },
    },
    path: '/audit',
    onLogout: () => {},
    api: {
      listAuditLogs: async () => ({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } }),
      getSettings: async () => ({}),
    },
  }))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  await ui.setInput(ui.container.querySelector('input[aria-label="Search audit logs"]'), 'LOGIN')
  await ui.setInput(ui.container.querySelector('input[aria-label="Filter by action"]'), 'USER_LOGIN')
  await ui.submit(ui.container.querySelector('form'))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  assert.ok(ui.container.textContent.includes('No audit logs found.'))
  assert.ok(findButton(ui.container, 'Clear Filters'))
  await ui.click(findButton(ui.container, 'Refresh'))
  assert.equal(ui.container.querySelector('input[aria-label="Search audit logs"]').value, '')
  assert.equal(ui.container.querySelector('input[aria-label="Filter by action"]').value, '')

  await ui.render(createElement(DeliveryLiveWorkspace, {
    user: {
      id: 2,
      roleCodes: ['PURCHASING_OFFICER'],
      permissionCodes: ['discrepancies.review', 'supplier_invoice_eligibility.approve'],
      roles: [{ code: 'PURCHASING_OFFICER', role_code: 'PURCHASING_OFFICER' }],
      permissions: [
        { code: 'discrepancies.review', permission_code: 'discrepancies.review' },
        { code: 'supplier_invoice_eligibility.approve', permission_code: 'supplier_invoice_eligibility.approve' },
      ],
      accessScope: { associationId: 1 },
    },
    path: '/deliveries',
    onLogout: () => {},
  }))
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
  const receiptSearch = ui.container.querySelector('input[aria-label="Search receipts"]')
  await ui.setInput(ui.container.querySelector('input[aria-label="Search receipts"]'), 'PO-999')
  const receiptPoInput = ui.container.querySelector('input[aria-label="PO ID"]')
  await ui.setInput(receiptPoInput, '77')
  await ui.click(ui.container.querySelector('button[aria-label="Clear PO ID filter"]'))
  assert.equal(receiptPoInput.value, '')
  assert.equal(ui.container.querySelector('input[aria-label="Search receipts"]').value, 'PO-999')
  await ui.setInput(receiptSearch, 'PO-999')
  assert.ok(ui.container.querySelector('button[aria-label="Clear search"]'))
  await ui.click(findButton(ui.container, 'Refresh Records'))
  assert.equal(ui.container.querySelector('input[aria-label="Search receipts"]').value, '')
})

test('Secondary filters in GovernanceLiveWorkspace preserve other filters when cleared inline', async t => {
  const ui = setupDom(t)
  await ui.render(createElement(GovernanceLiveWorkspace, {
    user: {
      id: 1,
      roleCodes: ['ASSOCIATION_ADMIN'],
      permissionCodes: [],
      roles: [{ code: 'ASSOCIATION_ADMIN', role_code: 'ASSOCIATION_ADMIN' }],
      permissions: [],
      accessScope: { associationId: 1 },
    },
    path: '/audit',
    onLogout: () => {},
    api: {
      listAuditLogs: async () => ({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } }),
      getSettings: async () => ({}),
    },
  }))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })

  const searchBox = ui.container.querySelector('input[aria-label="Search audit logs"]')
  const actionBox = ui.container.querySelector('input[aria-label="Filter by action"]')
  const entityBox = ui.container.querySelector('input[aria-label="Filter by entity type"]')
  await ui.setInput(searchBox, 'LOGIN')
  await ui.setInput(actionBox, 'USER_LOGIN')
  await ui.setInput(entityBox, 'user')
  await ui.submit(ui.container.querySelector('form'))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })

  await ui.click(ui.container.querySelector('button[aria-label="Clear action filter"]'))
  assert.equal(actionBox.value, '')
  assert.equal(searchBox.value, 'LOGIN')
  assert.equal(entityBox.value, 'user')

  await ui.click(ui.container.querySelector('button[aria-label="Clear entity type filter"]'))
  assert.equal(entityBox.value, '')
  assert.equal(searchBox.value, 'LOGIN')
})

test('AnalyticsLiveWorkspace and FinanceLiveWorkspace wire real onRefresh reloads and PO ID inline clear', async t => {
  let analyticsLoads = 0
  let paymentLoads = 0
  let handoffLoads = 0
  const ui = setupDom(t, {
    fetchImpl: async url => {
      if (url.includes('/purchasing/analytics/cycles')) {
        analyticsLoads += 1
        return Response.json({
          success: true,
          data: {
            summary: { totalCycles: 1, totalOrders: 1, totalOrderValue: 100 },
            items: [{ id: 1, cycleName: 'Cycle A', supplierCount: 1, orderCount: 1, totalSpend: '100.00', status: 'ACTIVE' }],
          },
        })
      }
      if (url.includes('/finance/delivery-handoffs')) {
        handoffLoads += 1
        return Response.json({ success: true, data: [] })
      }
      if (url.includes('/finance/supplier-payments')) {
        paymentLoads += 1
        return Response.json({
          success: true,
          data: {
            items: [{ id: 10, supplier_name: 'Demo Sup', payment_number: 'SP-10', payment_amount: '500.00', payment_date: '2026-12-01', verification_status: 'VERIFIED' }],
            pagination: { total: 1, limit: 50, offset: 0 },
          },
        })
      }
      return Response.json({ success: true, data: { items: [], pagination: { total: 0, limit: 50, offset: 0 } } })
    },
  })

  await ui.render(createElement(AnalyticsLiveWorkspace, {
    user: {
      id: 3,
      roleCodes: ['ASSOCIATION_COMMITTEE'],
      permissionCodes: ['purchasing.summary.read'],
      roles: [{ code: 'ASSOCIATION_COMMITTEE', role_code: 'ASSOCIATION_COMMITTEE' }],
      permissions: [{ code: 'purchasing.summary.read', permission_code: 'purchasing.summary.read' }],
      accessScope: { associationId: 1 },
    },
    path: '/purchasing-analytics',
    onLogout: () => {},
  }))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(analyticsLoads, 1)
  await ui.setInput(ui.container.querySelector('input[type="search"]'), 'NONE')
  await ui.click(findButton(ui.container, 'Refresh'))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(analyticsLoads, 2)
  assert.equal(ui.container.querySelector('input[type="search"]').value, '')

  await ui.render(createElement(FinanceLiveWorkspace, {
    user: {
      id: 4,
      roleCodes: ['FINANCE_OFFICER'],
      permissionCodes: ['supplier_invoices.view', 'supplier_invoices.verify', 'supplier_payments.view', 'reconciliation.view'],
      roles: [{ code: 'FINANCE_OFFICER', role_code: 'FINANCE_OFFICER' }],
      permissions: [
        { code: 'supplier_invoices.view', permission_code: 'supplier_invoices.view' },
        { code: 'supplier_invoices.verify', permission_code: 'supplier_invoices.verify' },
        { code: 'supplier_payments.view', permission_code: 'supplier_payments.view' },
        { code: 'reconciliation.view', permission_code: 'reconciliation.view' },
      ],
      accessScope: { associationId: 1 },
    },
    path: '/invoices',
    onLogout: () => {},
  }))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(handoffLoads, 1)
  await ui.click(findButton(ui.container, 'Refresh'))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(handoffLoads, 2)
  const poIdInput = ui.container.querySelector('input[aria-label="Purchase Order ID"]')
  await ui.setInput(poIdInput, '42')
  await ui.click(ui.container.querySelector('button[aria-label="Clear Purchase Order ID"]'))
  assert.equal(poIdInput.value, '')

  await ui.render(createElement(FinanceLiveWorkspace, {
    user: {
      id: 4,
      roleCodes: ['FINANCE_OFFICER'],
      permissionCodes: ['supplier_payments.view'],
      roles: [{ code: 'FINANCE_OFFICER', role_code: 'FINANCE_OFFICER' }],
      permissions: [{ code: 'supplier_payments.view', permission_code: 'supplier_payments.view' }],
      accessScope: { associationId: 1 },
    },
    path: '/payments',
    onLogout: () => {},
  }))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(paymentLoads, 1)
  await ui.click(findButton(ui.container, 'Refresh'))
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
  assert.equal(paymentLoads, 2)
})
