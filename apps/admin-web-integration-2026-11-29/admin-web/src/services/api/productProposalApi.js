import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

const path = '/admin/product-proposals'

export function createProductProposalApi(request = apiRequest, token = getToken) {
  async function send(suffix, options) {
    const sessionToken = token()

    if (!sessionToken) {
      throw new ApiError('Your session is not available.', 401)
    }

    const response = await request(path + suffix, { ...options, token: sessionToken })

    if (response?.success !== true) {
      throw new ApiError('Invalid product proposal response.')
    }

    return response.data
  }

  return {
    list({ page, status, search }) {
      const query = new URLSearchParams({ page })
      if (status) query.set('status', status)
      if (search) query.set('search', search)
      return send('?' + query)
    },
    detail: id => send('/' + encodeURIComponent(id)),
    approve: (id, revision) => send('/' + encodeURIComponent(id) + '/approve', {
      method: 'POST', body: { revision },
    }),
    reject: (id, revision, reason) => send('/' + encodeURIComponent(id) + '/reject', {
      method: 'POST', body: { revision, reason },
    }),
  }
}

export const productProposalApi = createProductProposalApi()
