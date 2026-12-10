import { apiRequest, ApiError } from './apiClient';
import { TokenStorage } from './tokenStorage';
import type {
  LoginSuccessData,
  MeSuccessData,
  AuthState,
  ShopOwnerStatus,
  ShopProfileData,
} from '../types/auth';

/**
 * Authentication Service
 *
 * Implements login, /auth/me hydration, logout, and shop assignment policy:
 * - One Shop Owner = One Shop = One Purchasing Identity
 * - OPERATIONAL requires shopOwnerStatus === 'OPERATIONAL' and exactly 1 shop in shopIds.
 * - PENDING or multiple/conflicting shop assignments block operational actions.
 * - Network failures on startup preserve the stored token instead of deleting it.
 * - 401 Unauthorized / TokenExpired explicitly clears the stored token.
 */
export const AuthService = {
  /**
   * Submit credentials to POST /api/v1/auth/login
   */
  async login(email: string, password: string): Promise<LoginSuccessData> {
    const response = await apiRequest<LoginSuccessData>('/auth/login', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        password,
      },
      requiresAuth: false,
    });

    if (!response.data?.token) {
      throw new Error(response.message || 'Login failed: no token returned.');
    }

    // Persist session token into SecureStore
    await TokenStorage.setToken(response.data.token);

    return response.data;
  },

  /**
   * Fetch current identity and data scope from GET /api/v1/auth/me
   */
  async getMe(): Promise<MeSuccessData> {
    const response = await apiRequest<MeSuccessData>('/auth/me', {
      method: 'GET',
      requiresAuth: true,
    });

    if (!response.data?.user || !response.data?.accessScope) {
      throw new Error(response.message || 'Failed to retrieve user profile.');
    }

    return response.data;
  },

  /**
   * Fetch authenticated Shop Owner's assigned shop & association profile
   * from GET /api/v1/shop/my-shop. Returns null gracefully if endpoint is
   * unavailable (e.g. 404 on pre-update backend) or pending/unassigned (403).
   */
  async getMyShopProfile(): Promise<ShopProfileData | null> {
    try {
      const response = await apiRequest<ShopProfileData>('/shop/my-shop', {
        method: 'GET',
        requiresAuth: true,
      });
      return response.data ?? null;
    } catch (error: any) {
      if (error instanceof ApiError && (error.statusCode === 404 || error.statusCode === 403)) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Hydrate session from stored token.
   * - If 401 Unauthorized / 403 Forbidden: token is expired or revoked -> clear SecureStore and return unauthenticated.
   * - If Network/Timeout Error (statusCode 0 or 408): DO NOT delete the token; surface error so user can retry.
   */
  async hydrateSession(): Promise<AuthState> {
    const token = await TokenStorage.getToken();
    if (!token) {
      return {
        isAuthenticated: false,
        isLoading: false,
        token: null,
        user: null,
        accessScope: null,
        assignedShopId: null,
        shopOwnerStatus: null,
        error: null,
      };
    }

    try {
      const meData = await this.getMe();
      const scope = meData.accessScope;
      const roles = scope.roleCodes || [];

      const isShopOwner = roles.includes('SHOP_OWNER');
      let shopOwnerStatus: ShopOwnerStatus | 'UNAUTHORIZED' | null = null;
      let assignedShopId: number | null = null;

      if (isShopOwner) {
        if (scope.shopOwnerStatus === 'OPERATIONAL' && scope.shopIds?.length === 1) {
          shopOwnerStatus = 'OPERATIONAL';
          assignedShopId = Number(scope.shopIds[0]);
        } else {
          shopOwnerStatus = 'PENDING';
          assignedShopId = null;
        }
      } else {
        shopOwnerStatus = 'UNAUTHORIZED';
      }

      return {
        isAuthenticated: true,
        isLoading: false,
        token,
        user: meData.user,
        accessScope: meData.accessScope,
        assignedShopId,
        shopOwnerStatus,
        error: null,
      };
    } catch (error: any) {
      if (error instanceof ApiError && error.statusCode === 401) {
        // Token is genuinely expired, invalid, or revoked by server
        await TokenStorage.clearToken();
        return {
          isAuthenticated: false,
          isLoading: false,
          token: null,
          user: null,
          accessScope: null,
          assignedShopId: null,
          shopOwnerStatus: null,
          error: 'Your session has expired. Please sign in again.',
        };
      }

      // Network failure, timeout, or temporary server error:
      // PRESERVE the token in SecureStore so session is not lost when offline.
      return {
        isAuthenticated: false,
        isLoading: false,
        token,
        user: null,
        accessScope: null,
        assignedShopId: null,
        shopOwnerStatus: null,
        error: error?.message || 'Network error during session hydration.',
      };
    }
  },

  /**
   * Revoke the active server session (when a token exists) and always clear SecureStore.
   */
  async logout(): Promise<{ serverRevoked: boolean; warning?: string }> {
    let serverRevoked = false;
    let warning: string | undefined;
    try {
      const token = await TokenStorage.getToken();
      if (token) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          requiresAuth: true,
        });
        serverRevoked = true;
      }
    } catch {
      warning = 'Signed out locally; server session revocation could not be confirmed.';
    } finally {
      await TokenStorage.clearToken();
    }
    return { serverRevoked, warning };
  },
};
