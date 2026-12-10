import { ApiClient } from './apiClient';
import type {
  BackendPurchasingCycle,
  BackendPurchaseRequest,
  BackendRequestHistory,
  BackendChangeRequest,
  BackendConsolidationRun,
  UiCycle,
  UiPurchaseRequest,
} from '../types/purchasing';

function formatDate(dateStr: string): string {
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

function mapStatusToUi(status: string): UiPurchaseRequest['status'] {
  switch (String(status || '').toUpperCase()) {
    case 'DRAFT':
      return 'Draft';
    case 'SUBMITTED':
      return 'Submitted';
    case 'UNDER_REVIEW':
      return 'Under Review';
    case 'APPROVED':
      return 'Approved';
    case 'ACCEPTED':
      return 'Accepted';
    case 'REJECTED':
      return 'Rejected';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return 'Submitted';
  }
}

export type NextCycleItem = { product_id: number; product_name: string; requested_quantity: number };
export type NextCycleDemand = {
  id: number;
  status: 'PENDING' | 'SCHEDULED' | 'CYCLE_OPENED' | 'SUBMITTED' | 'CYCLE_CLOSED';
  purchasing_cycle_id: number | null;
  request_open_at?: string;
  items: NextCycleItem[];
};

export function isCycleOpen(cycle: BackendPurchasingCycle, now = Date.now()): boolean {
  return cycle.status === 'OPEN' && now >= Date.parse(cycle.request_open_at) &&
    now <= Date.parse(cycle.request_close_at);
}

export const PurchasingService = {
  async getNextCycleDemand(): Promise<NextCycleDemand[]> {
    const response = await ApiClient.get<NextCycleDemand[]>('/purchasing/next-cycle-demands/mine');
    return response.data || [];
  },

  async submitNextCycleDemand(items: Omit<NextCycleItem, 'product_name'>[]) {
    await ApiClient.post('/purchasing/next-cycle-demands', { items });
  },
  async getCycles(status?: string): Promise<BackendPurchasingCycle[]> {
    let url = '/purchasing/cycles';
    if (status) {
      url += `?status=${encodeURIComponent(status)}`;
    }
    const response = await ApiClient.get<BackendPurchasingCycle[]>(url);
    return response.data || [];
  },

  async getCycleDetails(cycleId: number): Promise<BackendPurchasingCycle> {
    const response = await ApiClient.get<BackendPurchasingCycle>(
      `/purchasing/cycles/${cycleId}`
    );
    if (!response.data) throw new Error('Purchasing cycle not found.');
    return response.data;
  },

  async getCycleRequests(cycleId: number): Promise<BackendPurchaseRequest[]> {
    const response = await ApiClient.get<BackendPurchaseRequest[]>(
      `/purchasing/cycles/${cycleId}/requests`
    );
    return response.data || [];
  },

  async createDraftRequest(
    cycleId: number,
    shopId: number,
    remarks?: string
  ): Promise<BackendPurchaseRequest> {
    const response = await ApiClient.post<BackendPurchaseRequest>(
      `/purchasing/cycles/${cycleId}/requests`,
      { shop_id: shopId, ...(remarks?.trim() ? { remarks: remarks.trim() } : {}) }
    );
    if (!response.data) throw new Error('Failed to create draft request.');
    return response.data;
  },

  async replaceRequestItems(
    requestId: number,
    items: Array<{ product_id: number; requested_quantity: number; remarks?: string }>,
    remarks?: string
  ): Promise<BackendPurchaseRequest> {
    const response = await ApiClient.put<BackendPurchaseRequest>(
      `/purchasing/requests/${requestId}/items`,
      { items, ...(remarks !== undefined ? { remarks: remarks.trim() || null } : {}) }
    );
    if (!response.data) throw new Error('Failed to update request items.');
    return response.data;
  },

  async getRequestDetails(requestId: number): Promise<BackendPurchaseRequest> {
    const response = await ApiClient.get<BackendPurchaseRequest>(
      `/purchasing/requests/${requestId}`
    );
    if (!response.data) throw new Error('Purchase request not found.');
    return response.data;
  },

  async getRequestChangeRequests(requestId: number): Promise<BackendChangeRequest[]> {
    const response = await ApiClient.get<BackendChangeRequest[]>(
      `/purchasing/requests/${requestId}/change-requests`
    );
    return response.data || [];
  },

  async submitChangeRequest(
    requestId: number,
    input: {
      change_reason: string;
      items: Array<{
        action_type: 'ADD' | 'UPDATE' | 'REMOVE';
        request_item_id?: number;
        product_id?: number;
        requested_quantity?: number;
        remarks?: string;
      }>;
    }
  ): Promise<BackendChangeRequest> {
    const response = await ApiClient.post<BackendChangeRequest>(
      `/purchasing/requests/${requestId}/change-requests`,
      input
    );
    if (!response.data) throw new Error('Failed to submit change request.');
    return response.data;
  },

  async submitRequest(requestId: number): Promise<BackendPurchaseRequest> {
    const response = await ApiClient.post<BackendPurchaseRequest>(
      `/purchasing/requests/${requestId}/submit`,
      {}
    );
    if (!response.data) throw new Error('Failed to submit purchase request.');
    return response.data;
  },

  async cancelRequest(requestId: number): Promise<BackendPurchaseRequest> {
    const response = await ApiClient.post<BackendPurchaseRequest>(
      `/purchasing/requests/${requestId}/cancel`,
      {}
    );
    if (!response.data) throw new Error('Failed to cancel purchase request.');
    return response.data;
  },

  async getRequestHistory(requestId: number): Promise<BackendRequestHistory[]> {
    const response = await ApiClient.get<BackendRequestHistory[]>(
      `/purchasing/requests/${requestId}/history`
    );
    return response.data || [];
  },

  async getCycleConsolidation(cycleId: number): Promise<BackendConsolidationRun[]> {
    const response = await ApiClient.get<BackendConsolidationRun[]>(
      `/purchasing/cycles/${cycleId}/consolidation`
    );
    return response.data || [];
  },

  adaptCycleToUi(backend: BackendPurchasingCycle): UiCycle {
    const startDate = formatDate(backend.request_open_at);
    const endDate = formatDate(backend.request_close_at);
    const fullDate = `${startDate} - ${endDate}`;
    const active = isCycleOpen(backend);

    return {
      id: backend.id,
      name: backend.cycle_name || backend.cycle_code,
      startDate,
      endDate,
      fullDate,
      active,
      status: backend.status,
      areaName: backend.area?.area_name,
      backendCycle: backend,
    };
  },

  adaptRequestToUi(backend: BackendPurchaseRequest, cycleName?: string): UiPurchaseRequest {
    const items = (backend.items || []).map(item => {
      const rawQuantity = item.requested_quantity;
      const quantity = typeof rawQuantity === 'string' || typeof rawQuantity === 'number'
        ? Number(rawQuantity) : NaN;
      if ((typeof rawQuantity === 'string' && rawQuantity.trim() === '') ||
          !Number.isFinite(quantity) || quantity <= 0) {
        throw new Error('Request quantity is unavailable or invalid.');
      }
      return ({
      id: item.id,
      productId: item.product_id,
      name: item.product?.product_name || `Product #${item.product_id}`,
      price: 0,
      quantity,
      approvedQuantity: item.approved_quantity != null ? Number(item.approved_quantity) : null,
      itemStatus: item.item_status,
      remarks: item.remarks ?? null,
      image: '📦',
      unitCode: item.product?.unit?.abbreviation || item.product?.unit?.unit_code || 'units',
      });
    });

    return {
      id: backend.id,
      reference: `REQ-${backend.id}`,
      cycleId: backend.purchasing_cycle_id,
      cycleName,
      createdAt: formatDate(backend.submitted_at || backend.created_at || ''),
      status: mapStatusToUi(backend.status),
      backendStatus: backend.status,
      reviewedBy: backend.reviewed_by ?? null,
      lockedAt: backend.locked_at ?? null,
      notes: backend.remarks || backend.items?.find(i => i.remarks)?.remarks || '',
      items,
      changeRequests: backend.changeRequests || [],
    };
  },
};
