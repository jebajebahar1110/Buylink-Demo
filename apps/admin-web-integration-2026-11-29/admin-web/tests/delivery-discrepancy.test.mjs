import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  getDiscrepancies,
  resolveDiscrepancy,
  getDeliveryNotifications,
  downloadDeliveryProof,
  getReceiptItems,
  approveReceiptItemForInvoice,
} from '../src/services/api/deliveryApi.js'
import { canAccessLive } from '../src/utils/liveAccess.js'

const workspaceSource = readFileSync(
  new URL('../src/pages/purchasing/DeliveryLiveWorkspace.jsx', import.meta.url),
  'utf8'
)

test('getDiscrepancies calls GET /purchasing/delivery-discrepancies and validates array response', async () => {
  const calls = []
  const sample = [{ discrepancy_id: 11, discrepancy_type: 'SHORTAGE', status: 'OPEN' }]
  const rows = await getDiscrepancies(async path => {
    calls.push(path)
    return sample
  })
  assert.deepEqual(calls, ['/purchasing/delivery-discrepancies'])
  assert.deepEqual(rows, sample)

  await assert.rejects(
    () => getDiscrepancies(async () => ({ items: [] })),
    /Invalid discrepancy records/
  )
})

test('resolveDiscrepancy sends verified POST payload and enforces outcome and description rules', async () => {
  const calls = []
  const result = await resolveDiscrepancy(
    11,
    { outcome: 'SUPPLIER_DEDUCTION_RECOMMENDED', description: 'Shortage confirmed by shop receipt.' },
    async (path, options) => {
      calls.push([path, options])
      return { id: 90, operational_decision: 'SUPPLIER_DEDUCTION_RECOMMENDED' }
    }
  )

  assert.equal(result.id, 90)
  assert.deepEqual(calls, [[
    '/purchasing/delivery-discrepancies/11/resolution',
    {
      method: 'POST',
      body: {
        outcome: 'SUPPLIER_DEDUCTION_RECOMMENDED',
        description: 'Shortage confirmed by shop receipt.',
      },
    },
  ]])

  assert.throws(
    () => resolveDiscrepancy(0, { outcome: 'SHORTAGE_ACCEPTED', description: 'Valid' }, async () => ({})),
    /Select a valid discrepancy/
  )
  assert.throws(
    () => resolveDiscrepancy(11, { outcome: 'AUTO_REFUND', description: 'Valid' }, async () => ({})),
    /valid discrepancy resolution outcome/
  )
  assert.throws(
    () => resolveDiscrepancy(11, { outcome: 'SHORTAGE_ACCEPTED', description: '   ' }, async () => ({})),
    /Resolution description is required/
  )
})

test('resolveDiscrepancy propagates backend errors', async () => {
  await assert.rejects(
    () => resolveDiscrepancy(
      11,
      { outcome: 'REPLACEMENT_REQUIRED', description: 'Replace damaged items' },
      async () => {
        throw new Error('Delivery discrepancy is no longer open.')
      }
    ),
    /no longer open/
  )
})

test('getDeliveryNotifications calls GET /purchasing/delivery-notifications', async () => {
  const calls = []
  const rows = await getDeliveryNotifications(async path => {
    calls.push(path)
    return [{ id: 1, title: 'Delivery discrepancy reported', source: { delivery_batch_id: 44 } }]
  })
  assert.deepEqual(calls, ['/purchasing/delivery-notifications'])
  assert.equal(rows.length, 1)
})

test('downloadDeliveryProof validates batch ID and session token', async () => {
  await assert.rejects(
    () => downloadDeliveryProof('abc', async () => ({})),
    /Select a valid delivery batch/
  )

  const originalStorage = globalThis.sessionStorage
  globalThis.sessionStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  }
  try {
    await assert.rejects(
      () => downloadDeliveryProof(44, async () => ({})),
      /Session expired/
    )
  } finally {
    globalThis.sessionStorage = originalStorage
  }
})

test('liveAccess restricts /discrepancies and /deliveries to authorized Purchasing Officers', () => {
  const poBase = {
    accessScope: { associationId: 1 },
    roleCodes: ['PURCHASING_OFFICER'],
    permissionCodes: ['discrepancies.view', 'discrepancies.review', 'supplier_delivery_proof.read'],
  }

  assert.equal(canAccessLive(poBase, '/discrepancies'), true)
  assert.equal(canAccessLive(poBase, '/deliveries'), true)
  assert.equal(canAccessLive({ ...poBase, permissionCodes: ['discrepancies.view'] }, '/deliveries'), false)
  assert.equal(canAccessLive({ ...poBase, permissionCodes: [] }, '/discrepancies'), false)

  for (const role of ['ASSOCIATION_ADMIN', 'FINANCE_OFFICER', 'ASSOCIATION_COMMITTEE']) {
    assert.equal(canAccessLive({ ...poBase, roleCodes: [role] }, '/discrepancies'), false)
    assert.equal(canAccessLive({ ...poBase, roleCodes: [role] }, '/deliveries'), false)
  }
})

