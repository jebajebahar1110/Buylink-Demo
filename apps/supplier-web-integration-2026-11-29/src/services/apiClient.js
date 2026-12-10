import { getApiBaseUrl } from '../config/apiConfig.js';

export class ApiError extends Error {
  constructor(message, status = 0, backendMessage = '') {
    super(message);
    this.status = status;
    this.backendMessage = backendMessage;
  }
}

function stripControlChars(value) {
  let result = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    result += code < 32 || code === 127 ? ' ' : value[i];
  }
  return result;
}

export async function apiRequest(path, { method = 'GET', body, token, baseUrl, signal, idempotencyKey } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${getApiBaseUrl(baseUrl)}${path}`, {
      method, headers, signal, credentials: 'omit',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('Unable to reach the Supplier API.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    const message = response.status >= 400 && response.status < 500 &&
      payload?.success === false && typeof payload.message === 'string'
      ? stripControlChars(payload.message).trim().slice(0, 300)
      : '';
    throw new ApiError(message || 'Supplier API request failed.', response.status, message);
  }
  return payload.data;
}
