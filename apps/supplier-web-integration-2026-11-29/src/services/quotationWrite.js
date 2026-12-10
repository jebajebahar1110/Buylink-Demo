import { apiRequest, ApiError } from './apiClient.js';
import { mapQuotation, listQuotations } from './rfqService.js';
import { previewQuotationItems, createQuotationDraft } from './quotationDraft.js';

function recordId(value) {
  if (!/^[1-9]\d*$/.test(String(value))) throw new ApiError('Invalid quotation identifier.');
  return String(value);
}
function decimalText(value, whole, scale) {
  const pattern = '^(\\d{1,' + whole + '})(?:\\.(\\d{1,' + scale + '}))?$';
  const match = new RegExp(pattern).exec(String(value).trim());
  if (!match) throw new ApiError('Invalid quotation decimal precision.');
  return BigInt(match[1]).toString() + '.' + (match[2] || '').padEnd(scale, '0');
}
export function buildDraftPayload(request, draft) {
  const items = previewQuotationItems(request.products, draft);
  const ids = items.map(item => recordId(item.rfq_item_id));
  if (new Set(ids).size !== ids.length) throw new ApiError('Duplicate RFQ item.');
  const valid = draft.validUntil;
  if (valid !== '' && valid != null && (typeof valid !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valid) || !Number.isFinite(Date.parse(valid)) || new Date(valid).toISOString().slice(0,10) !== valid)) throw new ApiError('Invalid validity date.');
  return { invitation_id: recordId(request.invitationId), items: items.map(item => ({ ...item,
    offered_quantity: decimalText(draft.offeredQuantities[item.rfq_item_id], 9, 3), unit_price: decimalText(draft.prices[item.rfq_item_id], 13, 2) })), ...(valid ? { valid_until: valid } : {}) };
}
export function validateWriteResponse(row, request, status, expectedId) {
  // The inspected backend returns quotation + items, without the invitation join.
  if (!row || recordId(row.invitation_id) !== recordId(request.invitationId) || row.status !== status || (status === 'DRAFT' ? !/^[a-f0-9]{64}$/.test(row.draft_version ?? '') : row.is_current !== true) || !Array.isArray(row.items) || !row.items.length || (expectedId != null && recordId(row.id) !== recordId(expectedId))) throw new ApiError('Unexpected quotation write response.');
  const quote = mapQuotation(row, [request]);
  const allowed = new Set(request.products.map(p => recordId(p.id)));
  if (quote.products.some(p => !allowed.has(p.rfqItemId))) throw new ApiError('Unexpected quotation item.');
  return quote;
}
export async function saveQuotationDraft(request, draft, options, expectedRevision = 1, version) {
  const body = { ...buildDraftPayload(request, draft), ...(version ? { draft_version: version } : {}) };
  const row = await apiRequest('/supplier/quotations', { ...options, method:'POST', body });
  const quote = validateWriteResponse(row, request, 'DRAFT');
  if (Number(quote.revision) !== expectedRevision) throw new ApiError('Unexpected quotation version. Reload before retrying.');
  return verifySavedLines(quote, body);
}

