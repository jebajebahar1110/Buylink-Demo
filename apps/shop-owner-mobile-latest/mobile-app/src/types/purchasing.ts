import type { BackendProduct } from './catalogue';

export interface BackendCycleArea {
  id: number;
  area_code: string;
  area_name: string;
}

export interface BackendPurchasingCycle {
  id: number;
  area_id: number;
  cycle_code: string;
  cycle_name: string;
  description: string | null;
  request_open_at: string;
  request_close_at: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'CONSOLIDATED' | 'CANCELLED';
  created_by?: number;
  area?: BackendCycleArea;
  request_count?: number;
  consolidation_run_count?: number;
}

export interface BackendPurchaseRequestItem {
  id: number;
  purchase_request_id: number;
  product_id: number;
  requested_quantity: string | number;
  approved_quantity: number | null;
  item_status: string;
  remarks: string | null;
  created_at: string;
  updated_at: string;
  product?: {
    id: number;
    product_code: string;
    product_name: string;
    category_id?: number;
    unit_id?: number;
    unit?: {
      id: number;
      unit_code: string;
      unit_name: string;
      abbreviation?: string;
    };
  };
}

export interface BackendChangeRequestItem {
  id: number;
  change_request_id: number;
  request_item_id: number | null;
  product_id: number;
  action_type: 'ADD' | 'UPDATE' | 'REMOVE';
  previous_quantity: string | number | null;
  requested_quantity: string | number | null;
  remarks: string | null;
  product?: {
    id: number;
    product_code: string;
    product_name: string;
    unit?: {
      id: number;
      unit_code: string;
      unit_name: string;
      abbreviation?: string;
    };
  };
}

export interface BackendChangeRequest {
  id: number;
  purchase_request_id: number;
  change_reason: string;
  status: string;
  requested_at: string;
  reviewed_at: string | null;
  review_remarks: string | null;
  items?: BackendChangeRequestItem[];
}

export interface BackendPurchaseRequest {
  id: number;
  purchasing_cycle_id: number;
  shop_id: number;
  submitted_by?: number;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
  submitted_at: string | null;
  locked_at?: string | null;
  remarks?: string | null;
  created_at?: string;
  updated_at?: string;
  shop?: {
    id: number;
    shop_code: string;
    shop_name: string;
  };
  items?: BackendPurchaseRequestItem[];
  changeRequests?: BackendChangeRequest[];
}

export interface BackendRequestHistory {
  id: number;
  purchase_request_id: number;
  changed_by: number;
  action_type: string;
  previous_status: string | null;
  new_status: string;
  change_summary: string;
  changed_at: string;
  snapshot_data: any;
}

export interface BackendMoqEvaluation {
  id: number;
  consolidation_item_id: number;
  availability_id: number;
  evaluation_version: number;
  evaluated_demand_quantity: number;
  applicable_moq: number;
  evaluation_result: string;
  evaluated_by?: number;
  evaluated_at: string;
  remarks?: string | null;
  supplierAvailability?: {
    id: number;
    supplier_organization_id: number;
    minimum_order_quantity: number;
    indicative_unit_price: number | null;
    currency_code: string | null;
  };
}

export interface BackendConsolidationItem {
  id: number;
  consolidation_run_id: number;
  product_id: number;
  total_requested_quantity: number;
  eligible_quantity: number;
  rejected_quantity: number;
  status: string;
  product?: {
    id: number;
    product_code: string;
    product_name: string;
    unit?: {
      id: number;
      unit_code: string;
      unit_name: string;
      abbreviation?: string;
    };
  };
  moqEvaluations?: BackendMoqEvaluation[];
}

export interface BackendConsolidationRun {
  id: number;
  purchasing_cycle_id: number;
  run_number: number;
  initiated_by: number;
  status: string;
  total_products: number;
  completed_at: string | null;
  remarks?: string | null;
  items?: BackendConsolidationItem[];
}

/**
 * UI-compatible Cycle shape used by PurchasingCyclesScreen
 */
export interface UiCycle {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  fullDate: string;
  active: boolean;
  status: string;
  areaName?: string;
  backendCycle: BackendPurchasingCycle;
}

/**
 * UI-compatible Cycle Product shape
 */
export interface UiCycleProduct {
  id: number;
  name: string;
  price: number;
  moq: number;
  image: string;
  unitCode: string;
  category: string;
}

/**
 * UI-compatible Purchase Request shape used by MyRequestsScreen
 */
export interface UiPurchaseRequest {
  id: number;
  reference: string;
  cycleId: number;
  cycleName?: string;
  createdAt: string;
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Accepted' | 'Rejected' | 'Cancelled';
  backendStatus: string;
  reviewedBy?: number | null;
  lockedAt?: string | null;
  notes: string;
  items: {
    id: number;
    productId: number;
    name: string;
    price: number;
    quantity: number;
    approvedQuantity?: number | null;
    itemStatus?: string;
    remarks?: string | null;
    image: string;
    unitCode?: string;
  }[];
  changeRequests?: BackendChangeRequest[];
}
