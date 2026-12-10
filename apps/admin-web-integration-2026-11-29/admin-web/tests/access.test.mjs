import test from 'node:test'
import assert from 'node:assert/strict'

import {
  roles,
  modules,
  getModules,
  canAccess,
  canManageModule,
} from '../src/utils/access.js'

test('Exactly four association roles exist', () => {
  assert.deepEqual(
    Object.keys(roles).sort(),
    ['administrator', 'committee', 'finance', 'purchasing']
  )
})

test('Dashboard is first for every role', () => {
  for (const role of Object.keys(roles)) {
    assert.equal(getModules(role)[0].path, '/dashboard')
  }
})

test('Route paths are unique', () => {
  assert.equal(
    new Set(modules.map(item => item.path)).size,
    modules.length
  )
})

test('Visible navigation is authorised', () => {
  for (const role of Object.keys(roles)) {
    for (const item of getModules(role)) {
      assert.equal(canAccess(role, item.path), true)
    }
  }
})

test('Committee operational permissions are read only', () => {
  for (const item of modules) {
    assert.equal(canManageModule('committee', item.path), false)
  }
})

const accessCases = [
  ['administrator', '/products', true],
  ['administrator', '/users', true],
  ['administrator', '/payments', false],
  ['purchasing', '/rfq', true],
  ['purchasing', '/orders', true],
  ['purchasing', '/adjustments', false],
  ['finance', '/payments', true],
  ['finance', '/invoices', true],
  ['finance', '/users', false],
  ['finance', '/quotations', false],
  ['committee', '/purchasing-analytics', true],
  ['committee', '/audit', true],
  ['committee', '/settings', false],
  ['invalid-role', '/dashboard', false],
]

for (const [role, path, expected] of accessCases) {
  test(role + ' access to ' + path, () => {
    assert.equal(canAccess(role, path), expected)
  })
}

const managementCases = [
  ['administrator', '/products', true],
  ['administrator', '/supplier-applications', true],
  ['administrator', '/rfq', false],
  ['administrator', '/payments', false],
  ['purchasing', '/rfq', true],
  ['purchasing', '/selection', true],
  ['purchasing', '/products', false],
  ['purchasing', '/payments', false],
  ['finance', '/payments', true],
  ['finance', '/invoices', true],
  ['finance', '/selection', false],
  ['finance', '/products', false],
  ['invalid-role', '/products', false],
]

for (const [role, path, expected] of managementCases) {
  test(role + ' management of ' + path, () => {
    assert.equal(canManageModule(role, path), expected)
  })
}

test('Management requires accessible module', () => {
  for (const role of Object.keys(roles)) {
    for (const item of modules) {
      if (canManageModule(role, item.path)) {
        assert.equal(canAccess(role, item.path), true)
      }
    }
  }
})
