export interface BackendPoAllocation {
  id: number;
  po_item_id: number;
  shop_id: number;
  allocated_quantity: string | number;
  unit_price?: string | number;
  allocated_goods_value?: string | number;
  status: 'ACTIVE' | 'CANCELLED';
  item?: BackendPoItem;
}

export interface BackendPoItem {
  id: number;
  purchase_order_id: number;
  product_id: number;
  quantity?: string | number;
  unit_price: string | number;
  total_price?: string | number;
  product?: {
    id: number;
    product_code: string;
    product_name: string;
  };
  unit?: {
    id: number;
    unit_code: string;
    unit_name: string;
    abbreviation?: string;
  };
  allocations?: BackendPoAllocation[];
}

export interface BackendPurchaseOrder {
  id: number;
  po_number: string;
  supplier_organization_id: number;
  rfq_id: number;
  status: 'DRAFT' | 'ISSUED' | 'ACKNOWLEDGED' | 'DELIVERED' | 'CANCELLED';
  total_amount?: string | number;
  expected_delivery_date?: string | null;
  remarks?: string | null;
  issued_at: string | null;
  created_at: string;
  acknowledgement?: {
    id: number;
    response_type: string;
    response_status: string;
    response_remarks?: string | null;
    responded_at: string | null;
  } | null;
  rfq?: {
    id: number;
    rfq_number: string;
    title: string;
    purchasing_cycle_id: number;
  };
  supplierOrganization?: {
    id: number;
    supplier_code: string;
    organization_name: string;
    status: string;
  };
  supplier?: {
    id: number;
    organization_name: string;
  };
  items?: BackendPoItem[];
  allocations?: BackendPoAllocation[];
}

export interface BackendDeliveryBatchItem {
  id: number;
  delivery_batch_id: number;
  po_allocation_id: number;
  batch_number: number;
  quantity_dispatched: string | number;
  quantity_delivered?: string | number;
  batch_item_status?: string;
  purchaseOrderAllocation?: {
    id: number;
    shop_id: number;
    allocated_quantity?: string | number;
  };
  deliveryBatch?: {
    id: number;
    batch_number: number;
    status: string;
    dispatched_at: string | null;
    deliverySchedule?: {
      id: number;
      purchase_order_id: number;
    };
  };
}

export interface BackendDeliveryDetail {
  batch: {
    id: number;
    batch_number: number;
    status: string;
    dispatched_at: string | null;
    deliverySchedule?: {
      id: number;
      purchase_order_id: number;
    };
  };
  items: BackendDeliveryBatchItem[];
}

export interface BackendShopReceiptItem {
  id: number;
  shop_receipt_id: number;
  delivery_batch_item_id: number;
  po_allocation_id: number;
  quantity_expected: string | number;
  quantity_delivered: string | number;
  quantity_accepted: string | number;
  quantity_rejected: string | number;
  quantity_damaged: string | number;
  quantity_missing: string | number;
}

export interface BackendShopReceipt {
  id: number;
  delivery_batch_id: number;
  shop_id: number;
  received_at: string;
  created_at: string;
  items?: BackendShopReceiptItem[];
}

export interface ReceiptConfirmationInput {
  shop_id: number;
  items: Array<{
    delivery_batch_item_id: number;
    quantity_accepted: number;
    quantity_rejected?: number;
    quantity_damaged?: number;
  }>;
}

export interface ReceiptCorrectionInput {
  corrected_accepted_quantity: string;
  corrected_rejected_quantity: string;
  correction_reason: string;
}

/**
 * UI-compatible Order shape for MyPurchaseOrdersScreen and PurchaseOrderDetailsScreen
 */
export interface UiOrder {
  id: string;
  orderNumber: string;
  date: string;
  expectedDeliveryDate?: string | null;
  itemsCount: number;
  total: number | null;
  status: string;
  supplierName: string;
  cycleLabel: string;
  deliveryStatus: string;
  acknowledgementStatus?: string | null;
  acknowledgementAt?: string | null;
  allocations: {
    id: number;
    productName: string;
    unitCode?: string;
    allocatedQuantity: number;
    unitPrice: number;
    goodsValue: number | null;
  }[];
  backendOrder: BackendPurchaseOrder;
}

/**
 * UI-compatible Delivery shape for MyDeliveriesScreen and DeliveryDetailsScreen
 */
export interface UiDelivery {
  id: string;
  deliveryNumber: string;
  orderId: string;
  purchaseOrderId: number | null;
  date: string;
  status: string;
  isConfirmed: boolean;
  itemsCount: number;
  batchNumber: number;
  items: {
    id: number;
    batchItemId: number;
    poAllocationId: number;
    productName: string;
    quantityDispatched: number;
    batchItemStatus?: string;
  }[];
}
