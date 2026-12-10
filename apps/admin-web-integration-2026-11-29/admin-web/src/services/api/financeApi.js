import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

const REJECTION_CODES = new Set([
  'INCORRECT_DETAILS',
  'QUANTITY_MISMATCH',
  'INVALID_REFERENCE',
  'DOCUMENT_REQUIRED',
])

const PAYMENT_METHODS = new Set(['BANK_TRANSFER', 'CHEQUE', 'CASH'])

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
    throw new ApiError('Invalid finance response.')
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

function decimalAmount(value, label = 'amount') {
  const raw = String(value ?? '').trim()

  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
    throw new Error(`Enter a valid positive ${label} (up to 2 decimal places).`)
  }

  return raw
}

export async function getShopAdvances(params = {}, requestFn = request) {
  const query = new URLSearchParams()

  if (params?.limit !== undefined && params?.limit !== null && params?.limit !== '') {
    query.set('limit', String(params.limit))
  }

  if (params?.offset !== undefined && params?.offset !== null && params?.offset !== '') {
    query.set('offset', String(params.offset))
  }

  if (params?.status !== undefined && params?.status !== null && String(params.status).trim() !== '') {
    query.set('status', String(params.status).trim().toUpperCase())
  }

  const qs = query.toString()
  const data = await requestFn(`/finance/shop-advances${qs ? `?${qs}` : ''}`)

  if (!data || !Array.isArray(data.items) || !data.pagination || typeof data.pagination !== 'object') {
    throw new Error('Invalid shop advance records returned by the backend.')
  }

  return data
}

export async function getFinanceDeliveryHandoffs(requestFn = request) {
  const rows = await requestFn('/finance/delivery-handoffs')

  if (!Array.isArray(rows)) {
    throw new Error('Invalid delivery handoff records returned by the backend.')
  }

  return rows
}

export async function getFinancePayments(kind, offset = 0, requestFn = request) {
  if (kind !== 'supplier' && kind !== 'shop') throw new Error('Invalid payment directory.')
  const data = await requestFn(`/finance/${kind}-payments?limit=50&offset=${offset}`)
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.pagination?.total)) {
    throw new Error('Invalid payment records returned by the backend.')
  }
  return data
}

export async function getPoInvoices(purchaseOrderId, requestFn = request) {
  const orderId = positiveId(purchaseOrderId, 'purchase order')
  const rows = await requestFn(`/finance/purchase-orders/${orderId}/invoices`)

  if (!Array.isArray(rows)) {
    throw new Error('Invalid supplier invoice records returned by the backend.')
  }

  return rows
}

export async function getPoReconciliations(purchaseOrderId, requestFn = request) {
  const orderId = positiveId(purchaseOrderId, 'purchase order')
  const rows = await requestFn(`/finance/purchase-orders/${orderId}/reconciliations`)

  if (!Array.isArray(rows)) {
    throw new Error('Invalid reconciliation records returned by the backend.')
  }

  return rows
}

export function getInvoiceComparison(purchaseOrderId, invoiceId, requestFn = request) {
  const orderId = positiveId(purchaseOrderId, 'purchase order')
  const invId = positiveId(invoiceId, 'supplier invoice')

  return requestFn(`/finance/purchase-orders/${orderId}/invoices/${invId}/comparison`)
}

export function reviewSupplierInvoice(invoiceId, form, requestFn = request) {
  const id = positiveId(invoiceId, 'supplier invoice')
  const decision = String(form?.decision ?? '').trim()

  if (!['VERIFY', 'REJECT'].includes(decision)) {
    throw new Error('Select VERIFY or REJECT.')
  }

  if (decision === 'VERIFY') {
    return requestFn(`/finance/supplier-invoices/${id}/review`, {
      method: 'POST',
      body: { decision: 'VERIFY' },
    })
  }

  const reasonCode = String(form?.reasonCode ?? '').trim()
  if (!REJECTION_CODES.has(reasonCode)) {
    throw new Error('Select a valid rejection reason code.')
  }

  return requestFn(`/finance/supplier-invoices/${id}/review`, {
    method: 'POST',
    body: { decision: 'REJECT', reason_code: reasonCode },
  })
}

