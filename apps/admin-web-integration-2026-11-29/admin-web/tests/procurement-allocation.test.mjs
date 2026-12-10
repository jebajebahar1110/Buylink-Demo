import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { addPurchaseOrderAllocations } from '../src/services/api/procurementApi.js'
import { canAccessLive } from '../src/utils/liveAccess.js'

const workspaceSource = readFileSync(
  new URL('../src/pages/purchasing/ProcurementLiveWorkspace.jsx', import.meta.url),
  'utf8'
)

test('addPurchaseOrderAllocations sends verified POST /purchase-orders/:id/allocations payload', async () => {
  const calls = []
  const result = await addPurchaseOrderAllocations(
    71,
    [
      { poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '0.100' },
      { poItemId: 201, consolidationAllocationId: 302, allocatedQuantity: '0.200' },
    ],
    async (path, options) => {
      calls.push([path, options])
      return { id: 71, status: 'DRAFT' }
    }
  )

  assert.equal(result.id, 71)
  assert.deepEqual(calls, [[
    '/purchase-orders/71/allocations',
    {
      method: 'POST',
      body: {
        allocations: [
          { po_item_id: 201, consolidation_allocation_id: 301, allocated_quantity: '0.100' },
          { po_item_id: 201, consolidation_allocation_id: 302, allocated_quantity: '0.200' },
        ],
      },
    },
  ]])
})

test('addPurchaseOrderAllocations rejects invalid quantities, invalid IDs, and duplicate consolidation IDs', () => {
  const noop = async () => ({})
  assert.throws(() => addPurchaseOrderAllocations(71, [], noop), /At least one allocation/)
  assert.throws(
    () => addPurchaseOrderAllocations(71, [{ poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '0' }], noop),
    /positive decimal/
  )
  assert.throws(
    () => addPurchaseOrderAllocations(71, [{ poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '1.2345' }], noop),
    /positive decimal/
  )
  assert.throws(
    () => addPurchaseOrderAllocations(71, [{ poItemId: 0, consolidationAllocationId: 301, allocatedQuantity: '1' }], noop),
    /Select a valid record/
  )
  assert.throws(
    () => addPurchaseOrderAllocations(71, [
      { poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '1' },
      { poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '2' },
    ], noop),
    /Duplicate consolidation allocation IDs/
  )
})

test('addPurchaseOrderAllocations propagates backend errors', async () => {
  await assert.rejects(
    () => addPurchaseOrderAllocations(
      71,
      [{ poItemId: 201, consolidationAllocationId: 301, allocatedQuantity: '5' }],
      async () => {
        throw new Error('Shop allocations cannot exceed the purchase-order quantity.')
      }
    ),
    /cannot exceed the purchase-order quantity/
  )
})

test('PO allocation routes remain restricted to Purchasing Officer with purchase_orders.view', () => {
  const poUser = {
    accessScope: { associationId: 1 },
    roleCodes: ['PURCHASING_OFFICER'],
    permissionCodes: ['purchase_orders.view'],
  }
  assert.equal(canAccessLive(poUser, '/orders'), true)
  assert.equal(canAccessLive(poUser, '/allocations'), true)
  assert.equal(canAccessLive({ ...poUser, permissionCodes: [] }, '/allocations'), false)
  assert.equal(canAccessLive({ ...poUser, roleCodes: ['ASSOCIATION_ADMIN'] }, '/allocations'), false)
  assert.equal(canAccessLive({ ...poUser, roleCodes: ['FINANCE_OFFICER'] }, '/allocations'), false)
})

test('ProcurementLiveWorkspace wires Add Shop Allocation form with issue gating and refresh', () => {
  assert.match(workspaceSource, /addPurchaseOrderAllocations\(detail\.id,\s*\[form\]\)/)
  assert.match(workspaceSource, /canManageOrders\s*&&\s*detail\.status === 'DRAFT'/)
  assert.match(workspaceSource, /Math\.round\(Number\(row\.allocated_quantity\) \* 1000\)/)
})
