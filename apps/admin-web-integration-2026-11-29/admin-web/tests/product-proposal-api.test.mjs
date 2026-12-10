import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createProductProposalApi } from '../src/services/api/productProposalApi.js'
import { canAccessLive } from '../src/utils/liveAccess.js'

test('Admin proposal adapter uses paginated global review and sends the revision on decisions', async () => {
  const calls = []
  const api = createProductProposalApi(async (path, options) => {
    calls.push([path, options])
    return { success: true, data: { id: '31' } }
  }, () => 'test-session')
  const path = '/admin/product-proposals'
  assert.equal((await api.list({ page: 2, status: 'PENDING_REVIEW', search: 'Whole rice' })).id, '31')
  await api.detail('31')
  await api.approve('31', 3)
  await api.reject('31', 3, 'Confirm pack size')
  assert.deepEqual(calls, [
    [path + '?page=2&status=PENDING_REVIEW&search=Whole+rice', { token: 'test-session' }],
    [path + '/31', { token: 'test-session' }],
    [path + '/31/approve', { token: 'test-session', method: 'POST', body: { revision: 3 } }],
    [path + '/31/reject', { token: 'test-session', method: 'POST', body: { revision: 3, reason: 'Confirm pack size' } }],
  ])
})

test('production Product Approvals navigation needs both Admin role and review permission', () => {
  const user = { accessScope: { associationId: 1 }, roleCodes: ['ASSOCIATION_ADMIN'], permissionCodes: ['product_proposals.review'] }
  assert.equal(canAccessLive(user, '/product-approvals'), true)
  assert.equal(canAccessLive({ ...user, permissionCodes: [] }, '/product-approvals'), false)
  for (const role of ['PURCHASING_OFFICER', 'ASSOCIATION_COMMITTEE', 'FINANCE_OFFICER']) {
    assert.equal(canAccessLive({ ...user, roleCodes: [role] }, '/product-approvals'), false)
  }
})

test('productProposalApi guards missing session token and invalid envelopes; workspace wires 401 logout', async () => {
  const noTokenApi = createProductProposalApi(async () => {
    throw new Error('Request must not be sent without a token')
  }, () => '')
  await assert.rejects(() => noTokenApi.list({ page: 1 }), err => err.status === 401)

  const invalidApi = createProductProposalApi(async () => ({ success: false }), () => 'test-session')
  await assert.rejects(() => invalidApi.detail('31'), /Invalid product proposal response/)

  const workspace = readFileSync(new URL('../src/pages/administrator/ProductApprovalWorkspace.jsx', import.meta.url), 'utf8')
  const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /export default function ProductApprovalWorkspace\(\{ user, onLogout \}\)/)
  assert.match(workspace, /loggedOutRef\.current/)
  assert.match(workspace, /err\?\.status === 401/)
  assert.match(appSource, /<ProductApprovalWorkspace user=\{user\} onLogout=\{onLogout\} \/>/)
})
