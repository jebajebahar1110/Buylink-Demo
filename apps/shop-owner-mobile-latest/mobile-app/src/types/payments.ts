export interface ShopFinancialSummary {
  currency: 'LKR';
  liability: { status: 'available' | 'unavailable'; reason: string | null; total: string | null; paid: string | null; outstanding: string | null };
  pending: { status: 'available' | 'unavailable'; reason: string | null;
    by_liability: { shop_po_liability_id: string; amount: string }[] | null };
  gross_pending: { status: 'available' | 'unavailable';
    by_liability: { shop_po_liability_id: string; amount: string }[] | null };
  reversal_evidence: { status: 'available' | 'unavailable'; entries: {
    reversal_id: string; shop_payment_transaction_id: string; shop_payment_allocation_id: string;
    shop_po_liability_id: string; original_allocation_amount: string; reversal_amount: string;
  }[] | null };
  payment_guidance: { status: 'available' | 'unavailable'; reason: string | null; amount: string | null };
}

export interface BackendShopLiability {
  id: number;
  shop_id: number;
  purchase_order_id: number;
  allocated_goods_value: string | number;
  allocated_transport_amount: string | number;
  other_charges: string | number;
  total_liability: string | number;
  verified_advance_amount: string | number;
  total_paid_amount: string | number;
  outstanding_amount: string | number;
  status: string;
  last_calculated_at: string;
}

export interface BackendShopPaymentTransaction {
  id: number;
  purchase_order_id?: string | number | null;
  purchase_order_ids?: (string | number)[];
  allocations?: {
    shop_po_liability_id: string | number;
    allocated_amount: string | number;
  }[];
  shop_id: number;
  transaction_number: string;
  payment_amount: string | number;
  payment_method: string;
  payment_reference: string;
  payment_date: string;
  verification_status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verified_at: string | null;
}

export interface SubmitShopPaymentInput {
  transaction_number: string;
  payment_amount: string;
  payment_method: 'BANK_TRANSFER' | 'CHEQUE' | 'CASH';
  payment_reference?: string;
  payment_date: string;
  remarks?: string;
  allocations: {
    shop_po_liability_id: string;
    allocated_amount: string;
  }[];
}

export interface ShopAdvance {
  id: string | number;
  purchase_order_id: string | number;
  required_advance_amount: string;
  outstanding_advance_amount: string;
  status: string;
}

export interface SubmitAdvancePaymentInput {
  shop_advance_id: string;
  payment_reference_number: string;
  payment_method: 'BANK_TRANSFER' | 'CASH';
  evidence_reference: string;
  payment_amount: string;
  payment_date: string;
}

/**
 * UI-compatible Payment shape for PaymentInformationScreen and PaymentHistoryScreen
 */
export interface UiPayment {
  id: string;
  orderId: string;
  purchaseOrderIds: string[];
  date: string;
  amount: string;
  method: string;
  reference: string;
  status: 'Received' | 'Pending' | 'Failed';
  rawAmount: number;
  transactionNumber?: string;
  verifiedAt?: string | null;
}
