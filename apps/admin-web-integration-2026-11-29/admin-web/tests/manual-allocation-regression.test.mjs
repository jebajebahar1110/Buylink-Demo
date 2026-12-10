import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../src/pages/purchasing/ProcurementLiveWorkspace.jsx', import.meta.url), 'utf8')
test('manual allocation candidate list only offers explicitly unlinked sources', () => {
  const start = source.indexOf('  const allocatedSourceIds = new Set(')
  const end = source.indexOf('\n  const eligibleQuotes =', start)
  assert.ok(start >= 0 && end > start)
  const detail = { items: [{ id: 1, product_id: 10, rfqItem: { consolidation_item_id: 7 }, allocations: [{ consolidation_allocation_id: 11, status: 'ACTIVE' }] }] }
  const allocations = [
    { id: 10, linked_to_purchase_order: false },
    { id: 11, linked_to_purchase_order: false },
    { id: 12, linked_to_purchase_order: true },
    { id: 13 }
  ].map(a => ({ ...a, shop_id: a.id, allocation_status: 'ELIGIBLE', eligible_quantity: '1' }))
  const consolidationRuns = [{ status: 'COMPLETED', items: [{ id: 7, allocations }] }]
  const options = vm.runInNewContext(`${source.slice(start, end)}\neligibleAllocationOptions`, { detail, consolidationRuns })
  assert.deepEqual(Array.from(options, o => o.value), [10])
})

test('manual allocation refuses arbitrary unavailable source IDs at submission', () => {
  const start = source.indexOf('title="Add Shop Allocation"')
  const end = source.indexOf('</AllocationModes>', start)
  assert.ok(start >= 0 && end > start)
  const form = source.slice(start, end)
  assert.doesNotMatch(form, /label: 'Consolidation Allocation ID'/, 'numeric fallback permits arbitrary IDs when no candidates are available')
  assert.match(form, /eligibleAllocationOptions.*(?:some|find|includes)/s, 'submission must validate the chosen ID against current candidates')
})

test('empty, linked-only, unknown-only and mixed candidate lists fail closed', () => {
  const start = source.indexOf('  const allocatedSourceIds = new Set(')
  const end = source.indexOf('\n  const eligibleQuotes =', start)
  const detail = { items: [{ id: 1, product_id: 10, rfqItem: { consolidation_item_id: 7 }, allocations: [] }] }
  const optionsFor = entries => {
    const allocations = entries.map((flag, i) => ({ id: i + 1, shop_id: i + 1, allocation_status: 'ELIGIBLE', eligible_quantity: '1', ...(flag === 'unknown' ? {} : { linked_to_purchase_order: flag }) }))
    const consolidationRuns = [{ status: 'COMPLETED', items: [{ id: 7, allocations }] }]
    return vm.runInNewContext(`${source.slice(start, end)}\neligibleAllocationOptions`, { detail, consolidationRuns })
  }
  for (const entries of [[], [true], ['unknown']]) assert.equal(optionsFor(entries).length, 0)
  assert.deepEqual(Array.from(optionsFor([true, 'unknown', false]), x => x.value), [3])
  assert.match(source, /No eligible consolidation allocations available/)
  assert.match(source, /<button type="button" disabled>\+ Add Shop Allocation<\/button>/)
})

test('manual submit checks current options and blocks arbitrary, stale and mismatched selections', () => {
  const start = source.indexOf('onSubmit={form => {', source.indexOf('title="Add Shop Allocation"'))
  const end = source.indexOf('\n                  />}', start)
  assert.ok(start >= 0 && end > start)
  const expression = source.slice(start + 'onSubmit={'.length, end).trim().slice(0, -1)
  let calls = 0
  const context = { eligibleAllocationOptions: [{ value: 10, poItemId: 1 }], detail: { id: 71 }, canManageOrders: true,
    addPurchaseOrderAllocations: (_id, rows) => { calls++; return rows }, execute: operation => operation() }
  const submit = vm.runInNewContext(`(${expression})`, context)
  assert.throws(() => submit({ poItemId: 1, consolidationAllocationId: 99 }), /available consolidation/)
  assert.throws(() => submit({ poItemId: 2, consolidationAllocationId: 10 }), /available consolidation/)
  assert.equal(calls, 0)
  assert.equal(submit({ poItemId: 1, consolidationAllocationId: 10 })[0].consolidationAllocationId, 10)
  assert.equal(calls, 1)
  context.eligibleAllocationOptions = []
  assert.throws(() => submit({ poItemId: 1, consolidationAllocationId: 10 }), /available consolidation/)
  assert.equal(calls, 1)
})
