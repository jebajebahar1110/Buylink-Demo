import { apiRequest, ApiError } from './apiClient.js';
import { quotationLineCents, roundQuotationLineAmount } from './quotationDraft.js';

const id = value => {
  if (!/^[1-9]\d*$/.test(String(value))) throw new ApiError('Invalid record identifier.');
  return String(value);
};
const list = value => {
  if (!Array.isArray(value)) throw new ApiError('Invalid list response.');
  return value;
};
const same = (a,b) => id(a) === id(b);
export function mapInvitation(row, organizationId) {
  if (!same(row.supplier_organization_id, organizationId) || !same(row.rfq_id,row.rfq?.id)) throw new ApiError('Unexpected invitation scope.');
  const rfq = row.rfq;
  const products = list(rfq.items).map(item => ({ id:id(item.id), productId:id(item.product_id), name:item.product?.product_name ?? `Item ${item.id}`, quantity:item.requested_quantity, unit:item.unit?.unit_code ?? item.unit?.unit_name ?? '—', remarks:item.remarks }));
  return { id:rfq.rfq_number ?? id(rfq.id), databaseId:id(rfq.id), invitationId:id(row.id), requestedBy:'Association Purchasing', items:rfq.title ?? '', requiredDate:null, deadline:rfq.quotation_deadline, responseDeadline:row.response_deadline, invitedAt:row.invited_at, status:rfq.status, invitationStatus:row.status, notes:rfq.description ?? '', invitationRemarks:row.remarks, products };
}
export function mapQuotation(row, requests = []) {
  const rfqId = row.invitation?.rfq?.id;
  const request = requests.find(r => String(r.invitationId) === String(row.invitation_id));
  if (request && rfqId != null && !same(request.databaseId,rfqId)) throw new ApiError('Unexpected quotation RFQ.');
  const products = list(row.items).map(item => {
    const match = request?.products.find(p => p.id === id(item.rfq_item_id));
    return { id:id(item.id), rfqItemId:id(item.rfq_item_id), name:match?.name ?? `RFQ item ${id(item.rfq_item_id)}`, unit:match?.unit ?? '—', quantity:item.offered_quantity, unitPrice:item.unit_price, currency:item.currency_code, deliveryDays:item.estimated_delivery_days, remarks:item.remarks };
  });
  const totals = {};
  const centTotals = new Map();
  for (const p of products) {
    if (!/^[A-Z]{3}$/.test(p.currency) || p.quantity == null || p.unitPrice == null || !Number.isFinite(Number(p.quantity) * Number(p.unitPrice))) {
      throw new ApiError('Invalid quotation amount.');
    }
    const cents = quotationLineCents(p.quantity, p.unitPrice);
    if (cents !== null && centTotals.get(p.currency) !== null) {
      centTotals.set(p.currency, (centTotals.get(p.currency) ?? 0n) + cents);
      totals[p.currency] = Number(centTotals.get(p.currency)) / 100;
    } else {
      centTotals.set(p.currency, null);
      totals[p.currency] = Math.round(((totals[p.currency] ?? 0) + roundQuotationLineAmount(p.quantity, p.unitPrice)) * 100) / 100;
    }
  }
  return { id:row.quotation_number ?? id(row.id), databaseId:id(row.id), invitationId:id(row.invitation_id), requestId:row.invitation?.rfq?.rfq_number ?? request?.id ?? '—', status:row.status, revision:row.revision_number, current:row.is_current, version:row.draft_version, revisionReason:row.revision_reason, submittedAt:row.submitted_at, validUntil:row.valid_until, products, totals };
}
export async function listRfqs(options, organizationId) {
  return list(await apiRequest('/supplier/rfqs', options)).map(row => mapInvitation(row, organizationId));
}
export async function getRfq(rfqId, options, organizationId) {
  const row = mapInvitation(await apiRequest(`/supplier/rfqs/${id(rfqId)}`, options), organizationId);
  if (!same(row.databaseId,rfqId)) throw new ApiError('Unexpected RFQ response.');
  return row;
}
export async function listQuotations(options, requests, organizationId) {
  return list(await apiRequest('/supplier/quotations', options)).map(row => {
    if (!same(row.invitation?.supplier_organization_id, organizationId) || !same(row.invitation_id,row.invitation?.id)) throw new ApiError('Unexpected quotation scope.');
    return mapQuotation(row, requests);
  });
}
export async function listVersions(quote, options, requests) {
  return list(await apiRequest(`/supplier/quotations/${id(quote.databaseId)}/versions`, options)).map(row => {
    if (!same(row.invitation_id,quote.invitationId)) throw new ApiError('Unexpected quotation version scope.');
    return mapQuotation(row, requests);
  });
}
export function isQuotationWindowOpen(request, now = Date.now()) {
  const deadline = Date.parse(request?.responseDeadline);
  return request?.status === 'OPEN' && Number.isFinite(deadline) && deadline > now;
}
