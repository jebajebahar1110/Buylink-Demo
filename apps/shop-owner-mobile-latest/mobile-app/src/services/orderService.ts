import { ApiClient } from './apiClient';
import type {
  BackendPurchaseOrder,
  BackendDeliveryBatchItem,
  BackendDeliveryDetail,
  BackendShopReceipt,
  ReceiptConfirmationInput,
  ReceiptCorrectionInput,
  UiOrder,
  UiDelivery,
} from '../types/orders';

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

function finiteDecimal(value: unknown, scale: number): number {
  const text = String(value ?? '');
  return new RegExp(`^\\d{1,13}(?:\\.\\d{1,${scale}})?$`).test(text) ? Number(text) : NaN;
}

export const OrderService = {
  async getShopPurchaseOrders(query?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<BackendPurchaseOrder[]> {
    let url = '/purchase-orders/my-shop';
    const params: string[] = [];
    if (query?.status) params.push(`status=${encodeURIComponent(query.status)}`);
    if (query?.limit !== undefined) params.push(`limit=${query.limit}`);
    if (query?.offset !== undefined) params.push(`offset=${query.offset}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    const response = await ApiClient.get<BackendPurchaseOrder[]>(url);
    return response.data || [];
  },

  async getShopPurchaseOrderDetail(purchaseOrderId: number | string): Promise<BackendPurchaseOrder> {
    const response = await ApiClient.get<BackendPurchaseOrder>(
      `/purchase-orders/${purchaseOrderId}/my-allocation`
    );
    if (!response.data) throw new Error('Purchase order details not found.');
    return response.data;
  },

  async getShopDeliveries(): Promise<BackendDeliveryBatchItem[]> {
    const response = await ApiClient.get<BackendDeliveryBatchItem[]>(
      '/deliveries/my-shop'
    );
    return response.data || [];
  },

  async getShopDeliveryDetails(deliveryId: number | string): Promise<BackendDeliveryDetail> {
    const response = await ApiClient.get<BackendDeliveryDetail>(
      `/deliveries/${deliveryId}/my-shop-details`
    );
    if (!response.data) throw new Error('Delivery details not found.');
    return response.data;
  },

  async getDeliveryConfirmations(deliveryId: number | string): Promise<BackendShopReceipt[]> {
    const response = await ApiClient.get<BackendShopReceipt[]>(
      `/deliveries/${deliveryId}/confirmations`
    );
    return response.data || [];
  },

  async confirmDelivery(
    deliveryId: number | string,
    input: ReceiptConfirmationInput
  ): Promise<BackendShopReceipt> {
    const response = await ApiClient.post<BackendShopReceipt>(
      `/deliveries/${deliveryId}/confirmations`,
      input
    );
    if (!response.data) throw new Error('Failed to record delivery receipt.');
    return response.data;
  },

  async submitCorrection(
    receiptItemId: number | string,
    input: ReceiptCorrectionInput
  ): Promise<any> {
    const toQuantityString = (val: string | number): string => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error('Invalid correction quantity.');
      }
      return num.toFixed(3);
    };

    const payload: ReceiptCorrectionInput = {
      corrected_accepted_quantity: toQuantityString(input.corrected_accepted_quantity),
      corrected_rejected_quantity: toQuantityString(input.corrected_rejected_quantity),
      correction_reason: input.correction_reason,
    };

    const response = await ApiClient.post<{ success: boolean; data: any }>(
      `/shop/receipt-items/${receiptItemId}/corrections`,
      payload
    );
    return response.data;
  },

  async getReceiptItemCorrections(receiptItemId: number | string): Promise<any[]> {
    const response = await ApiClient.get<any[]>(
      `/shop/receipt-items/${receiptItemId}/corrections`
    );
    return response.data || [];
  },

  adaptOrderToUi(backend: BackendPurchaseOrder): UiOrder {
    const id = String(backend.id);
    const orderNumber = backend.po_number || `PO-${backend.id}`;
    const date = formatDate(backend.issued_at || backend.created_at);
    const supplierName =
      backend.supplierOrganization?.organization_name ||
      backend.supplier?.organization_name ||
      'Supplier Unavailable';
    const cycleLabel = backend.rfq?.purchasing_cycle_id
      ? `Cycle #${backend.rfq.purchasing_cycle_id}`
      : 'Cycle Unavailable';

    const nestedAllocations = (backend.items || []).flatMap(item =>
      (item.allocations || []).map(alloc => ({
        id: alloc.id,
        productName: item.product?.product_name || `PO Item #${item.id}`,
        unitCode: item.unit?.abbreviation || item.unit?.unit_code || 'units',
        allocatedQuantity: finiteDecimal(alloc.allocated_quantity, 3),
        unitPrice: finiteDecimal(alloc.unit_price, 2),
        goodsValue: /^\d{1,13}(?:\.\d{1,2})?$/.test(String(alloc.allocated_goods_value ?? '')) ? Number(alloc.allocated_goods_value) : null,
      }))
    );

    const flatAllocations = (backend.allocations || []).map(alloc => ({
      id: alloc.id,
      productName: alloc.item?.product?.product_name || `PO Item #${alloc.po_item_id}`,
      unitCode: alloc.item?.unit?.abbreviation || alloc.item?.unit?.unit_code || 'units',
      allocatedQuantity: finiteDecimal(alloc.allocated_quantity, 3),
      unitPrice: finiteDecimal(alloc.unit_price, 2),
      goodsValue: /^\d{1,13}(?:\.\d{1,2})?$/.test(String(alloc.allocated_goods_value ?? '')) ? Number(alloc.allocated_goods_value) : null,
    }));

    const merged = nestedAllocations.length > 0 ? nestedAllocations : flatAllocations;
    const totalText = String(backend.total_amount ?? '');
    const total = /^\d{1,13}(?:\.\d{1,2})?$/.test(totalText) && Number.isFinite(Number(totalText))
      ? Number(totalText) : null;
    const allocations = merged.map(({ id: allocId, productName, unitCode, allocatedQuantity, unitPrice, goodsValue }) => ({
      id: allocId,
      productName,
      unitCode,
      allocatedQuantity,
      unitPrice,
      goodsValue,
    }));
    const itemsCount = allocations.length || (backend.items ? backend.items.length : 0);

    return {
      id,
      orderNumber,
      date,
      expectedDeliveryDate: backend.expected_delivery_date ?? null,
      itemsCount,
      total,
      status: backend.status,
      supplierName,
      cycleLabel,
      deliveryStatus: backend.status === 'DELIVERED' ? 'Delivered' : 'Pending Delivery',
      acknowledgementStatus: backend.acknowledgement?.response_status || null,
      acknowledgementAt: backend.acknowledgement?.responded_at || null,
      allocations,
      backendOrder: backend,
    };
  },

  groupDeliveryItemsByBatch(items: BackendDeliveryBatchItem[]): UiDelivery[] {
    const batchMap = new Map<number, { batch: any; items: BackendDeliveryBatchItem[] }>();

    for (const item of items) {
      const batchId = item.delivery_batch_id;
      if (!batchMap.has(batchId)) {
        batchMap.set(batchId, {
          batch: item.deliveryBatch || {
            id: batchId,
            batch_number: item.batch_number,
            status: 'DISPATCHED',
            dispatched_at: null,
          },
          items: [],
        });
      }
      batchMap.get(batchId)!.items.push(item);
    }

    const result: UiDelivery[] = [];
    for (const [batchId, group] of batchMap.entries()) {
      const purchaseOrderId = group.batch.deliverySchedule?.purchase_order_id ?? null;
      const orderId = purchaseOrderId !== null ? `PO-${purchaseOrderId}` : `PO-${batchId}`;
      const isConfirmed =
        group.items.length > 0 &&
        group.items.every(
          it =>
            it.batch_item_status === 'RECEIPT_CONFIRMED' ||
            it.batch_item_status === 'DISCREPANCY_REPORTED'
        );
      const hasDiscrepancy = group.items.some(
        it => it.batch_item_status === 'DISCREPANCY_REPORTED'
      );
      const status = hasDiscrepancy
        ? 'Discrepancy Reported'
        : isConfirmed
          ? 'Confirmed'
          : (group.batch.status || 'DISPATCHED');

      result.push({
        id: String(batchId),
        deliveryNumber: `DEL-${batchId}`,
        orderId,
        purchaseOrderId,
        date: formatDate(group.batch.dispatched_at),
        status,
        isConfirmed,
        itemsCount: group.items.length,
        batchNumber: group.batch.batch_number || 1,
        items: group.items.map(it => ({
          id: it.id,
          batchItemId: it.id,
          poAllocationId: it.po_allocation_id,
          productName: `Allocation #${it.po_allocation_id}`,
          quantityDispatched: Number(it.quantity_dispatched) || 0,
          batchItemStatus: it.batch_item_status,
        })),
      });
    }

    return result;
  },
};
