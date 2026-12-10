import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

function positiveId(value, label = 'record') {
  const id = Number(value)

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(`Select a valid ${label}.`, 400)
  }

  return id
}

function buildQuery({ page = 1, limit = 20, status, search, rfqId } = {}) {
  const query = new URLSearchParams()
  query.set('page', String(page))
  query.set('limit', String(limit))

  if (status && status !== 'all') {
    query.set('status', status)
  }

  if (search && String(search).trim()) {
    query.set('search', String(search).trim())
  }

  if (rfqId) {
    query.set('rfqId', String(positiveId(rfqId, 'RFQ')))
  }

  return `?${query.toString()}`
}

export function createSupplierApi(request = apiRequest, tokenProvider = getToken) {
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
      throw new ApiError('Invalid supplier response.')
    }

    return response.data
  }

  return {
    listSuppliers(params = {}) {
      return send(`/admin/suppliers${buildQuery(params)}`)
    },

    getSupplier(supplierId) {
      return send(`/admin/suppliers/${positiveId(supplierId, 'supplier')}`)
    },

    createSupplier({
      supplierCode,
      name,
      registrationNumber,
      email,
      phone,
      address,
      contactPerson,
      userEmail,
      password,
    } = {}) {
      if (typeof password !== 'string' || password.length < 8) {
        throw new ApiError('Initial password must contain at least 8 characters.', 400)
      }

      const body = {
        supplier_code: String(supplierCode || '').trim(),
        organization_name: String(name || '').trim(),
        registration_number: registrationNumber ? String(registrationNumber).trim() : null,
        email: String(email || '').trim(),
        phone: String(phone || '').trim(),
        address: address ? String(address).trim() : null,
        contact_person: String(contactPerson || '').trim(),
        user_email: userEmail ? String(userEmail).trim() : String(email || '').trim(),
        password,
      }

      return send('/admin/suppliers', {
        method: 'POST',
        body,
      })
    },

    listSupplierApplications(params = {}) {
      return send(`/admin/supplier-applications${buildQuery(params)}`)
    },

    getSupplierApplication(supplierId) {
      return send(`/admin/supplier-applications/${positiveId(supplierId, 'supplier application')}`)
    },

    reviewSupplierApplication(supplierId, { decision, remarks } = {}) {
      const normalizedDecision = String(decision || '').trim().toLowerCase()

      if (!['approve', 'reject'].includes(normalizedDecision)) {
        throw new ApiError('Select approve or reject.', 400)
      }

      const body = { decision: normalizedDecision }

      if (remarks !== undefined && remarks !== null && String(remarks).trim() !== '') {
        body.remarks = String(remarks).trim()
      }

      return send(
        `/admin/supplier-applications/${positiveId(supplierId, 'supplier application')}/review`,
        {
          method: 'POST',
          body,
        }
      )
    },

    listSupplierOffers(params = {}) {
      return send(`/purchasing/supplier-offers${buildQuery(params)}`)
    },
  }
}

export const supplierApi = createSupplierApi()
