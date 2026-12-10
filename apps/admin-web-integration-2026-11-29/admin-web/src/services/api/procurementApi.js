import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

async function request(path, options = {}) {
  const token = getToken()

  if (!token) {
    throw new ApiError('Session expired.', 401)
  }

  const response = await apiRequest(path, {
    ...options,
    token,
  })

  if (response?.success !== true) {
    throw new ApiError('Invalid procurement response.')
  }

  return response.data
}

function id(value) {
  const number = Number(value)

  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error('Select a valid record.')
  }

  return number
}

async function list(path) {
  const records = await request(path)

  if (!Array.isArray(records)) {
    throw new Error('Invalid records returned by the backend.')
  }

  return records
}

export function getRfqs() {
  return list('/rfqs')
}

export function getRfq(rfqId) {
  return request(`/rfqs/${id(rfqId)}`)
}

export function createRfq(form) {
  const title = String(form.title || '').trim()
  const deadline = new Date(form.deadline)

  if (!title || title.length > 180) {
    throw new Error('Enter a valid RFQ title.')
  }

  if (!Number.isFinite(deadline.getTime()) ||
      deadline <= new Date()) {
    throw new Error('Quotation deadline must be in the future.')
  }

  const supplierIds = [
    ...new Set(form.supplierIds.map(id)),
  ]

  if (!supplierIds.length) {
    throw new Error('Select at least one supplier.')
  }

  return request('/rfqs', {
    method: 'POST',
    body: {
      purchasing_cycle_id: id(form.cycleId),
      consolidation_run_id: id(form.runId),
      title,
      description: form.description?.trim() || null,
      quotation_deadline: deadline.toISOString(),
      supplier_organization_ids: supplierIds,
    },
  })
}

export function issueRfq(rfqId) {
  return request(`/rfqs/${id(rfqId)}/issue`, {
    method: 'POST',
  })
}

export function getQuotations(rfqId) {
  return list(`/rfqs/${id(rfqId)}/quotations`)
}

export function selectQuotation(rfqId, quotationId, justification) {
  const reason = String(justification || '').trim()

  if (!reason) {
    throw new Error('Supplier selection justification is required.')
  }

  return request(`/rfqs/${id(rfqId)}/decision`, {
    method: 'POST',
    body: {
      selected_quotation_id: id(quotationId),
      justification: reason,
    },
  })
}

export function getPurchaseOrders() {
  return list('/purchase-orders')
}

export function getPurchaseOrder(orderId) {
  return request(`/purchase-orders/${id(orderId)}`)
}

export function createPurchaseOrder(form) {
  return request('/purchase-orders', {
    method: 'POST',
    body: {
      rfq_id: id(form.rfqId),
      expected_delivery_date: form.deliveryDate || null,
      remarks: form.remarks?.trim() || null,
    },
  })
}

export function issuePurchaseOrder(orderId) {
  return request(`/purchase-orders/${id(orderId)}/issue`, {
    method: 'POST',
  })
}

export function addPurchaseOrderAllocations(
  orderId,
  allocations,
  requestFn = request
) {
  if (!Array.isArray(allocations) || !allocations.length) {
    throw new Error('At least one allocation entry is required.')
  }

  const payload = allocations.map(entry => {
    const rawQty = String(entry?.allocatedQuantity ?? '').trim()

    if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(rawQty) || Number(rawQty) <= 0) {
      throw new Error(
        'Allocated quantity must be a positive decimal with up to 3 decimal places.'
      )
    }

    return {
      po_item_id: id(entry.poItemId),
      consolidation_allocation_id: id(entry.consolidationAllocationId),
      allocated_quantity: rawQty,
    }
  })

  const sourceIds = payload.map(item => item.consolidation_allocation_id)
  if (new Set(sourceIds).size !== sourceIds.length) {
    throw new Error('Duplicate consolidation allocation IDs are not allowed.')
  }

  return requestFn(`/purchase-orders/${id(orderId)}/allocations`, {
    method: 'POST',
    body: { allocations: payload },
  })
}