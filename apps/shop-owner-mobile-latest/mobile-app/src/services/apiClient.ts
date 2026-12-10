import { API_CONFIG } from '../config/api.config';
import { TokenStorage } from './tokenStorage';
import type { ApiResponse } from '../types/auth';

export class ApiError extends Error {
  statusCode: number;
  data?: any;

  constructor(message: string, statusCode: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.data = data;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: any;
  requiresAuth?: boolean;
  timeoutMs?: number;
};

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers a callback invoked when an authenticated API call returns HTTP 401.
 */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/**
 * Central BuyLink API Client
 *
 * Dispatches standard JSON requests to the backend.
 * Automatically injects Bearer JWT from TokenStorage when requiresAuth is true.
 * Performs timeout abortion, request validation, and normalized error extraction.
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    method = 'GET',
    headers = {},
    body,
    requiresAuth = true,
    timeoutMs = API_CONFIG.TIMEOUT_MS,
  } = options;

  if (!API_CONFIG.BASE_URL) {
    throw new ApiError(
      'API endpoint is not configured securely (HTTPS required for production builds).',
      0
    );
  }

  const url = `${API_CONFIG.BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (requiresAuth) {
    const token = await TokenStorage.getToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });

    let responseData: any = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      responseData = await response.json();
    } else {
      const text = await response.text();
      responseData = { message: text };
    }

    if (!response.ok) {
      if (response.status === 401 && requiresAuth && unauthorizedHandler) {
        try {
          unauthorizedHandler();
        } catch {
          // Never mask the original ApiError on session expiry callback errors.
        }
      }

      const errorMessage =
        responseData?.message ||
        responseData?.error?.message ||
        `Request failed with status ${response.status}`;

      throw new ApiError(errorMessage, response.status, responseData);
    }

    return responseData as ApiResponse<T>;
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new ApiError(
        'Connection timed out. Please verify your network connection and backend address.',
        408
      );
    }

    if (error instanceof ApiError) {
      throw error;
    }

    // Network / fetch failure
    throw new ApiError(
      error?.message || 'Unable to connect to the BuyLink server. Please check your network.',
      0
    );
  } finally {
    // Keep the deadline active until the response body has been consumed.
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const ApiClient = {
  get: <T>(endpoint: string, options?: Omit<RequestOptions, 'method'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, body?: any, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'POST', body }),
  put: <T>(endpoint: string, body?: any, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PUT', body }),
  patch: <T>(endpoint: string, body?: any, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PATCH', body }),
  delete: <T>(endpoint: string, options?: Omit<RequestOptions, 'method'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};
