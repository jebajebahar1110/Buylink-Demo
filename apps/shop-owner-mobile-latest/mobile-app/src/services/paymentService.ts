import { ApiClient } from './apiClient';
import { parseCents } from './financialAmounts';
import type {
  BackendShopLiability,
  BackendShopPaymentTransaction,
  ShopAdvance,
  ShopFinancialSummary,
  SubmitAdvancePaymentInput,
  SubmitShopPaymentInput,
  UiPayment,
} from '../types/payments';

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function mapStatusToUi(verificationStatus: string): UiPayment['status'] {
  switch (String(verificationStatus || '').toUpperCase()) {
    case 'VERIFIED':
      return 'Received';
    case 'PENDING':
      return 'Pending';
    case 'REJECTED':
      return 'Failed';
    default:
      return 'Pending';
  }
}

export const PaymentService = {
  async getFinancialSummary(): Promise<ShopFinancialSummary> {
    const response = await ApiClient.get<ShopFinancialSummary>('/payments/my-shop/financial-summary');
    const data = response?.data;
    if (
      !data ||
      data.currency !== 'LKR' ||
      !data.liability ||
      !data.payment_guidance ||
      !data.pending ||
      !data.gross_pending ||
      !data.reversal_evidence ||
      !['available', 'unavailable'].includes(data.pending.status) ||
      !['available', 'unavailable'].includes(data.gross_pending.status)
    ) {
      throw new Error('Invalid shop financial summary.');
    }
    if (data.liability.status === 'unavailable') {
      if (
        data.liability.total !== null ||
        data.liability.paid !== null ||
        data.liability.outstanding !== null
      ) {
        throw new Error('Invalid shop financial summary.');
      }
    } else if (data.liability.status === 'available') {
      if (
        parseCents(data.liability.total) === null ||
        parseCents(data.liability.paid) === null ||
        parseCents(data.liability.outstanding) === null
      ) {
        throw new Error('Invalid shop financial summary.');
      }
    } else {
      throw new Error('Invalid shop financial summary.');
    }
    if (data.payment_guidance.status === 'unavailable') {
      if (data.payment_guidance.amount !== null) {
        throw new Error('Invalid shop financial summary.');
      }
    } else if (data.payment_guidance.status === 'available') {
      if (parseCents(data.payment_guidance.amount) === null) {
        throw new Error('Invalid shop financial summary.');
      }
    } else {
      throw new Error('Invalid shop financial summary.');
    }
    const validatePendingRows = (rows: { shop_po_liability_id: string; amount: string }[] | null) => {
      if (!Array.isArray(rows) || rows.some(
        row => !row || !/^[1-9]\d*$/.test(row.shop_po_liability_id) || parseCents(row.amount) === null
      )) throw new Error('Invalid shop financial summary.');
      const ids = rows.map(row => row.shop_po_liability_id);
      if (new Set(ids).size !== ids.length) throw new Error('Invalid shop financial summary.');
    };
    if (data.pending.status === 'unavailable') {
      if (data.pending.by_liability !== null) throw new Error('Invalid shop financial summary.');
    } else {
      validatePendingRows(data.pending.by_liability);
    }
    if (data.gross_pending.status === 'unavailable') {
      if (data.gross_pending.by_liability !== null) throw new Error('Invalid shop financial summary.');
    } else {
      validatePendingRows(data.gross_pending.by_liability);
    }
    if (data.reversal_evidence.status === 'unavailable') {
      if (data.reversal_evidence.entries !== null) throw new Error('Invalid shop financial summary.');
    } else if (data.reversal_evidence.status !== 'available' || !Array.isArray(data.reversal_evidence.entries) ||
        data.reversal_evidence.entries.some(row => !row ||
          ![row.reversal_id, row.shop_payment_transaction_id, row.shop_payment_allocation_id, row.shop_po_liability_id]
            .every(id => typeof id === 'string' && /^[1-9]\d*$/.test(id)) ||
          parseCents(row.original_allocation_amount) === null || parseCents(row.reversal_amount) === null)) {
      throw new Error('Invalid shop financial summary.');
    }
    return data;
  },

  async getAdvances(limit: number, offset: number): Promise<ShopAdvance[]> {
    const response = await ApiClient.get<ShopAdvance[]>(`/payments/my-shop/advances?limit=${limit}&offset=${offset}`);
    if (!Array.isArray(response.data)) throw new Error('Invalid shop advances response.');
    return response.data;
  },

  async submitAdvancePayment(input: SubmitAdvancePaymentInput) {
    const response = await ApiClient.post<{ id: string | number }>('/payments/my-shop/advances', input);
    if (!response.data?.id) throw new Error('Advance payment submission could not be confirmed.');
    return response.data;
  },

  async getObligations(): Promise<BackendShopLiability[]> {
    const response = await ApiClient.get<BackendShopLiability[]>(
      '/payments/my-shop/obligations'
    );
    if (!Array.isArray(response?.data)) throw new Error('Invalid shop obligations response.');
    if (response.data.length >= 50) throw new Error('Shop obligations are unavailable because the result may be incomplete.');
    if (response.data.some(row => !row || parseCents(row.total_liability) === null ||
      parseCents(row.total_paid_amount) === null || parseCents(row.outstanding_amount) === null)) {
      throw new Error('Invalid shop obligation amount.');
    }
    return response.data;
  },

  async getPayments(query?: { limit?: number; offset?: number }): Promise<BackendShopPaymentTransaction[]> {
    let url = '/payments/my-shop';
    const params: string[] = [];
    if (query?.limit !== undefined) params.push(`limit=${query.limit}`);
    if (query?.offset !== undefined) params.push(`offset=${query.offset}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    const response = await ApiClient.get<BackendShopPaymentTransaction[]>(url);
    if (!Array.isArray(response?.data)) throw new Error('Invalid shop payments response.');
    if (!query && response.data.length >= 50) throw new Error('Shop payments are unavailable because the result may be incomplete.');
    return response.data;
  },

  async getPaymentDetail(paymentId: number | string): Promise<BackendShopPaymentTransaction> {
    const response = await ApiClient.get<BackendShopPaymentTransaction>(
      `/payments/${paymentId}/my-shop-details`
    );
    if (!response.data) throw new Error('Payment transaction detail not found.');
    return response.data;
  },

  async submitShopPayment(input: SubmitShopPaymentInput): Promise<{
    id: string;
    transaction_number: string;
    payment_amount: string;
    verification_status: string;
  }> {
    const response = await ApiClient.post<{
      id: string;
      transaction_number: string;
      payment_amount: string;
      verification_status: string;
    }>('/payments/my-shop', input);
    if (!response.data) throw new Error('Failed to submit shop payment.');
    return response.data;
  },

  adaptPaymentToUi(backend: BackendShopPaymentTransaction, orderIdPrefix = 'PO'): UiPayment {
    const text = String(backend.payment_amount ?? '');
    if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(text)) {
      throw new Error('Payment amount is unavailable or invalid.');
    }
    const [whole, fraction = ''] = text.split('.');
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('Payment amount is unavailable or invalid.');
    }
    const rawAmount = Number(cents) / 100;
    const canonical = `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`;
    if (rawAmount.toFixed(2) !== canonical) {
      throw new Error('Payment amount is unavailable or invalid.');
    }
    const poId = backend.purchase_order_id;
    const purchaseOrderIds = backend.purchase_order_ids ?? (poId != null ? [poId] : []);
    return {
      id: String(backend.id),
      orderId: poId ? `${orderIdPrefix}-${poId}` : '',
      purchaseOrderIds: purchaseOrderIds.map(String),
      date: formatDate(backend.payment_date),
      amount: `LKR ${rawAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      method: backend.payment_method || 'Bank Transfer',
      reference: backend.payment_reference || backend.transaction_number,
      status: mapStatusToUi(backend.verification_status),
      rawAmount,
      transactionNumber: backend.transaction_number,
      verifiedAt: backend.verified_at ? formatDate(backend.verified_at) : null,
    };
  },
};
