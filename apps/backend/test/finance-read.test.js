'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const service = require('../src/services/financeRead.service');

const req = { params: { purchaseOrderId: '10' }, accessScope: { associationId: 3 } };

test('invoice history is constrained to the association PO and its supplier', async t => {
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findAll', async () => []);
  t.mock.method(db.sequelize, 'transaction', (options, callback) => {
    assert.equal(options.readOnly, true);
    return callback({});
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async options => {
    assert.equal(options.include[0].include[0].include[0].where.association_id, 3);
    return { id: 10, supplier_organization_id: 8 };
  });
  t.mock.method(db.SupplierInvoices, 'findAll', async options => {
    assert.deepEqual(options.where, { purchase_order_id: 10, supplier_organization_id: 8 });
    return [{ id: 12 }];
  });
  assert.deepEqual(await service.listInvoices(req), [{ id: 12 }]);
});

test('reconciliation history stops before querying records for an out-of-scope order', async t => {
  t.mock.method(db.PurchaseOrders, 'findOne', async () => null);
  t.mock.method(db.POFinancialReconciliations, 'findAll', async () => []);
  await assert.rejects(service.listReconciliations(req), { statusCode: 404 });
  assert.equal(db.POFinancialReconciliations.findAll.mock.callCount(), 0);
});

test('listShopAdvances enforces association scope, pagination, status filter, and safe fields', async t => {
  let capturedOptions = null;
  t.mock.method(db.ShopAdvancePayments, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAndCountAll', async options => {
    capturedOptions = options;
    return {
      count: 1,
      rows: [
        {
          id: 7,
          po_allocation_id: 19,
          shop_id: 4,
          purchase_order_id: 50,
          eligible_goods_value: '100000.00',
          advance_percentage: '30.00',
          required_advance_amount: '30000.00',
          verified_paid_amount: '0.00',
          outstanding_advance_amount: '30000.00',
          status: 'PENDING',
          calculated_at: '2026-12-02T10:00:00.000Z',
          created_at: '2026-12-02T10:00:00.000Z',
          updated_at: '2026-12-02T10:00:00.000Z',
          Shop: {
            id: 4,
            shop_code: 'SH-04',
            shop_name: 'Colombo Mart',
            area: { id: 2, area_code: 'AR-02', area_name: 'Central', association_id: 3 }
          },
          PurchaseOrder: {
            id: 50,
            po_number: 'PO-50',
            po_date: '2026-12-01',
            status: 'ISSUED'
          }
        }
      ]
    };
  });

  const result = await service.listShopAdvances({
    accessScope: { associationId: 3 },
    query: { limit: '25', offset: '5', status: 'pending' }
  });

  assert.equal(capturedOptions.limit, 25);
  assert.equal(capturedOptions.offset, 5);
  assert.deepEqual(capturedOptions.where, { status: 'PENDING' });
  assert.equal(capturedOptions.include[0].include[0].where.association_id, '3');
  assert.deepEqual(result.pagination, { total: 1, limit: 25, offset: 5 });
  assert.deepEqual(result.items[0], {
    id: '7',
    po_allocation_id: '19',
    shop_id: '4',
    shop_code: 'SH-04',
    shop_name: 'Colombo Mart',
    area_name: 'Central',
    purchase_order_id: '50',
    po_number: 'PO-50',
    po_status: 'ISSUED',
    eligible_goods_value: '100000.00',
    advance_percentage: '30.00',
    required_advance_amount: '30000.00',
    verified_paid_amount: '0.00',
    outstanding_advance_amount: '30000.00',
    currency: 'LKR',
    status: 'PENDING',
    calculated_at: '2026-12-02T10:00:00.000Z',
    created_at: '2026-12-02T10:00:00.000Z',
    updated_at: '2026-12-02T10:00:00.000Z',
    payments: []
  });

  await assert.rejects(
    service.listShopAdvances({ accessScope: { associationId: 3 }, query: { limit: '101' } }),
    { statusCode: 400 }
  );
  await assert.rejects(
    service.listShopAdvances({ accessScope: { associationId: 3 }, query: { offset: '-1' } }),
    { statusCode: 400 }
  );
  await assert.rejects(
    service.listShopAdvances({ accessScope: { associationId: 3 }, query: { status: 'bad status!' } }),
    { statusCode: 400 }
  );
});
