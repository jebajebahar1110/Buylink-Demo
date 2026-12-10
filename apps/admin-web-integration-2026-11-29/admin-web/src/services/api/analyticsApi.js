import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

async function request(path, options = {}) {
  const token = getToken()

  if (!token) {
    throw new ApiError('Session expired.', 401)
  }

  const response = await apiRequest(path, {
    ...options,
    token,
  })

  if (response?.success !== true) {
    throw new ApiError('Invalid analytics response.')
  }

  return response.data
}

function validateSummaryResponse(data, label) {
  if (
    !data ||
    typeof data !== 'object' ||
    !data.summary ||
    typeof data.summary !== 'object' ||
    !Array.isArray(data.items)
  ) {
    throw new Error(`Invalid ${label} response returned by the backend.`)
  }

  return data
}

export async function getPurchasingAnalytics(requestFn = request) {
  const data = await requestFn('/purchasing/analytics/cycles')
  return validateSummaryResponse(data, 'purchasing analytics')
}

export async function getDemandAnalysis(requestFn = request) {
  const data = await requestFn('/purchasing/analytics/demand')
  return validateSummaryResponse(data, 'demand analysis')
}
