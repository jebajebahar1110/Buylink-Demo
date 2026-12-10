'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');
const adminSupplierService = require('../src/services/adminSupplier.service');
const rfqQuotationService = require('../src/services/rfqQuotation.service');

function setupMocks(t) {
  const organizations = [
    {
      id: 101,
      supplier_code: 'SUP-0101',
      organization_name: 'Lanka Agro Supplies',
      registration_number: 'PV-88412',
      email: 'orders@lankaagro.lk',
      phone: '+94112345678',
      address: '42 Galle Rd, Colombo',
      status: 'PENDING_APPROVAL',
      created_at: '2026-12-01T09:00:00.000Z',
      users: [
        {
          id: 11,
          full_name: 'Nimal Perera',
          email: 'nimal@lankaagro.lk',
          phone: '+94771234567',
          user_type: 'SUPPLIER_USER',
          status: 'ACTIVE',
          last_login_at: null,
          password_hash: 'secret-hash',
          token_version: 2
        }
      ],
      documents: [
        {
          id: 501,
          document_type: 'BUSINESS_REGISTRATION',
          original_file_name: 'br-cert.pdf',
          mime_type: 'application/pdf',
          status: 'SUBMITTED',
          storage_key: 'private/suppliers/101/br-cert.pdf',
          created_at: '2026-12-01T09:05:00.000Z'
        }
      ],
      approvalHistory: []
    },
    {
      id: 102,
      supplier_code: 'SUP-0102',
      organization_name: 'Ceylon Mills Ltd',
      registration_number: 'PV-99001',
      email: 'sales@ceylonmills.lk',
      phone: '+94112223344',
      address: '10 Kandy Rd',
      status: 'APPROVED',
      created_at: '2026-11-28T08:00:00.000Z',
      users: [
        {
          id: 12,
          full_name: 'Kamala Silva',
          email: 'kamala@ceylonmills.lk',
          phone: null,
          user_type: 'SUPPLIER_USER',
          status: 'ACTIVE',
          last_login_at: '2026-12-01T10:00:00.000Z'
        }
      ],
      documents: [],
      approvalHistory: [
        {
          id: 701,
          decision: 'APPROVED',
          remarks: 'Verified business details',
          reviewed_at: '2026-11-29T10:00:00.000Z',
          reviewer: { id: 1, full_name: 'Admin User', email: 'admin@buylink.lk' }
        }
      ]
    }
  ];

  const historyRows = [];

  const wrapOrg = row => ({
    ...row,
    async update(changes) {
      Object.assign(row, changes);
      Object.assign(this, changes);
      return this;
    }
  });

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected direct SQL query'));
  t.mock.method(db.sequelize, 'transaction', async (_options, work) => {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    return work(tx);
  });

  t.mock.method(db.SupplierOrganizations, 'findAndCountAll', async ({ where = {} } = {}) => {
    const rows = organizations.filter(org => {
      if (typeof where.status === 'string') {
        return org.status === where.status;
      }
      return true;
    });
    return { rows, count: rows.length };
  });

  t.mock.method(db.SupplierOrganizations, 'findOne', async ({ where = {}, transaction, lock } = {}) => {
    if (transaction) {
      assert.equal(lock, 'UPDATE');
    }
    const found = organizations.find(org => String(org.id) === String(where.id));
    return found ? wrapOrg(found) : null;
  });

  t.mock.method(db.SupplierApprovalHistory, 'create', async values => {
    const entry = { id: 800 + historyRows.length, ...values };
    historyRows.push(entry);
    const org = organizations.find(o => String(o.id) === String(values.supplier_organization_id));
    if (org) {
      org.approvalHistory.push({
        ...entry,
        reviewer: { id: values.reviewed_by, full_name: 'Admin User', email: 'admin@buylink.lk' }
      });
    }
    return entry;
  });

  return { organizations, historyRows };
}

