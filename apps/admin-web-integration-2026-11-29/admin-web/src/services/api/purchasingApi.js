import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

async function request(path, options = {}) {
  const token = getToken()

  if (!token) {
    throw new ApiError('Session expired.', 401)
  }

  const response = await apiRequest(
    `/purchasing${path}`,
    { ...options, token }
  )

  if (response?.success !== true) {
    throw new ApiError('Invalid purchasing response.')
  }

  return response.data
}

function positiveId(value) {
  const id = Number(value)

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Select a valid record.')
  }

  return id
}

async function list(path) {
  const result = await request(path)

  if (!Array.isArray(result)) {
    throw new Error('Invalid purchasing records.')
  }

  return result
}

export function getCycles() {
  return list('/cycles')
}

export function getCycle(id) {
  return request(`/cycles/${positiveId(id)}`)
}

export function getNextCycleDemand() {
  return list('/next-cycle-demands')
}

export function createCycle(form) {
  const openAt = new Date(form.openAt)
  const closeAt = new Date(form.closeAt)

  if (!Number.isFinite(openAt.getTime()) ||
      !Number.isFinite(closeAt.getTime()) ||
      closeAt <= openAt) {
    throw new Error(
      'Closing time must be later than opening time.'
    )
  }

  const code = String(form.code || '').trim()
  const name = String(form.name || '').trim()

  if (!code || !name) {
    throw new Error('Cycle code and name are required.')
  }

  return request('/cycles', {
    method: 'POST',
    body: {
      area_id: positiveId(form.areaId),
      cycle_code: code,
      cycle_name: name,
      description: form.description?.trim() || null,
      request_open_at: openAt.toISOString(),
      request_close_at: closeAt.toISOString(),
    },
  })
}

export function updateCycleStatus(id, status) {
  if (!['OPEN', 'CLOSED', 'CANCELLED'].includes(status)) {
    throw new Error('Invalid cycle operation.')
  }

  return request(`/cycles/${positiveId(id)}/status`, {
    method: 'PATCH',
    body: { status },
  })
}

export function getCycleRequests(id) {
  return list(`/cycles/${positiveId(id)}/requests`)
}

export function getRequestHistory(id) {
  return list(`/requests/${positiveId(id)}/history`)
}

export function getRequestDetails(id) {
  return request(`/requests/${positiveId(id)}`)
}

export function getRequestChangeRequests(id) {
  return list(`/requests/${positiveId(id)}/change-requests`)
}

export function decideChangeRequest(changeRequestId, decision, reviewRemarks) {
  if (!['APPROVE', 'REJECT'].includes(decision)) {
    throw new Error('Decision must be APPROVE or REJECT.')
  }

  return request(`/change-requests/${positiveId(changeRequestId)}/decision`, {
    method: 'POST',
    body: {
      decision,
      review_remarks: reviewRemarks?.trim() || null,
    },
  })
}

export function reviewRequest(id, items) {
  if (!Array.isArray(items) || !items.length) {
    throw new Error('Every request item must be reviewed.')
  }

  return request(`/requests/${positiveId(id)}/review`, {
    method: 'POST',
    body: { items },
  })
}

export function getConsolidation(id) {
  return list(`/cycles/${positiveId(id)}/consolidation`)
}

export function runConsolidation(id, remarks) {
  return request(`/cycles/${positiveId(id)}/consolidate`, {
    method: 'POST',
    body: { remarks: remarks?.trim() || null },
  })
}
