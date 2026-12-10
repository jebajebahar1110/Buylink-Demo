import test from 'node:test'
import assert from 'node:assert/strict'

import {
  canAccessLive,
  getLiveModules,
  hasWorkspaceAccess,
} from '../src/utils/liveAccess.js'

import {
  mapBackendUser,
  isTokenExpired,
  getTokenExpiry,
} from '../src/utils/authSession.js'

function account(roleCodes, permissions = []) {
  return mapBackendUser(
    {
      id: 1,
      full_name: 'Test User',
      email: 'test@example.invalid',
      association_id: 1,
      roles: roleCodes.map(code => ({ code })),
      permissions: permissions.map(code => ({ code })),
    },
    {
      associationId: 1,
      isAssociationWide: true,
    }
  )
}

test('Unauthenticated account is denied', () => {
  assert.equal(canAccessLive(null, '/dashboard'), false)
})

test('Missing association scope is denied', () => {
  assert.equal(
    hasWorkspaceAccess({
      roleCodes: ['ASSOCIATION_ADMIN'],
    }),
    false
  )
})

test('Shop owner cannot enter Admin Web', () => {
  assert.throws(() => account(['SHOP_OWNER']))
})

test('Administrator requires area read permission', () => {
  const user = account(['ASSOCIATION_ADMIN'])

  assert.equal(canAccessLive(user, '/areas'), false)
})

test('Administrator with area permission can read areas', () => {
  const user = account(
    ['ASSOCIATION_ADMIN'],
    ['areas.view']
  )

  assert.equal(canAccessLive(user, '/areas'), true)
})

test('Administrator without purchasing role cannot access RFQ', () => {
  const user = account(
    ['ASSOCIATION_ADMIN'],
    ['rfq.view']
  )

  assert.equal(canAccessLive(user, '/rfq'), false)
})

test('Purchasing officer requires RFQ permission', () => {
  const user = account(['PURCHASING_OFFICER'])

  assert.equal(canAccessLive(user, '/rfq'), false)
})

test('Purchasing officer with RFQ permission can access RFQ', () => {
  const user = account(
    ['PURCHASING_OFFICER'],
    ['rfq.view']
  )

  assert.equal(canAccessLive(user, '/rfq'), true)
})

test('Quotation workspace requires both read permissions', () => {
  const user = account(
    ['PURCHASING_OFFICER'],
    ['rfq.view']
  )

  assert.equal(canAccessLive(user, '/quotations'), false)
})

test('Purchasing officer can read quotation workspace', () => {
  const user = account(
    ['PURCHASING_OFFICER'],
    ['rfq.view', 'quotations.view']
  )

  assert.equal(canAccessLive(user, '/quotations'), true)
})

test('Finance officer cannot access purchasing-only PO route', () => {
  const user = account(
    ['FINANCE_OFFICER'],
    ['purchase_orders.view']
  )

  assert.equal(canAccessLive(user, '/orders'), false)
})

test('Finance officer and Committee with shop_advances.view can access /shop-advances while others are denied', () => {
  assert.equal(
    canAccessLive(account(['FINANCE_OFFICER'], ['shop_advances.view']), '/shop-advances'),
    true
  )
  assert.equal(
    canAccessLive(account(['ASSOCIATION_COMMITTEE'], ['shop_advances.view']), '/shop-advances'),
    true
  )
  assert.equal(
    canAccessLive(account(['FINANCE_OFFICER'], []), '/shop-advances'),
    false
  )
  assert.equal(
    canAccessLive(account(['ASSOCIATION_COMMITTEE'], []), '/shop-advances'),
    false
  )
  for (const role of ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER']) {
    assert.equal(
      canAccessLive(account([role], ['shop_advances.view']), '/shop-advances'),
      false
    )
  }
})

test('Shop Advances live navigation matches the role and permission policy', () => {
  const permission = 'shop_advances.view'
  const path = '/shop-advances'
  const allowedRoles = ['FINANCE_OFFICER', 'ASSOCIATION_COMMITTEE']
  const deniedRoles = ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER']

  for (const role of [...allowedRoles, ...deniedRoles]) {
    for (const permissions of [[permission], []]) {
      const user = account([role], permissions)
      const expected = allowedRoles.includes(role) && permissions.includes(permission)
      const scenario = `${role} with ${permissions.join(', ') || 'no permissions'}`

      assert.equal(canAccessLive(user, path), expected, scenario)
      assert.equal(getLiveModules(user).filter(item => item.path === path).length, Number(expected), scenario)
      assert.equal(canAccessLive(user, '/supplier-advances'), false, scenario)
      assert.equal(getLiveModules(user).some(item => item.path === '/supplier-advances'), false, scenario)
    }
  }
})

test('Shop Advances permission alone cannot grant access outside the association workspace', () => {
  const user = account(['FINANCE_OFFICER'], ['shop_advances.view'])
  const outsideWorkspace = [
    null,
    { ...user, accessScope: null },
    { ...user, roleCodes: ['SHOP_OWNER'] },
    { ...user, roleCodes: ['SUPPLIER'] },
  ]

  for (const candidate of outsideWorkspace) {
    assert.equal(canAccessLive(candidate, '/shop-advances'), false)
    assert.equal(getLiveModules(candidate).some(item => item.path === '/shop-advances'), false)
  }
})

