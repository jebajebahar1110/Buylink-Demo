import { apiRequest, ApiError } from './apiClient.js';

export const SUPPLIER_STATUS = Object.freeze({ APPROVED: 'APPROVED', ACTIVE: 'ACTIVE', PENDING: 'PENDING', REJECTED: 'REJECTED', INACTIVE: 'INACTIVE' });

// Decode only for local session timing. The server verifies the JWT signature and ownership.
export function tokenExpiry(token, user) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error();
    const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claim = JSON.parse(atob(encoded));
    if (claim.accountType !== 'SUPPLIER' || (user && (String(claim.sub) !== String(user.id) ||
        String(claim.supplierOrganizationId) !== String(user.supplier_organization_id))) ||
        !Number.isFinite(claim.exp) || claim.exp * 1000 <= Date.now()) throw new Error();
    return claim.exp * 1000;
  } catch {
    throw new ApiError('Invalid or expired supplier session.', 401);
  }
}

export async function supplierLogin(email, password, options = {}) {
  const data = await apiRequest('/supplier/auth/login', {
    ...options, method: 'POST', body: { email: email.trim(), password },
  });
  return mapSession(data?.token, data?.user);
}

export async function verifySupplierSession(token, options = {}) {
  tokenExpiry(token);
  const data = await apiRequest('/supplier/auth/me', { ...options, token });
  return mapSession(token, data?.user);
}

export async function supplierLogout(token, options = {}) {
  return apiRequest('/supplier/auth/logout', { ...options, method: 'POST', token });
}

function mapSession(token, user) {
  const status = String(user?.organization_status || '').toUpperCase();
  if (typeof token !== 'string' || user?.id == null || user?.supplier_organization_id == null ||
      ![SUPPLIER_STATUS.ACTIVE, SUPPLIER_STATUS.APPROVED].includes(status)) {
    throw new ApiError('Supplier login response is invalid.', 401);
  }
  return {
    token,
    expiresAt: tokenExpiry(token, user),
    supplier: { ...user, id: user.supplier_organization_id, userId: user.id,
      name: user.organization_name, status },
  };
}