test('DeliveryLiveWorkspace handles loading, error/retry, duplicate protection, and open-only resolution', () => {
  assert.match(workspaceSource, /Loading delivery records/)
  assert.match(workspaceSource, /Retry/)
  assert.match(workspaceSource, /pending\.current/)
  assert.match(workspaceSource, /selectedDiscrepancy\.status === 'OPEN'/)
  assert.match(workspaceSource, /Shop receipt confirmation is performed exclusively by Shop Owners/)
})

test('approveReceiptItemForInvoice sends empty POST to /purchasing/receipt-items/:id/invoice-approval', async () => {
  const calls = []
  const result = await approveReceiptItemForInvoice(55, async (path, options) => {
    calls.push([path, options])
    return { receipt_item_id: '55', approved_quantity: '4.000' }
  })

  assert.equal(result.receipt_item_id, '55')
  assert.deepEqual(calls, [['/purchasing/receipt-items/55/invoice-approval', { method: 'POST' }]])

  assert.throws(() => approveReceiptItemForInvoice(0, async () => ({})), /Select a valid receipt item/)
  assert.throws(() => approveReceiptItemForInvoice('bad', async () => ({})), /Select a valid receipt item/)

  await assert.rejects(
    () => approveReceiptItemForInvoice(55, async () => {
      throw new Error('No accepted receipt quantity to approve.')
    }),
    /No accepted receipt quantity to approve/
  )
})

test('liveAccess allows /deliveries for Purchasing Officer with supplier_invoice_eligibility.approve only', () => {
  const approver = {
    accessScope: { associationId: 1 },
    roleCodes: ['PURCHASING_OFFICER'],
    permissionCodes: ['supplier_invoice_eligibility.approve'],
  }
  assert.equal(canAccessLive(approver, '/deliveries'), true)
  assert.equal(canAccessLive({ ...approver, roleCodes: ['ASSOCIATION_ADMIN'] }, '/deliveries'), false)
  assert.equal(canAccessLive({ ...approver, roleCodes: ['FINANCE_OFFICER'] }, '/deliveries'), false)
  assert.equal(canAccessLive({ ...approver, permissionCodes: [] }, '/deliveries'), false)
})

test('DeliveryLiveWorkspace gates receipt approval by quantity_accepted > 0 and permission', () => {
  assert.match(workspaceSource, /supplier_invoice_eligibility\.approve/)
  assert.match(workspaceSource, /Number\(selectedDiscrepancy\.quantity_accepted\) > 0/)
  assert.match(workspaceSource, /approveReceiptItemForInvoice\(selectedDiscrepancy\.shop_receipt_item_id\)/)
})

test('getReceiptItems calls GET /purchasing/receipt-items with filters and validates pagination shape', async () => {
  const calls = []
  const response = await getReceiptItems(
    { page: 2, limit: 20, purchaseOrderId: 71, approvalStatus: 'PENDING_APPROVAL', search: 'Rice' },
    async path => {
      calls.push(path)
      return {
        items: [{ receipt_item_id: '101', approval_status: 'PENDING_APPROVAL' }],
        pagination: { page: 2, limit: 20, total: 1, totalPages: 2 },
      }
    }
  )

  assert.equal(response.items.length, 1)
  assert.deepEqual(calls, [
    '/purchasing/receipt-items?page=2&limit=20&purchase_order_id=71&approval_status=PENDING_APPROVAL&search=Rice',
  ])

  await assert.rejects(
    () => getReceiptItems({}, async () => ({ items: [] })),
    /Invalid receipt item records/
  )
})

test('DeliveryLiveWorkspace renders Receipt Invoice Approval Queue and protects already-approved items', () => {
  assert.match(workspaceSource, /Receipt Invoice Approval Queue/)
  assert.match(workspaceSource, /getReceiptItems\(/)
  assert.match(workspaceSource, /selectedReceipt\.approval_status === 'APPROVED'/)
  assert.match(workspaceSource, /approveReceiptItemForInvoice\(selectedReceipt\.receipt_item_id\)/)
})

test('approval must confirm the selected item and positive quantity', async () => {
  for (const response of [undefined, { receipt_item_id: '56', approved_quantity: '4.000' },
    { receipt_item_id: '55', approved_quantity: '0.000' },
    { receipt_item_id: '55', approved_quantity: '4.0001' }]) {
    await assert.rejects(approveReceiptItemForInvoice('55', async () => response), /could not be confirmed/)
  }
  const expected = { receipt_item_id: '9007199254740993', approved_quantity: '0.001' }
  assert.equal(await approveReceiptItemForInvoice(expected.receipt_item_id, async () => expected), expected)
})

test('DeliveryLiveWorkspace supports inline proof preview, PO receipt filter, isolated loading, and discrepancy status filter', () => {
  assert.match(workspaceSource, /Promise\.allSettled/)
  assert.match(workspaceSource, /Proof of Delivery Preview &amp; Download/)
  assert.match(workspaceSource, /URL\.revokeObjectURL/)
  assert.match(workspaceSource, /purchaseOrderId: receiptPoId/)
  assert.match(workspaceSource, /Discrepancy Status/)
  assert.match(workspaceSource, /selectedDiscrepancy\.status !== 'OPEN'/)
  assert.match(workspaceSource, /handleUnauthorized/)
})
