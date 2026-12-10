function defaultApiBaseUrl() {
  if (import.meta.env?.DEV && import.meta.env.MODE === 'lan' && globalThis.location?.origin) {
    return globalThis.location.origin + '/api/v1'
  }
  return import.meta.env?.VITE_API_BASE_URL || (import.meta.env?.DEV ? 'http://localhost:5000/api/v1' : undefined)
}

export function getApiBaseUrl(value = defaultApiBaseUrl()) {
  if (!value) throw new Error('Supplier API base URL is not configured.');
  const url = value === '/api/v1' ? new URL(value, globalThis.location?.origin) : new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Invalid Supplier API base URL.');
  }
  return url.href.replace(/\/+$/, '');
}