export function recordSupplierPayment(form, requestFn = request) {
  const paymentNumber = String(form?.paymentNumber ?? '').trim()
  const paymentMethod = String(form?.paymentMethod ?? '').trim()
  const paymentDate = String(form?.paymentDate ?? '').trim()
  const paymentAmount = decimalAmount(form?.paymentAmount, 'payment amount')
  const supplierOrgId = positiveId(form?.supplierOrganizationId, 'supplier organization')

  if (!/^[A-Za-z0-9-]{1,60}$/.test(paymentNumber)) {
    throw new Error('Enter a valid payment reference number.')
  }

  if (!PAYMENT_METHODS.has(paymentMethod)) {
    throw new Error('Select a valid payment method.')
  }

  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(paymentDate)) {
    throw new Error('Enter payment date as YYYY-MM-DD.')
  }

  const allocations = Array.isArray(form?.allocations) ? form.allocations : []
  if (!allocations.length) {
    throw new Error('At least one invoice allocation is required.')
  }

  const mappedAllocations = allocations.map(item => ({
    supplier_invoice_id: positiveId(item?.supplierInvoiceId, 'supplier invoice'),
    allocated_amount: decimalAmount(item?.allocatedAmount, 'allocated amount'),
  }))

  return requestFn('/finance/supplier-payments', {
    method: 'POST',
    body: {
      payment_number: paymentNumber,
      payment_method: paymentMethod,
      payment_amount: paymentAmount,
      payment_date: paymentDate,
      supplier_organization_id: supplierOrgId,
      allocations: mappedAllocations,
    },
  })
}

export function verifySupplierPayment(paymentId, form, requestFn = request) {
  const id = positiveId(paymentId, 'supplier payment')
  const paymentNumber = String(form?.paymentNumber ?? '').trim()
  const paymentAmount = decimalAmount(form?.paymentAmount, 'payment amount')

  if (!paymentNumber) {
    throw new Error('Payment reference number is required.')
  }

  if (form?.evidenceReviewed !== true) {
    throw new Error('Confirm that payment evidence has been reviewed.')
  }

  return requestFn(`/finance/supplier-payments/${id}/verify`, {
    method: 'POST',
    body: {
      evidence_reviewed: true,
      payment_number: paymentNumber,
      payment_amount: paymentAmount,
    },
  })
}

export function publishSupplierPayment(paymentId, requestFn = request) {
  const id = positiveId(paymentId, 'supplier payment')

  return requestFn(`/finance/supplier-payments/${id}/publication`, {
    method: 'POST',
  })
}

export async function calculateShopLiabilities(purchaseOrderId, requestFn = request) {
  const orderId = positiveId(purchaseOrderId, 'purchase order')
  const rows = await requestFn(`/finance/purchase-orders/${orderId}/shop-liabilities/calculate`, {
    method: 'POST',
  })

  if (!Array.isArray(rows)) {
    throw new Error('Invalid shop liability records returned by the backend.')
  }

  return rows
}

export function verifyShopPayment(paymentId, form, requestFn = request) {
  const id = positiveId(paymentId, 'shop payment')
  const decision = String(form?.decision ?? '').trim()
  const remarks = form?.remarks != null ? String(form.remarks).trim() : ''

  if (!['VERIFY', 'REJECT'].includes(decision)) {
    throw new Error('Select VERIFY or REJECT.')
  }

  if (remarks.length > 2000) {
    throw new Error('Remarks must not exceed 2000 characters.')
  }

  const body = { decision }
  if (remarks) body.remarks = remarks

  return requestFn(`/finance/shop-payments/${id}/verify`, {
    method: 'POST',
    body,
  })
}

