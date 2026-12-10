/**
 * Exact BuyLink Backend Contract Types for Authentication & Access Scope
 * Ref: backend/src/services/auth.service.js & backend/src/services/dataScope.service.js
 */

export type UserRole = {
  id: number;
  code: string;
  name: string;
};

export type UserPermission = {
  code: string;
  name: string;
  module: string;
};

export type AuthUser = {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  created_at?: string | null;
  association_id: number;
  roles: UserRole[];
  permissions: UserPermission[];
};

export type ShopProfileData = {
  shop: {
    id: number;
    shop_code: string;
    shop_name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    status: string;
    created_at?: string | null;
    area?: {
      id: number;
      area_code: string;
      area_name: string;
      status: string;
    } | null;
    assignment?: {
      id: number;
      assignment_type: string;
      is_primary: boolean;
      status: string;
      assigned_at?: string | null;
    } | null;
  };
  association?: {
    id: number;
    association_code: string;
    association_name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
};

export type ShopOwnerStatus = 'PENDING' | 'OPERATIONAL';

export type AccessScope = {
  associationId: number;
  roleCodes: string[];
  isAssociationWide: boolean;
  shopIds: number[];
  representativeAreaIds: number[];
  shopOwnerStatus?: ShopOwnerStatus;
};

export type LoginSuccessData = {
  token: string;
  user: AuthUser;
};

export type MeSuccessData = {
  user: AuthUser;
  accessScope: AccessScope;
};

export type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code?: string;
    details?: any[];
  };
};

export type AuthState = {
  isAuthenticated: boolean;
  isLoading: boolean;
  token: string | null;
  user: AuthUser | null;
  accessScope: AccessScope | null;
  assignedShopId: number | null;
  shopOwnerStatus: ShopOwnerStatus | 'UNAUTHORIZED' | null;
  error: string | null;
};
