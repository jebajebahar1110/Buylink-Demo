
const SESSION_KEY = 'buylink_admin_token'

const ROLE_MAP = {
  ASSOCIATION_ADMIN: 'administrator',
  PURCHASING_OFFICER: 'purchasing',
  FINANCE_OFFICER: 'finance',
  ASSOCIATION_COMMITTEE: 'committee',
}

export function mapBackendUser(user, accessScope) {
  if (!user || !accessScope?.associationId) {
    throw new Error('Association access is not available.')
  }

  const roles = user.roles || []
  const permissions = user.permissions || []

  const roleCodes = roles.map(role => role.code)

  const supportedRole = Object.keys(ROLE_MAP).find(
    code => roleCodes.includes(code)
  )

  if (!supportedRole) {
    throw new Error(
      'Your account is not authorised to access Admin Web.'
    )
  }

  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    role: ROLE_MAP[supportedRole],
    roles,
    roleCodes,
    permissions,
    permissionCodes: permissions.map(
      permission => permission.code
    ),
    associationId: user.association_id,
    accessScope,
  }
}

export function saveToken(token) {
  sessionStorage.setItem(SESSION_KEY, token)
}

export function getToken() {
  const token = sessionStorage.getItem(SESSION_KEY)

  if (token && isTokenExpired(token)) {
    clearSession()
    return null
  }

  return token
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export function hasPermission(user, permission) {
  return user?.permissionCodes?.includes(permission) ?? false
}

export function hasRole(user, role) {
  return user?.roleCodes?.includes(role) ?? false
}


export function getTokenExpiry(token) {
  try {
    const parts = token.split('.')

    if (parts.length !== 3) return null

    const payload = parts[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/')

    const decoded = JSON.parse(atob(payload))

    if (!Number.isFinite(decoded.exp)) return null

    return decoded.exp * 1000
  } catch {
    return null
  }
}

export function isTokenExpired(token, now = Date.now()) {
  const expiry = getTokenExpiry(token)

  return expiry === null || expiry <= now
}


export async function logoutSession(revokeRequest) {
  const token = getToken()
  let serverRevoked = false
  let error = null

  try {
    if (token && typeof revokeRequest === 'function') {
      await revokeRequest(token)
      serverRevoked = true
    }
  } catch (err) {
    error = err
  } finally {
    clearSession()
  }

  return { serverRevoked, error }
}