test('Committee can monitor authorised purchasing records', () => {
  const user = account(
    ['ASSOCIATION_COMMITTEE'],
    ['purchase_requests.view']
  )

  assert.equal(canAccessLive(user, '/requests'), true)
  assert.equal(canAccessLive(user, '/consolidation'), true)
})

test('Committee cannot access purchasing-only RFQ route', () => {
  const user = account(
    ['ASSOCIATION_COMMITTEE'],
    ['rfq.view', 'quotations.view']
  )

  assert.equal(canAccessLive(user, '/rfq'), false)
})

test('Analytics routes allow Committee/Purchasing with purchasing.summary.read and keep deferred routes gated', () => {
  for (const path of ['/purchasing-analytics', '/demand-analysis']) {
    assert.equal(
      canAccessLive(account(['ASSOCIATION_COMMITTEE'], ['purchasing.summary.read']), path),
      true
    )
    assert.equal(
      canAccessLive(account(['PURCHASING_OFFICER'], ['purchasing.summary.read']), path),
      true
    )
    assert.equal(
      canAccessLive(account(['ASSOCIATION_COMMITTEE'], []), path),
      false
    )
    assert.equal(
      canAccessLive(account(['ASSOCIATION_ADMIN'], ['purchasing.summary.read']), path),
      false
    )
    assert.equal(
      canAccessLive(account(['FINANCE_OFFICER'], ['purchasing.summary.read']), path),
      false
    )
  }

  for (const gated of ['/supplier-performance', '/savings', '/reports']) {
    assert.equal(
      canAccessLive(account(['ASSOCIATION_COMMITTEE'], ['purchasing.summary.read', 'finance.summary.read']), gated),
      false
    )
  }
})

test('Multiple backend roles retain authorised access', () => {
  const user = account(
    ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER'],
    ['areas.view', 'rfq.view']
  )

  assert.equal(canAccessLive(user, '/areas'), true)
  assert.equal(canAccessLive(user, '/rfq'), true)
})

test('Unsupported modules are denied', () => {
  const user = account(['ASSOCIATION_ADMIN'])

  for (const path of [
    '/deliveries',
    '/payments',
    '/reports',
  ]) {
    assert.equal(canAccessLive(user, path), false)
  }
})

test('Every live navigation item passes route policy', () => {
  for (const role of [
    'ASSOCIATION_ADMIN',
    'PURCHASING_OFFICER',
    'FINANCE_OFFICER',
    'ASSOCIATION_COMMITTEE',
  ]) {
    const user = account(role ? [role] : [])

    for (const item of getLiveModules(user)) {
      assert.equal(canAccessLive(user, item.path), true)
    }
  }
})

test('Profile is available for a supported association role', () => {
  const user = account(['FINANCE_OFFICER'])

  assert.equal(canAccessLive(user, '/profile'), true)
})

test('Malformed JWT is expired', () => {
  assert.equal(isTokenExpired('invalid-token'), true)
})

test('Expired JWT is rejected', () => {
  const payload = Buffer.from(
    JSON.stringify({ exp: 1000 })
  ).toString('base64url')

  const token = `header.${payload}.signature`

  assert.equal(isTokenExpired(token, 1000001), true)
})

test('Future JWT expiry is recognised', () => {
  const payload = Buffer.from(
    JSON.stringify({ exp: 2000 })
  ).toString('base64url')

  const token = `header.${payload}.signature`

  assert.equal(getTokenExpiry(token), 2000000)
  assert.equal(isTokenExpired(token, 1000000), false)
})

test('JWT without expiry is rejected', () => {
  const payload = Buffer.from('{}').toString('base64url')
  assert.equal(
    isTokenExpired(`header.${payload}.signature`),
    true
  )
})

test('Batch 2 and 3 authorization enforces strict role and permission separation', () => {
  const rolesToCheck = [
    'ASSOCIATION_ADMIN',
    'PURCHASING_OFFICER',
    'FINANCE_OFFICER',
    'ASSOCIATION_COMMITTEE',
  ]

  // Delivery & GRN routes belong exclusively to PURCHASING_OFFICER with specific permissions
  for (const role of rolesToCheck) {
    assert.equal(canAccessLive(account([role], ['supplier_delivery_proof.read', 'discrepancies.view']), '/deliveries'), role === 'PURCHASING_OFFICER')
    assert.equal(canAccessLive(account([role], ['discrepancies.view']), '/discrepancies'), role === 'PURCHASING_OFFICER')
  }

  // Invoice & payment routes belong exclusively to FINANCE_OFFICER with matching permissions
  for (const role of rolesToCheck) {
    assert.equal(canAccessLive(account([role], ['supplier_invoices.view']), '/invoices'), role === 'FINANCE_OFFICER')
    assert.equal(canAccessLive(account([role], ['supplier_payments.manage']), '/payments'), role === 'FINANCE_OFFICER')
  }

  // Settings & Audit governance separation
  for (const role of rolesToCheck) {
    assert.equal(canAccessLive(account([role], ['settings.view']), '/settings'), role === 'ASSOCIATION_ADMIN')
    assert.equal(
      canAccessLive(account([role], []), '/audit'),
      role === 'ASSOCIATION_ADMIN' || role === 'ASSOCIATION_COMMITTEE'
    )
  }

  // Unsupported or mixed Shop Owner token must never pass association workspace gates
  assert.equal(hasWorkspaceAccess({ accessScope: { associationId: 1 }, roleCodes: ['SHOP_OWNER'] }), false)
})