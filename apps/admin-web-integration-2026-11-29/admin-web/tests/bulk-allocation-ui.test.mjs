import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { transformSync } from 'rolldown/utils'

const requireSupplier = createRequire(new URL('../../../supplier-web-integration-2026-11-29/package.json', import.meta.url))
const { JSDOM } = requireSupplier('jsdom')
const dom = new JSDOM('<div id="root"></div>', { url: 'https://admin.test.invalid' })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createElement, act } = await import('react')
const { createRoot } = await import('react-dom/client')
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/BulkShopAllocation.jsx') && specifier === './bulkAllocation') {
      const candidate = path.resolve(path.dirname(fileURLToPath(context.parentURL)), 'bulkAllocation.js')
      if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true }
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (url.endsWith('/BulkShopAllocation.jsx')) {
      const file = fileURLToPath(url)
      return { format: 'module', source: transformSync(file, readFileSync(file, 'utf8'), { jsx: { runtime: 'automatic' } }).code, shortCircuit: true }
    }
    return next(url, context)
  },
})
const { default: BulkShopAllocation, AllocationModes } = await import('../src/pages/purchasing/BulkShopAllocation.jsx')
hooks.deregister()

test('bulk mode previews without saving and confirms exact rows; manual mode remains available', async () => {
  const order = { id: 1, status: 'DRAFT', items: [{ id: 2, product_id: 3, ordered_quantity: '2.000', rfqItem: { consolidation_item_id: 4 }, allocations: [] }] }
  const runs = [{ status: 'COMPLETED', items: [{ id: 4, product_id: 3, allocations: [{ id: 5, shop_id: 6, allocation_status: 'ELIGIBLE', eligible_quantity: '2.000', linked_to_purchase_order: false }] }] }]
  let submitted = null
  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => root.render(createElement(AllocationModes, { order, runs, onSubmit: value => { submitted = value } }, createElement('span', null, 'Manual workflow'))))
  assert.match(container.textContent, /Bulk Shop Allocation/)
  assert.equal(submitted, null)
  const buttons = () => [...container.querySelectorAll('button')]
  await act(async () => buttons().find(b => b.textContent === 'Preview Bulk Allocation').click())
  assert.match(container.textContent, /Review proposed allocations/)
  assert.equal(submitted, null)
  await act(async () => buttons().find(b => b.textContent === 'Confirm Bulk Allocation').click())
  assert.deepEqual(submitted, [{ poItemId: 2, consolidationAllocationId: 5, allocatedQuantity: '2.000' }])
  await act(async () => buttons().find(b => b.textContent === 'Manual Allocation').click())
  assert.match(container.textContent, /Manual workflow/)
  await act(async () => root.unmount())
})

test('bulk component disables preview for invalid source mapping', async () => {
  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => root.render(createElement(BulkShopAllocation, { order: { id: 1, items: [{ id: 2, product_id: 3, ordered_quantity: '2', rfqItem: { consolidation_item_id: 4 }, allocations: [] }] }, runs: [], onSubmit: () => {} })))
  assert.match(container.textContent, /mapping unavailable or invalid/)
  assert.equal([...container.querySelectorAll('button')].find(b => b.textContent === 'Preview Bulk Allocation').disabled, true)
  await act(async () => root.unmount())
})