test('adminSupplier.service lists, details, and reviews supplier applications safely', async t => {
  const { historyRows } = setupMocks(t);

  const list = await adminSupplierService.listSuppliers({ page: 1, limit: 20 });
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0].contactPerson, 'Nimal Perera');
  assert.equal(list.items[0].password_hash, undefined);

  const detail = await adminSupplierService.getSupplierDetail('101');
  assert.equal(detail.name, 'Lanka Agro Supplies');
  assert.equal(detail.documents.length, 1);
  assert.equal(detail.documents[0].originalFileName, 'br-cert.pdf');
  assert.equal(detail.documents[0].storage_key, undefined);
  assert.equal(detail.users[0].password_hash, undefined);

  const apps = await adminSupplierService.listSupplierApplications({ status: 'PENDING_APPROVAL' });
  assert.equal(apps.items.length, 1);
  assert.equal(apps.items[0].reviewAllowed, true);

  await assert.rejects(
    adminSupplierService.reviewSupplierApplication('101', { decision: 'invalid' }, { id: 1 }),
    err => err.statusCode === 400
  );

  const approved = await adminSupplierService.reviewSupplierApplication(
    '101',
    { decision: 'approve', remarks: 'All documents checked' },
    { id: 1 }
  );
  assert.equal(approved.status, 'APPROVED');
  assert.equal(approved.reviewAllowed, false);
  assert.equal(historyRows.length, 1);
  assert.equal(historyRows[0].decision, 'APPROVED');
  assert.equal(historyRows[0].reviewed_by, 1);

  await assert.rejects(
    adminSupplierService.reviewSupplierApplication('101', { decision: 'reject' }, { id: 1 }),
    err => err.statusCode === 409
  );
});

test('adminSupplier.service supports reject without inventing mandatory remarks', async t => {
  const { historyRows } = setupMocks(t);

  const rejected = await adminSupplierService.reviewSupplierApplication(
    '101',
    { decision: 'reject' },
    { id: 9 }
  );
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(historyRows[0].decision, 'REJECTED');
  assert.equal(historyRows[0].remarks, null);
});

test('listAssociationSupplierOffers enforces association cycle scope and excludes DRAFT', async t => {
  t.mock.method(db.Areas, 'findAll', async ({ where }) => {
    assert.equal(where.association_id, 10);
    return [{ id: 30 }];
  });
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 40 }]);
  t.mock.method(db.SupplierQuotations, 'findAll', async ({ where }) => {
    assert.equal(where.is_current, true);
    assert.ok(where.status);
    return [
      {
        id: 301,
        quotation_number: 'QT-2026-001',
        submitted_at: '2026-12-01T11:00:00.000Z',
        created_at: '2026-12-01T10:30:00.000Z',
        status: 'SUBMITTED',
        invitation: {
          rfq: { id: 60, rfq_number: 'RFQ-2026-01', title: 'Rice Procurement', status: 'OPEN' },
          supplierOrganization: { id: 102, supplier_code: 'SUP-0102', organization_name: 'Ceylon Mills Ltd' }
        },
        items: [
          { id: 1, offered_quantity: '10.000', unit_price: '250.00', currency_code: 'LKR' },
          { id: 2, offered_quantity: '2.500', unit_price: '100.00', currency_code: 'LKR' }
        ]
      }
    ];
  });

  await assert.rejects(
    rfqQuotationService.listAssociationSupplierOffers(10, { status: 'DRAFT' }),
    err => err.statusCode === 400
  );

  const offers = await rfqQuotationService.listAssociationSupplierOffers(10, { search: 'ceylon' });
  assert.equal(offers.items.length, 1);
  assert.equal(offers.items[0].reference, 'QT-2026-001');
  assert.equal(offers.items[0].rfqReference, 'RFQ-2026-01');
  assert.equal(offers.items[0].supplierName, 'Ceylon Mills Ltd');
  assert.equal(offers.items[0].totalAmount, '2750.00');
});

