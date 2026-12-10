import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { createSupplierApi } from '../src/services/api/supplierApi.js'
import { canAccessLive, getLiveModules } from '../src/utils/liveAccess.js'

const readSource = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('supplierApi calls expected backend endpoints and validates inputs', async () => {
  const calls = []
  const api = createSupplierApi(async (path, options) => {
    calls.push([path, options])
    return { success: true, data: { items: [], ok: true } }
  }, () => 'admin-jwt')

  await api.listSuppliers({ page: 2, limit: 10, status: 'APPROVED', search: 'Lanka' })
  await api.getSupplier(12)
  await api.listSupplierApplications({ page: 1, status: 'PENDING_APPROVAL' })
  await api.getSupplierApplication('12')
  await api.reviewSupplierApplication(12, { decision: 'approve' })
  await api.reviewSupplierApplication(12, { decision: 'reject', remarks: 'Incomplete registration' })
  await api.listSupplierOffers({ page: 1, limit: 20, status: 'SUBMITTED', search: 'RFQ', rfqId: 5 })

  assert.deepEqual(calls, [
    ['/admin/suppliers?page=2&limit=10&status=APPROVED&search=Lanka', { token: 'admin-jwt' }],
    ['/admin/suppliers/12', { token: 'admin-jwt' }],
    ['/admin/supplier-applications?page=1&limit=20&status=PENDING_APPROVAL', { token: 'admin-jwt' }],
    ['/admin/supplier-applications/12', { token: 'admin-jwt' }],
    ['/admin/supplier-applications/12/review', { token: 'admin-jwt', method: 'POST', body: { decision: 'approve' } }],
    [
      '/admin/supplier-applications/12/review',
      { token: 'admin-jwt', method: 'POST', body: { decision: 'reject', remarks: 'Incomplete registration' } },
    ],
    ['/purchasing/supplier-offers?page=1&limit=20&status=SUBMITTED&search=RFQ&rfqId=5', { token: 'admin-jwt' }],
  ])

  assert.throws(
    () => api.reviewSupplierApplication(12, { decision: 'suspend' }),
    err => err.status === 400
  )

  assert.throws(
    () => api.getSupplier('abc'),
    err => err.status === 400
  )

  const noTokenApi = createSupplierApi(async () => ({ success: true }), () => '')
  await assert.rejects(
    () => noTokenApi.listSuppliers(),
    err => err.status === 401
  )
})

test('liveAccess exposes verified supplier modules to authorized association roles only', () => {
  const makeUser = roleCode => ({
    role: 'administrator',
    accessScope: { associationId: 1 },
    roleCodes: [roleCode],
    permissionCodes: [],
  })

  const admin = makeUser('ASSOCIATION_ADMIN')
  for (const path of ['/suppliers', '/supplier-applications', '/supplier-offers']) {
    assert.equal(canAccessLive(admin, path), true)
    assert.equal(getLiveModules(admin).some(item => item.path === path), true)
  }

  const purchasing = makeUser('PURCHASING_OFFICER')
  assert.equal(canAccessLive(purchasing, '/suppliers'), true)
  assert.equal(canAccessLive(purchasing, '/supplier-applications'), false)
  assert.equal(canAccessLive(purchasing, '/supplier-offers'), true)

  const finance = makeUser('FINANCE_OFFICER')
  assert.equal(canAccessLive(finance, '/suppliers'), true)
  assert.equal(canAccessLive(finance, '/supplier-applications'), false)
  assert.equal(canAccessLive(finance, '/supplier-offers'), false)

  const committee = makeUser('ASSOCIATION_COMMITTEE')
  assert.equal(canAccessLive(committee, '/suppliers'), true)
  assert.equal(canAccessLive(committee, '/supplier-applications'), false)
  assert.equal(canAccessLive(committee, '/supplier-offers'), true)
})

test('SupplierLiveWorkspace wires loading, error, 409 handling, and read-only guards', () => {
  const workspace = readSource('src/pages/administrator/SupplierLiveWorkspace.jsx')
  const app = readSource('src/App.jsx')

  assert.ok(workspace.includes("'/suppliers':"))
  assert.ok(workspace.includes("'/supplier-applications':"))
  assert.ok(workspace.includes("'/supplier-offers':"))
  assert.ok(workspace.includes('error.status === 401'))
  assert.ok(workspace.includes('error.status === 409'))
  assert.ok(workspace.includes('hasRole(user, \'ASSOCIATION_ADMIN\')'))
  assert.ok(workspace.includes('canManage={false}'))
  assert.ok(app.includes('<SupplierLiveWorkspace'))
})

test('supplierApi.createSupplier posts onboarding payload and validates initial password', async () => {
  const calls = []
  const api = createSupplierApi(async (path, options) => {
    calls.push([path, options])
    return { success: true, data: { id: 55, supplierCode: 'SUP-55', name: 'New Supplier' } }
  }, () => 'admin-jwt')

  await api.createSupplier({
    supplierCode: 'SUP-55',
    name: 'New Supplier',
    registrationNumber: 'REG-55',
    email: 'org@sup55.invalid',
    phone: '+94112345678',
    address: 'Colombo',
    contactPerson: 'Kamal Perera',
    userEmail: 'kamal@sup55.invalid',
    password: 'Password123!',
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], '/admin/suppliers')
  assert.equal(calls[0][1].method, 'POST')
  assert.equal(calls[0][1].body.supplier_code, 'SUP-55')
  assert.equal(calls[0][1].body.user_email, 'kamal@sup55.invalid')

  assert.throws(
    () => api.createSupplier({ supplierCode: 'SUP-55', password: 'short' }),
    err => err.status === 400
  )

  const userMgmtSource = readSource('src/pages/administrator/LiveUserManagement.jsx')
  assert.ok(userMgmtSource.includes('Assigned Purchasing Shop'))
  assert.ok(!userMgmtSource.includes('assignment-list contract is unavailable'))
})
