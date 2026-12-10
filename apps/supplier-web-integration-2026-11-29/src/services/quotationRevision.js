import { apiRequest, ApiError } from './apiClient.js';
import { buildDraftPayload, validateWriteResponse, verifySavedLines } from './quotationWrite.js';

export async function saveQuotationRevision(request, draft, original, reason, options) {
  const id = String(original.databaseId);
  if (!/^[1-9]\d*$/.test(id) || !original.current || original.status !== 'SUBMITTED' ||
      Number(original.revision) !== 1 || original.invitationId !== request.invitationId) {
    throw new ApiError('Only the current initial submitted quotation can be revised.', 400);
  }
  if (!reason.trim()) throw new ApiError('A revision reason is required.', 400);
  const { invitation_id: invitationId, ...body } = buildDraftPayload(request, draft);
  if (invitationId !== original.invitationId) throw new ApiError('Quotation invitation mismatch.', 400);
  const row = await apiRequest('/supplier/quotations/' + id + '/revise', {
    ...options, method: 'POST', body: { ...body, revision_reason: reason.trim() },
  });
  const quote = validateWriteResponse(row, request, 'DRAFT');
  if (quote.databaseId === id || Number(quote.revision) !== 2 || quote.revisionReason !== reason.trim()) {
    throw new ApiError('Unexpected revision response. Reload before retrying.');
  }
  return verifySavedLines(quote, body);
}
