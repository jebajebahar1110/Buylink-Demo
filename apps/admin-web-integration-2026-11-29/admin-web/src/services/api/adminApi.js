
import { apiRequest } from './api.js'
import { getToken } from '../../utils/authSession.js'

function request(path, options = {}) {
  const token = getToken()

  if (!token) {
    throw new Error('Your session is not available.')
  }

  return apiRequest(path, {
    ...options,
    token,
  })
}

// Dashboard

export async function getDashboard() {
  const response = await request('/admin/dashboard')
  return response.data
}

// Association Profile

function mapAssociation(record) {
  return {
    id: record.id,
    name: record.association_name,
    registrationNumber: record.registration_number,
    address: record.address,
    email: record.email,
    phone: record.phone,
    status: record.status,
  }
}

export async function getAssociation() {
  const response = await request(
    '/organization/association'
  )

  return mapAssociation(response.data)
}

export async function updateAssociation(form) {
  const response = await request(
    '/organization/association',
    {
      method: 'PATCH',
      body: {
        association_name: form.name.trim(),
        registration_number: form.registrationNumber,
        address: form.address,
        email: form.email,
        phone: form.phone,
      },
    }
  )

  return mapAssociation(response.data)
}

// Area Management

function mapArea(record) {
  return {
    id: record.id,
    code: record.area_code,
    name: record.area_name,
    description: record.description,
    status: record.status,
  }
}

export async function getAreas() {
  const response = await request('/organization/areas')

  return response.data.map(mapArea)
}

export async function createArea(form) {
  const response = await request(
    '/organization/areas',
    {
      method: 'POST',
      body: {
        area_code: form.code.trim(),
        area_name: form.name.trim(),
        description: form.description || null,
      },
    }
  )

  return mapArea(response.data)
}

export async function updateArea(id, form) {
  const areaId = Number(id)

  if (!Number.isSafeInteger(areaId) || areaId <= 0) {
    throw new Error('A valid area ID is required.')
  }

  const response = await request(
    `/organization/areas/${areaId}`,
    {
      method: 'PATCH',
      body: {
        area_code: form.code.trim(),
        area_name: form.name.trim(),
        description: form.description || null,
      },
    }
  )

  return mapArea(response.data)
}


// Shop Management

function mapShop(record) {
    return {
      id: record.id,
      code: record.shop_code,
      name: record.shop_name,
      areaId: record.area_id,
      areaName: record.area?.area_name,
      address: record.address,
      email: record.email,
      phone: record.phone,
      status: record.status,
    }
  }

  export async function getShops() {
    const response = await request('/organization/shops')

    return response.data.map(mapShop)
  }

  function shopPayload(form) {
    const areaId = Number(form.areaId)

    if (!Number.isSafeInteger(areaId) || areaId <= 0) {
      throw new Error('Select a valid association area.')
    }

    return {
      shop_code: form.code.trim(),
      shop_name: form.name.trim(),
      area_id: areaId,
      address: form.address?.trim() || null,
      email: form.email?.trim() || null,
      phone: form.phone?.trim() || null,
    }
  }

  export async function createShop(form) {
    const response = await request(
      '/organization/shops',
      {
        method: 'POST',
        body: shopPayload(form),
      }
    )

    return mapShop(response.data)
  }

  export async function updateShop(id, form) {
    const shopId = Number(id)

    if (!Number.isSafeInteger(shopId) || shopId <= 0) {
      throw new Error('A valid shop ID is required.')
    }

    const response = await request(
      `/organization/shops/${shopId}`,
      {
        method: 'PATCH',
        body: shopPayload(form),
      }
    )

    return mapShop(response.data)
  }

  // Roles & Permissions

  export async function getRoles() {
    const response = await request('/admin/roles')

    return response.data
  }

  // User Management

  export async function getUsers() {
    const response = await request('/organization/users')

    return response.data.map(record => {
      const authorizedShops = Array.isArray(record.authorizedShops)
        ? record.authorizedShops.map(shop => ({
            id: shop.id,
            code: shop.shop_code,
            name: shop.shop_name,
            status: shop.status,
            assignmentType: shop.ShopUserAssignments?.assignment_type || 'AUTHORIZED_USER',
            isPrimary: Boolean(shop.ShopUserAssignments?.is_primary),
          }))
        : []

      return {
        id: record.id,
        associationId: record.association_id,
        name: record.full_name,
        email: record.email,
        phone: record.phone,
        status: record.status,
        roles: record.roles || [],
        role: (record.roles || [])
          .map(role => role.role_name)
          .join(', '),
        authorizedShops,
        assignedShops: authorizedShops.length
          ? authorizedShops.map(shop => `${shop.name} (${shop.code})`).join(', ')
          : 'Unassigned',
      }
    })
  }

  export async function createUser(form) {
    const roleId = Number(form.roleId)

    if (!Number.isSafeInteger(roleId) || roleId <= 0) {
      throw new Error("Select a valid backend role ID.")
    }

    if (typeof form.password !== 'string' ||
        form.password.length < 8) {
      throw new Error(
        'Password must contain at least 8 characters.'
      )
    }

    const response = await request(
      '/admin/users',
      {
        method: 'POST',
        body: {
          full_name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone || null,
          password: form.password,
          role_ids: [roleId],
        },
      }
    )

    return response.data
  }

  export async function updateUserStatus(userId, status) {
    const id = Number(userId)

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error('A valid user ID is required.')
    }

    if (!['ACTIVE', 'INACTIVE'].includes(status)) {
      throw new Error('Invalid account status.')
    }

    const response = await request(
      `/organization/users/${id}`,
      {
        method: 'PATCH',
        body: { status },
      }
    )

    return response.data
  }


export async function addUserRole(userId, roleId) {
  const id = Number(userId)
  const selectedRole = Number(roleId)

  if (!Number.isSafeInteger(id) || id <= 0 ||
      !Number.isSafeInteger(selectedRole) || selectedRole <= 0) {
    throw new Error('Valid user and role IDs are required.')
  }

  const response = await request(
    `/admin/users/${id}/roles`,
    {
      method: 'POST',
      body: {
        role_ids: [selectedRole],
      },
    }
  )

  return response.data
}

function shopOwnerIds(shopId, userId) {
  const shop = Number(shopId)
  const user = Number(userId)

  if (
    !Number.isSafeInteger(shop) || shop <= 0 ||
    !Number.isSafeInteger(user) || user <= 0
  ) {
    throw new Error('Valid shop and user IDs are required.')
  }

  return { shop, user }
}

export async function assignShopOwner(shopId, userId) {
  const { shop, user } = shopOwnerIds(shopId, userId)

  const response = await request(
    `/admin/shops/${shop}/users`,
    {
      method: 'POST',
      body: {
        user_id: user,
      },
    }
  )

  return response.data
}

export async function revokeShopOwner(shopId, userId) {
  const { shop, user } = shopOwnerIds(shopId, userId)

  const response = await request(
    `/admin/shops/${shop}/users/${user}`,
    {
      method: 'DELETE',
    }
  )

  return response.data
}