test('supplier offer preview preserves exact cents and makes invalid or fractional-cent totals unavailable', async t => {
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 30 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 40 }]);
  const rows = [];
  t.mock.method(db.SupplierQuotations, 'findAll', async () => rows);
  const preview = async items => {
    rows.splice(0, rows.length, { id: 1, status: 'SUBMITTED', items });
    return (await rfqQuotationService.listAssociationSupplierOffers(10)).items[0].totalAmount;
  };
  const line = (qty, price) => ({ offered_quantity: qty, unit_price: price, currency_code: 'LKR' });
  assert.equal(await preview([line('2.000', '0.00')]), '0.00');
  assert.equal(await preview([line(0, 0)]), '0.00');
  assert.equal(await preview([line('3.000', '0.10'), line('1.000', '0.02')]), '0.32');
  assert.equal(await preview([line('0.500', '0.01')]), null);
  assert.equal(await preview([]), null);
  for (const invalid of [undefined, null, '', ' ', 'abc', NaN, Infinity, -Infinity, '1.001']) {
    assert.equal(await preview([line('1.000', invalid)]), null);
  }
  assert.equal(await preview([line(null, '1.00')]), null);
});

test('HTTP RBAC boundaries for admin suppliers, applications, and supplier offers', async t => {
  setupMocks(t);

  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const sign = claims =>
    jwt.sign({ jti: randomUUID(), tokenVersion: 1, ...claims }, process.env.JWT_SECRET, { expiresIn: 60 });

  const adminToken = sign({ sub: '1', accountType: 'ASSOCIATION' });
  const purchasingToken = sign({ sub: '2', accountType: 'ASSOCIATION' });
  const financeToken = sign({ sub: '3', accountType: 'ASSOCIATION' });
  const committeeToken = sign({ sub: '4', accountType: 'ASSOCIATION' });
  const shopOwnerToken = sign({ sub: '5', accountType: 'ASSOCIATION' });

  const roleMap = {
    '1': 'ASSOCIATION_ADMIN',
    '2': 'PURCHASING_OFFICER',
    '3': 'FINANCE_OFFICER',
    '4': 'ASSOCIATION_COMMITTEE',
    '5': 'SHOP_OWNER'
  };

  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id),
    association_id: 10,
    full_name: 'Test User',
    password_hash: 'fixture-only',
    token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => [
    {
      role: {
        id: 1,
        role_code: roleMap[String(where.user_id)],
        permissions: []
      }
    }
  ]);
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 30 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 40 }]);
  t.mock.method(db.SupplierQuotations, 'findAll', async () => []);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  async function request(path, token, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.body ? { 'Content-Type': 'application/json' } : {})
      }
    });
    return { status: res.status, body: await res.json() };
  }

  assert.equal((await request('/admin/suppliers', null)).status, 401);
  assert.equal((await request('/admin/suppliers', shopOwnerToken)).status, 403);
  assert.equal((await request('/admin/suppliers', financeToken)).status, 200);
  assert.equal((await request('/admin/suppliers', committeeToken)).status, 200);
  assert.equal((await request('/admin/suppliers', purchasingToken)).status, 200);
  assert.equal((await request('/admin/suppliers', adminToken)).status, 200);

  assert.equal((await request('/admin/supplier-applications', purchasingToken)).status, 403);
  assert.equal((await request('/admin/supplier-applications', adminToken)).status, 200);

  const reviewForbidden = await request('/admin/supplier-applications/101/review', purchasingToken, {
    method: 'POST',
    body: JSON.stringify({ decision: 'approve' })
  });
  assert.equal(reviewForbidden.status, 403);

  const reviewOk = await request('/admin/supplier-applications/101/review', adminToken, {
    method: 'POST',
    body: JSON.stringify({ decision: 'approve', remarks: 'Approved in HTTP test' })
  });
  assert.equal(reviewOk.status, 200);
  assert.equal(reviewOk.body.data.status, 'APPROVED');

  assert.equal((await request('/purchasing/supplier-offers', financeToken)).status, 403);
  assert.equal((await request('/purchasing/supplier-offers', adminToken)).status, 200);
  assert.equal((await request('/purchasing/supplier-offers', purchasingToken)).status, 200);
  assert.equal((await request('/purchasing/supplier-offers', committeeToken)).status, 200);
});
