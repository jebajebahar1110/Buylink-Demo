import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { resolveAuthorizedWidgets } from '../src/utils/roleDashboardAccess.js'
import { mapBackendUser } from '../src/utils/authSession.js'

const workspaceSource = readFileSync(
  new URL('../src/pages/common/RoleDashboardLiveWorkspace.jsx', import.meta.url),
  'utf8'
)

const appSource = readFileSync(
  new URL('../src/App.jsx', import.meta.url),
  'utf8'
)

function makeUser(roleCode, permissions = []) {
  return mapBackendUser(
    {
      id: 10,
      full_name: 'Role Tester',
      email: 'role@buylink.invalid',
      association_id: 1,
      roles: [{ code: roleCode }],
      permissions: permissions.map(code => ({ code })),
    },
    { associationId: 1, isAssociationWide: true }
  )
}

test('resolveAuthorizedWidgets enforces role and permission boundaries for non-admin roles', () => {
  assert.deepEqual(
    resolveAuthorizedWidgets(
      makeUser('PURCHASING_OFFICER', ['purchasing.summary.read', 'discrepancies.view'])
    ),
    {
      associationSummary: false,
      purchasingSummary: true,
      discrepancySummary: true,
      shopAdvancesSummary: false,
      financeHandoffsSummary: false,
    }
  )

  assert.deepEqual(
    resolveAuthorizedWidgets(
      makeUser('FINANCE_OFFICER', ['shop_advances.view', 'supplier_invoices.verify'])
    ),
    {
      associationSummary: false,
      purchasingSummary: false,
      discrepancySummary: false,
      shopAdvancesSummary: true,
      financeHandoffsSummary: true,
    }
  )

  assert.deepEqual(
    resolveAuthorizedWidgets(
      makeUser('ASSOCIATION_COMMITTEE', ['association.dashboard.read', 'purchasing.summary.read'])
    ),
    {
      associationSummary: true,
      purchasingSummary: true,
      discrepancySummary: false,
      shopAdvancesSummary: false,
      financeHandoffsSummary: false,
    }
  )

  assert.deepEqual(
    resolveAuthorizedWidgets(makeUser('FINANCE_OFFICER', [])),
    {
      associationSummary: false,
      purchasingSummary: false,
      discrepancySummary: false,
      shopAdvancesSummary: false,
      financeHandoffsSummary: false,
    }
  )
})

test('RoleDashboardLiveWorkspace handles loading, empty, error, 401/403, and keeps dashboard read-only', () => {
  assert.match(workspaceSource, /Promise\.allSettled/)
  assert.match(workspaceSource, /err\?\.status === 401/)
  assert.match(workspaceSource, /err\?\.status === 403/)
  assert.match(workspaceSource, /status === 'loading'/)
  assert.match(workspaceSource, /status === 'error'/)
  assert.match(workspaceSource, /status === 'unauthorized'/)
  assert.match(workspaceSource, /No Summary Widgets Available/)
  assert.match(workspaceSource, /No active purchasing cycles recorded yet/)
  assert.match(workspaceSource, /No delivery discrepancies reported/)
  assert.match(workspaceSource, /No shop advance records found/)
  assert.equal(workspaceSource.includes('completionRate'), false)
  assert.equal(workspaceSource.includes('WorkflowForm'), false)
})

test('App.jsx preserves ASSOCIATION_ADMIN dashboard and wires RoleDashboardLiveWorkspace for non-admin /dashboard', () => {
  assert.match(appSource, /hasRole\(user, 'ASSOCIATION_ADMIN'\)[\s\S]*?<AdminLiveWorkspace/)
  assert.match(appSource, /!preview && path === '\/dashboard'[\s\S]*?<RoleDashboardLiveWorkspace/)
})