export function verifyShopAdvancePayment(paymentId, form, requestFn = request) {
  const id = positiveId(paymentId, 'shop advance payment')
  const decision = String(form?.decision ?? '').trim()
  const remarks = form?.verification_remarks != null ? String(form.verification_remarks).trim() : ''

  if (!['VERIFIED', 'REJECTED'].includes(decision)) {
    throw new Error('Select VERIFIED or REJECTED.')
  }

  if (decision === 'REJECTED' && !remarks) {
    throw new Error('Verification remarks are required when rejecting an advance payment.')
  }

  if (remarks.length > 2000) {
    throw new Error('Verification remarks must not exceed 2000 characters.')
  }

  const body = { decision }
  if (remarks) body.verification_remarks = remarks

  return requestFn(`/finance/shop-advance-payments/${id}/verify`, {
    method: 'POST',
    body,
  })
}

export function escalateOverdueShopAdvances(requestFn = request) {
  return requestFn('/finance/shop-advances/escalate-overdue', {
    method: 'POST',
    body: {},
  })
}

export async function getExcessShopAdvances(requestFn = request) {
  const data = await requestFn('/finance/shop-advances/excess')
  if (!data || !Array.isArray(data.items)) {
    throw new Error('Invalid excess shop advance records returned by the backend.')
  }
  return data
}

export function createShopAdvanceExcessRequest(advanceId, form, requestFn = request) {
  const id = positiveId(advanceId, 'shop advance')
  const resolutionType = String(form?.resolution_type ?? '').trim()
  const idempotencyKey = String(form?.idempotency_key ?? '').trim()
  if (!['NEXT_PO_ADJUSTMENT', 'REFUND'].includes(resolutionType)) {
    throw new Error('Select NEXT_PO_ADJUSTMENT or REFUND.')
  }
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(idempotencyKey)) {
    throw new Error('Provide a valid idempotency key (8-100 characters).')
  }
  const body = { resolution_type: resolutionType, idempotency_key: idempotencyKey }
  if (form?.remarks != null && String(form.remarks).trim()) {
    body.remarks = String(form.remarks).trim()
  }
  return requestFn(`/finance/shop-advances/${id}/excess-requests`, { method: 'POST', body })
}

export function recordCommitteeExcessReview(requestId, form, requestFn = request) {
  const id = positiveId(requestId, 'excess advance request')
  const recommendation = String(form?.recommendation ?? '').trim()
  const comment = String(form?.comment ?? '').trim()
  if (!['RECOMMEND_APPROVE', 'RECOMMEND_REJECT', 'COMMENT'].includes(recommendation)) {
    throw new Error('Select a valid committee recommendation.')
  }
  if (!comment) {
    throw new Error('Committee comment is required.')
  }
  return requestFn(`/finance/shop-advance-requests/${id}/committee-review`, {
    method: 'POST',
    body: { recommendation, comment },
  })
}

export function decideShopAdvanceExcessRequest(requestId, form, requestFn = request) {
  const id = positiveId(requestId, 'excess advance request')
  const decision = String(form?.decision ?? '').trim()
  const remarks = form?.approval_remarks != null ? String(form.approval_remarks).trim() : ''
  if (!['APPROVE', 'REJECT'].includes(decision)) {
    throw new Error('Select APPROVE or REJECT.')
  }
  if (decision === 'REJECT' && !remarks) {
    throw new Error('Approval remarks are required when rejecting.')
  }
  const body = { decision }
  if (remarks) body.approval_remarks = remarks
  return requestFn(`/finance/shop-advance-requests/${id}/decide`, { method: 'POST', body })
}

export function applyShopAdvanceAdjustment(requestId, targetPurchaseOrderId, requestFn = request) {
  const id = positiveId(requestId, 'excess advance request')
  const poId = positiveId(targetPurchaseOrderId, 'target purchase order')
  return requestFn(`/finance/shop-advance-requests/${id}/apply-adjustment`, {
    method: 'POST',
    body: { target_purchase_order_id: poId },
  })
}

