import test from 'node:test'
import assert from 'node:assert/strict'
import { allocationPlan, quantityMilli } from '../src/pages/purchasing/bulkAllocation.js'

function fixture() {
  return {
    order: { items: [
      { id: 1, product_id: 10, ordered_quantity: '10.000', rfqItem: { consolidation_item_id: 100 }, allocations: [] },
      { id: 2, product_id: 20, ordered_quantity: '4.000', rfqItem: { consolidation_item_id: 200 }, allocations: [] },
    ] },
    runs: [{ status: 'COMPLETED', items: [
      { id: 100, product_id: 10, allocations: [
        { id: 101, shop_id: 1, allocation_status: 'ELIGIBLE', eligible_quantity: '7.000', linked_to_purchase_order: false },
        { id: 102, shop_id: 2, allocation_status: 'ELIGIBLE', eligible_quantity: '3.000', linked_to_purchase_order: false },
      ] },
      { id: 200, product_id: 20, allocations: [
        { id: 201, shop_id: 1, allocation_status: 'ELIGIBLE', eligible_quantity: '4.000', linked_to_purchase_order: false },
      ] },
    ] }],
  }
}

test('bulk planner pre-fills dynamic product and shop quantities', () => {
  const { order, runs } = fixture()
  const p = allocationPlan(order, runs)
  assert.deepEqual(p.errors, [])
  assert.equal(p.selected.length, 3)
  assert.equal(p.products[0].proposed, 10000n)
})

test('globally linked and unknown sources are unavailable while free sources remain selectable', () => {
  const { order, runs } = fixture()
  runs[0].items[0].allocations[0].linked_to_purchase_order = true
  delete runs[0].items[1].allocations[0].linked_to_purchase_order
  const plan = allocationPlan(order, runs, { 101: '7', 201: '4' })
  assert.equal(plan.rows.find(row => row.key === '101').linked, true)
  assert.equal(plan.rows.find(row => row.key === '201').unavailable, true)
  assert.deepEqual(plan.selected.map(row => row.sourceId), [102])
})

test('partial quantities and zero rows are supported without floating point arithmetic', () => {
  const { order, runs } = fixture()
  const p = allocationPlan(order, runs, { 101: '2.125', 102: '0', 201: '1' })
  assert.deepEqual(p.errors, [])
  assert.equal(p.selected.length, 2)
  assert.equal(p.products[0].proposed, 2125n)
  assert.equal(quantityMilli('1.0001'), null)
  assert.equal(quantityMilli('-1'), null)
})

test('rejects excess eligible and remaining quantities and malformed mapping', () => {
  const { order, runs } = fixture()
  let p = allocationPlan(order, runs, { 101: '8', 102: '3', 201: '4' })
  assert.ok(p.errors.some(e => e.includes('exceeds eligible')))
  assert.ok(p.errors.some(e => e.includes('exceeds remaining')))
  runs[0].items[0].product_id = 99
  p = allocationPlan(order, runs)
  assert.ok(p.errors.some(e => e.includes('mapping')))
})

test('existing source cannot be reallocated and existing quantity reduces remaining', () => {
  const { order, runs } = fixture()
  order.items[0].allocations.push({ consolidation_allocation_id: 101, allocated_quantity: '7.000', status: 'ACTIVE' })
  const p = allocationPlan(order, runs)
  assert.equal(p.rows.find(r => r.key === '101').linked, true)
  assert.equal(p.products[0].remaining, 3000n)
  assert.deepEqual(p.errors, [])
  assert.equal(p.selected.length, 2)
})

test('rejects duplicate source and missing shop identity', () => {
  const { order, runs } = fixture()
  runs[0].items[0].allocations[1].id = 101
  runs[0].items[0].allocations[1].shop_id = null
  const p = allocationPlan(order, runs)
  assert.ok(p.errors.some(e => e.includes('Duplicate')))
  assert.ok(p.errors.some(e => e.includes('Missing shop')))
})