export function verifySavedLines(quote, body) {
  if (body.valid_until && String(quote.validUntil ?? '').slice(0,10) !== body.valid_until) throw new ApiError('Saved validity date differs from request. Reload before retrying.');
  const actual = new Map(quote.products.map(p => [p.rfqItemId,p]));
  if (actual.size !== body.items.length || quote.products.length !== body.items.length || body.items.some(line => {
    const p = actual.get(String(line.rfq_item_id));
    return !p || Number(p.quantity) !== Number(line.offered_quantity) || Number(p.unitPrice) !== Number(line.unit_price) || p.currency !== 'LKR' || (p.deliveryDays == null ? null : Number(p.deliveryDays)) !== line.estimated_delivery_days || (p.remarks ?? '').trim() !== (line.remarks ?? '').trim();
  })) throw new ApiError('Saved quotation items differ from request. Reload before retrying.');
  return quote;
}
export async function submitQuotation(request, saved, options) {
  if (saved.status !== 'DRAFT' || !saved.version || recordId(saved.invitationId) !== recordId(request.invitationId)) throw new ApiError('Only the current saved draft may be submitted.');
  const row = await apiRequest(`/supplier/quotations/${recordId(saved.databaseId)}/submit`, { ...options, method:'POST', body:{ draft_version: saved.version } });
  return validateWriteResponse(row, request, 'SUBMITTED', saved.databaseId);
}
export function restoreQuotationDraft(request, quote, status = 'DRAFT') {
  if (quote.status !== status || ![1, 2].includes(Number(quote.revision)) || (status === 'DRAFT' ? !quote.version : quote.current !== true) || quote.invitationId !== request.invitationId || quote.products.length !== request.products.length || quote.products.some(p => p.currency !== 'LKR')) throw new ApiError('Existing draft cannot be edited safely in this form.');
  const draft = createQuotationDraft(request.products);
  for (const item of request.products) {
    const p = quote.products.find(p => p.rfqItemId === item.id);
    if (!p) throw new ApiError('Existing draft item missing.');
    draft.prices[item.id] = String(p.unitPrice);
    draft.offeredQuantities[item.id] = String(p.quantity);
    draft.deliveryDays[item.id] = p.deliveryDays == null ? '' : String(p.deliveryDays);
    draft.itemRemarks[item.id] = p.remarks ?? '';
  }
  draft.validUntil = quote.validUntil ? String(quote.validUntil).slice(0,10) : '';
  buildDraftPayload(request,draft);
  return draft;
}

// Per-form coordinator: lock before the first await, retain confirmed draft ID,
// reconcile a possibly committed submission before allowing an explicit retry.
export function createQuotationWriter() {
  let busy = false, saved = null, attempted = false, reloadRequired = false;
  return {
    get saved() { return saved; },
    get busy() { return busy; },
    get attempted() { return attempted; },
    get reloadRequired() { return reloadRequired; },
    reset() { if (busy) throw new ApiError('Quotation operation in progress.'); saved = null; attempted = false; reloadRequired = false; },
    async run({request,draft,options,organizationId,submit = false,onSaved = () => {},saveDraft = saveQuotationDraft,beforeWrite}) {
      if (busy) throw new ApiError('Quotation operation already in progress.');
      if (reloadRequired) throw new ApiError('Reload quotations before attempting another write.');
      if (saved?.status === 'SUBMITTED') throw new ApiError('Quotation already submitted.');
      busy = true;
      try {
        if (attempted) {
          if (!submit) throw new ApiError('Resolve submission status before editing.');
          const quotes = await listQuotations(options,[request],organizationId);
          const current = quotes.find(q => q.databaseId === saved.databaseId && q.invitationId === request.invitationId);
          if (!current || current.databaseId !== saved.databaseId) throw new ApiError('Cannot confirm saved quotation status. Reload required.');
          if (current.status === 'SUBMITTED') { saved = current; return current; }
          if (current.status !== 'DRAFT') throw new ApiError('Quotation is no longer a draft.');
          // Do not submit a draft modified elsewhere since this form saved it.
          const fingerprint = q => JSON.stringify([q.validUntil, q.products.map(p => [p.rfqItemId, Number(p.quantity), Number(p.unitPrice), p.currency, p.deliveryDays == null ? null : Number(p.deliveryDays), p.remarks ?? '']).sort((a,b) => a[0].localeCompare(b[0]))]);
          if (current.version !== saved.version || fingerprint(current) !== fingerprint(saved)) throw new ApiError('Saved draft changed. Reload required.');
          saved = current;
        }
        if (!saved) {
          if (beforeWrite) await beforeWrite();
          try { saved = await saveDraft(request,draft,options); }
          catch (error) {
            reloadRequired = !error.status || error.status < 300 || error.status === 408 || error.status === 409 || error.status >= 500;
            throw error;
          }
          onSaved(saved);
        }
        if (!submit) return saved;
        if (beforeWrite) await beforeWrite();
        if (options.signal?.aborted) throw new ApiError('Quotation operation cancelled.');
        attempted = true;
        const confirmed = await submitQuotation(request,saved,options);
        saved = confirmed;
        return confirmed;
      } finally { busy = false; }
    },
  };
}