export function executeShopAdvanceRefund(requestId, form, requestFn = request) {
  const id = positiveId(requestId, 'excess advance request')
  const method = String(form?.refund_method ?? '').trim()
  const ref = String(form?.refund_reference_number ?? '').trim()
  const date = String(form?.refund_date ?? '').trim()
  const proof = String(form?.proof_reference ?? '').trim()
  if (!['CASH', 'BANK_TRANSFER'].includes(method)) {
    throw new Error('Select CASH or BANK_TRANSFER.')
  }
  if (!ref || !date || !proof) {
    throw new Error('Refund reference, date, and proof reference are required.')
  }
  const body = {
    refund_method: method,
    refund_reference_number: ref,
    refund_date: date,
    proof_reference: proof,
  }
  if (method === 'CASH') {
    const name = String(form?.recipient_name ?? '').trim()
    const rid = String(form?.recipient_identification ?? '').trim()
    if (!name || !rid) {
      throw new Error('Recipient name and identification are required for CASH refunds.')
    }
    body.recipient_name = name
    body.recipient_identification = rid
  }
  if (form?.proof_notes != null && String(form.proof_notes).trim()) {
    body.proof_notes = String(form.proof_notes).trim()
  }
  return requestFn(`/finance/shop-advance-requests/${id}/execute-refund`, { method: 'POST', body })
}

export function verifyShopAdvanceRefund(refundId, form, requestFn = request) {
  const id = positiveId(refundId, 'shop advance refund')
  const decision = String(form?.decision ?? '').trim()
  const remarks = form?.verification_remarks != null ? String(form.verification_remarks).trim() : ''
  if (!['VERIFIED', 'REJECTED'].includes(decision)) {
    throw new Error('Select VERIFIED or REJECTED.')
  }
  if (decision === 'REJECTED' && !remarks) {
    throw new Error('Verification remarks are required when rejecting.')
  }
  const body = { decision }
  if (remarks) body.verification_remarks = remarks
  return requestFn(`/finance/shop-advance-refunds/${id}/verify`, { method: 'POST', body })
}

function clarificationPath(invoiceId, clarificationId) {
  const path = '/finance/supplier-invoices/' + positiveId(invoiceId, 'invoice') + '/clarifications'
  return clarificationId == null ? path : path + '/' + positiveId(clarificationId, 'clarification')
}

export async function getInvoiceClarifications(invoiceId, options = {}, requestFn = request) {
  const rows = await requestFn(clarificationPath(invoiceId), options)
  if (!Array.isArray(rows) || rows.some(row => String(row.invoice_id) !== String(invoiceId) ||
    !/^[1-9]\d{0,19}$/.test(String(row.id)) || !Array.isArray(row.lines) || !Array.isArray(row.actions))) {
    throw new ApiError('Invalid clarification list.')
  }
  return rows
}

export function createInvoiceClarification(invoiceId, lines, key, requestFn = request) {
  return requestFn(clarificationPath(invoiceId), {
    method: 'POST', headers: { 'Idempotency-Key': key }, body: { lines },
  })
}

export function sendInvoiceClarification(invoiceId, clarificationId, requestFn = request) {
  return requestFn(clarificationPath(invoiceId, clarificationId) + '/send', { method: 'POST', body: {} })
}

export function resolveInvoiceClarification(invoiceId, clarificationId, body, key, requestFn = request) {
  return requestFn(clarificationPath(invoiceId, clarificationId) + '/resolution', {
    method: 'POST', headers: { 'Idempotency-Key': key }, body,
  })
}

export function processOverdueClarification(invoiceId, clarificationId, requestFn = request) {
  return requestFn(clarificationPath(invoiceId, clarificationId) + '/overdue', { method: 'POST', body: {} })
}


export function clarificationDecimalCents(value) {
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(String(value).trim())
  if (!match) throw new Error('Enter a positive LKR amount with at most two decimal places.')
  const amount = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
  return amount
}

export function clarificationCents(value) {
  const amount = clarificationDecimalCents(value)
  if (amount <= 0n) throw new Error('Enter a positive clarification amount.')
  return String(amount)
}

