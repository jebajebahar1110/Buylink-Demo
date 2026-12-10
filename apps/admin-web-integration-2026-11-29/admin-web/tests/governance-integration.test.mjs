import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { createGovernanceApi } from '../src/services/api/governanceApi.js'
import { canAccessLive } from '../src/utils/liveAccess.js'

const readSource = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('governanceApi connects settings and audit endpoints and validates setting keys', async () => {
  const calls = []
  const api = createGovernanceApi(async (path, options) => {
    calls.push([path, options])
    return { success: true, data: { items: [] } }
  }, () => 'admin-jwt')

  await api.getSettings()
  await api.updateSetting({ settingKey: 'default_currency', settingValue: 'LKR', description: 'Currency' })
  await api.listAuditLogs({ page: 2, limit: 10, action: 'USER_UPDATED', entityType: 'user', search: 'user' })

  assert.deepEqual(calls, [
    ['/admin/settings', { token: 'admin-jwt' }],
    [
      '/admin/settings',
      {
        token: 'admin-jwt',
        method: 'PATCH',
        body: { setting_key: 'default_currency', setting_value: 'LKR', description: 'Currency' },
      },
    ],
    ['/admin/audit-logs?page=2&limit=10&action=USER_UPDATED&entityType=user&search=user', { token: 'admin-jwt' }],
  ])

  assert.throws(
    () => api.updateSetting({ settingKey: 'invalid key!', settingValue: 'X' }),
    err => err.status === 400
  )

  const noTokenApi = createGovernanceApi(async () => ({ success: true }), () => '')
  await assert.rejects(() => noTokenApi.getSettings(), err => err.status === 401)
})

test('GovernanceLiveWorkspace enforces permissions, read-only audit, and no protected fields', () => {
  const workspace = readSource('src/pages/administrator/GovernanceLiveWorkspace.jsx')
  const app = readSource('src/App.jsx')

  assert.ok(workspace.includes("hasPermission(user, 'settings.view')"))
  assert.ok(workspace.includes("hasPermission(user, 'settings.manage')"))
  assert.ok(workspace.includes("hasRole(user, 'ASSOCIATION_COMMITTEE')"))
  assert.ok(!workspace.includes('DELETE'))
  assert.ok(app.includes('<GovernanceLiveWorkspace'))
})

test('liveAccess gates /settings and /audit by role and permission', () => {
  const adminWithPerm = {
    accessScope: { associationId: 1 },
    roleCodes: ['ASSOCIATION_ADMIN'],
    permissionCodes: ['settings.view'],
  }
  const adminNoPerm = {
    accessScope: { associationId: 1 },
    roleCodes: ['ASSOCIATION_ADMIN'],
    permissionCodes: [],
  }
  const committee = {
    accessScope: { associationId: 1 },
    roleCodes: ['ASSOCIATION_COMMITTEE'],
    permissionCodes: [],
  }
  const purchasing = {
    accessScope: { associationId: 1 },
    roleCodes: ['PURCHASING_OFFICER'],
    permissionCodes: ['settings.view'],
  }

  assert.equal(canAccessLive(adminWithPerm, '/settings'), true)
  assert.equal(canAccessLive(adminNoPerm, '/settings'), false)
  assert.equal(canAccessLive(committee, '/settings'), false)
  assert.equal(canAccessLive(purchasing, '/settings'), false)

  assert.equal(canAccessLive(adminNoPerm, '/audit'), true)
  assert.equal(canAccessLive(committee, '/audit'), true)
  assert.equal(canAccessLive(purchasing, '/audit'), false)
})

test('GovernanceLiveWorkspace supports form-submitted audit filters, page size selection, clear filters, and retry', () => {
  const workspace = readSource('src/pages/administrator/GovernanceLiveWorkspace.jsx')
  assert.match(workspace, /Rows per page/)
  assert.match(workspace, /Clear Filters/)
  assert.match(workspace, /Retry/)
  assert.match(workspace, /setActionFilter\(actionInput\.trim\(\)\)/)
  assert.match(workspace, /setEntityTypeFilter\(entityTypeInput\.trim\(\)\)/)
})
