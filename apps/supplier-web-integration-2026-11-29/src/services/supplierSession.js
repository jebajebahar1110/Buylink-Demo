import { supplierLogout, verifySupplierSession } from './authService.js';

export const SESSION_KEY = 'buylink_supplier_token';

export function storeSupplierToken(storage, token) {
  storage.setItem(SESSION_KEY, token);
}

export function clearSupplierToken(storage, expectedToken) {
  if (expectedToken !== undefined && storage.getItem(SESSION_KEY) !== expectedToken) return false;
  storage.removeItem(SESSION_KEY);
  return true;
}

export async function logoutSupplierSession(storage, options = {}) {
  const token = storage.getItem(SESSION_KEY);
  let serverRevoked = false;
  let error = null;

  try {
    if (token) {
      await supplierLogout(token, options);
      serverRevoked = true;
    }
  } catch (err) {
    error = err;
  } finally {
    clearSupplierToken(storage, token ?? undefined);
  }

  return { serverRevoked, error };
}

export async function restoreSupplierSession(storage, options = {}) {
  const token = storage.getItem(SESSION_KEY);
  if (!token) return { state: 'signedOut' };
  try {
    const session = await verifySupplierSession(token, options);
    if (options.signal?.aborted || storage.getItem(SESSION_KEY) !== token) return { state: 'obsolete' };
    return { state: 'ready', session };
  } catch (error) {
    if (options.signal?.aborted || storage.getItem(SESSION_KEY) !== token) return { state: 'obsolete' };
    if (error.status === 401 || error.status === 403) {
      clearSupplierToken(storage, token);
      return { state: 'signedOut', status: error.status };
    }
    return { state: 'retry' };
  }
}
