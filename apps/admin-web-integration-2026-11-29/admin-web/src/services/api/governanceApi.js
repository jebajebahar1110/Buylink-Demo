import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

function buildAuditQuery({ page = 1, limit = 20, action, entityType, search } = {}) {
  const query = new URLSearchParams()
  query.set('page', String(page))
  query.set('limit', String(limit))

  if (action && String(action).trim()) {
    query.set('action', String(action).trim())
  }

  if (entityType && String(entityType).trim()) {
    query.set('entityType', String(entityType).trim())
  }

  if (search && String(search).trim()) {
    query.set('search', String(search).trim())
  }

  return `?${query.toString()}`
}

export function createGovernanceApi(request = apiRequest, tokenProvider = getToken) {
  async function send(path, options = {}) {
    const token = tokenProvider()

    if (!token) {
      throw new ApiError('Your session is not available.', 401)
    }

    const response = await request(path, {
      ...options,
      token,
    })

    if (response?.success !== true) {
      throw new ApiError('Invalid governance response.')
    }

    return response.data
  }

  return {
    getSettings() {
      return send('/admin/settings')
    },

    updateSetting({ settingKey, settingValue, description } = {}) {
      const key = String(settingKey || '').trim()

      if (!key || key.length > 100 || !/^[a-zA-Z0-9_.-]+$/.test(key)) {
        throw new ApiError('Enter a valid setting key (1-100 safe characters).', 400)
      }

      const body = {
        setting_key: key,
        setting_value: settingValue === undefined ? null : settingValue,
      }

      if (description !== undefined) {
        body.description = description
      }

      return send('/admin/settings', {
        method: 'PATCH',
        body,
      })
    },

    listAuditLogs(params = {}) {
      return send(`/admin/audit-logs${buildAuditQuery(params)}`)
    },
  }
}

export const governanceApi = createGovernanceApi()
