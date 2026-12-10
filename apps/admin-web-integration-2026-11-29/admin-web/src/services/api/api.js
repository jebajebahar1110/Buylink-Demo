import { getToken, clearSession } from '../../utils/authSession.js'


const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? 'http://localhost:5000/api/v1' : '')
).replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export async function apiRequest(path, options = {}) {
  if (!API_BASE_URL) {
    throw new ApiError(
      'Backend connection has not been configured.'
    )
  }

  if (!path || !path.startsWith('/') || path.startsWith('//')) {
    throw new ApiError(
      'An approved API endpoint is required.'
    )
  }

  const {
    token,
    body,
    ...requestOptions
  } = options

  const headers = new Headers(requestOptions.headers)

  headers.set('Accept', 'application/json')

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let requestBody = body

  if (body != null && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')

    if (typeof body !== 'string') {
      requestBody = JSON.stringify(body)
    }
  }

  let response

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        ...requestOptions,
        headers,
        body: requestBody,
      }
    )
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error
    }

    throw new ApiError(
      'Unable to connect to the BuyLink server. Please check your connection.'
    )
  }

  const contentType =
    response.headers.get('content-type') || ''

  if (
    response.status === 401 &&
    token &&
    getToken() === token
  ) {
    clearSession()
    window.dispatchEvent(
      new Event('buylink:session-expired')
    )
  }

  let result = null

  try {
    if (response.status !== 204) {
      result = contentType.includes('application/json')
        ? await response.json()
        : await response.text()
    }
  } catch {
    throw new ApiError(
      'The server returned an invalid response.',
      response.status
    )
  }

  if (!response.ok || result?.success === false) {
    const defaultMessages = {
      400: 'Please check the submitted information.',
      401: 'Authentication failed or your session has expired.',
      403: 'You do not have permission to perform this action.',
      404: 'The requested resource was not found.',
      409: 'This operation conflicts with existing records or assignments.',
      429: 'Too many requests. Please try again later.',
      500: 'The server encountered an internal error.',
    }

    throw new ApiError(
      result?.message ||
      defaultMessages[response.status] ||
      `Request failed (${response.status})`,
      response.status,
      result?.error?.details ??
      result?.requiredPermissions ??
      null
    )
  }

  return result
}