import { apiRequest, ApiError } from './api.js'
import { clearSession, getToken } from '../../utils/authSession.js'

const OUTCOMES = new Set([
  'REPLACEMENT_REQUIRED',
  'SHORTAGE_ACCEPTED',
  'SUPPLIER_DEDUCTION_RECOMMENDED',
])

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? 'http://localhost:5000/api/v1' : '')
).replace(/\/+$/, '')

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
    throw new ApiError('Invalid delivery response.')
  }

  return response.data
}

function positiveId(value, label = 'record') {
  const raw = String(value ?? '').trim()

  if (!/^[1-9]\d{0,19}$/.test(raw)) {
    throw new Error(`Select a valid ${label}.`)
  }

  return raw
}

export async function getDiscrepancies(requestFn = request) {
  const rows = await requestFn('/purchasing/delivery-discrepancies')

  if (!Array.isArray(rows)) {
    throw new Error('Invalid discrepancy records returned by the backend.')
  }

  return rows
}

export function resolveDiscrepancy(discrepancyId, form, requestFn = request) {
  const id = positiveId(discrepancyId, 'discrepancy')
  const outcome = String(form?.outcome ?? '').trim()
  const description = String(form?.description ?? '').trim()

  if (!OUTCOMES.has(outcome)) {
    throw new Error('Select a valid discrepancy resolution outcome.')
  }

  if (!description || description.length > 4000) {
    throw new Error('Resolution description is required and must not exceed 4000 characters.')
  }

  return requestFn(`/purchasing/delivery-discrepancies/${id}/resolution`, {
    method: 'POST',
    body: {
      outcome,
      description,
    },
  })
}

export async function getDeliveryNotifications(requestFn = request) {
  const rows = await requestFn('/purchasing/delivery-notifications')

  if (!Array.isArray(rows)) {
    throw new Error('Invalid delivery notification records returned by the backend.')
  }

  return rows
}

export async function getReceiptItems(params = {}, requestFn = request) {
  const query = new URLSearchParams()

  if (params.page != null && params.page !== '') {
    query.set('page', String(params.page))
  }
  if (params.limit != null && params.limit !== '') {
    query.set('limit', String(params.limit))
  }
  if (params.purchaseOrderId != null && String(params.purchaseOrderId).trim() !== '') {
    query.set('purchase_order_id', positiveId(params.purchaseOrderId, 'purchase order'))
  }
  if (params.shopId != null && String(params.shopId).trim() !== '') {
    query.set('shop_id', positiveId(params.shopId, 'shop'))
  }
  if (params.approvalStatus) {
    query.set('approval_status', String(params.approvalStatus))
  }
  if (params.search && String(params.search).trim() !== '') {
    query.set('search', String(params.search).trim())
  }

  const suffix = query.toString() ? `?${query}` : ''
  const data = await requestFn(`/purchasing/receipt-items${suffix}`)

  if (!data || !Array.isArray(data.items) || !data.pagination) {
    throw new Error('Invalid receipt item records returned by the backend.')
  }

  return data
}

export function approveReceiptItemForInvoice(receiptItemId, requestFn = request) {
  const id = positiveId(receiptItemId, 'receipt item')

  return requestFn(`/purchasing/receipt-items/${id}/invoice-approval`, {
    method: 'POST',
  }).then(data => {
    const quantity = String(data?.approved_quantity ?? '')
    if (String(data?.receipt_item_id ?? '') !== id ||
        !/^\d{1,9}(?:\.\d{1,3})?$/.test(quantity) || Number(quantity) <= 0) {
      throw new Error('Receipt approval could not be confirmed. Refresh before retrying.')
    }
    return data
  })
}

export async function downloadDeliveryProof(deliveryBatchId, fetchFn = fetch) {
  const id = positiveId(deliveryBatchId, 'delivery batch')
  const token = getToken()

  if (!token) {
    throw new ApiError('Session expired.', 401)
  }

  if (!API_BASE_URL) {
    throw new ApiError('Backend connection has not been configured.')
  }

  const response = await fetchFn(
    `${API_BASE_URL}/purchasing/deliveries/${id}/proof/download`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )

  if (response.status === 401 && getToken() === token) {
    clearSession()
    window.dispatchEvent(new Event('buylink:session-expired'))
  }

  if (!response.ok) {
    let message = `Unable to download proof (${response.status}).`
    try {
      const body = await response.json()
      if (body?.message) message = body.message
    } catch {
      // Ignore non-JSON error bodies on binary endpoint.
    }
    throw new ApiError(message, response.status)
  }

  const disposition = response.headers.get('content-disposition') || ''
  const match = /filename="?([^";]+)"?/i.exec(disposition)
  const filename = match?.[1] || `delivery-proof-${id}`
  const contentType = response.headers.get('content-type') || 'application/octet-stream'
  const blob = await response.blob()

  return { blob, filename, contentType }
}
