'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../src/app');

test('mounted delivery, finance and notification routes reject unauthenticated requests', async () => {
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
    for (const [method, path] of [
      ['POST', '/supplier/purchase-orders/1/delivery-batches'],
      ['POST', '/shop/1/delivery-batches/1/receipts'],
      ['GET', '/shop/1/purchase-orders/1/delivery-items'],
      ['GET', '/finance/purchase-orders/1/invoices'],
      ['GET', '/finance/purchase-orders/1/reconciliations'],
      ['POST', '/supplier/purchase-orders/1/invoices'],
      ['GET', '/finance/purchase-orders/1/invoices/1/comparison'],
      ['GET', '/finance/supplier-payments'],
      ['GET', '/finance/shop-payments'],
      ['GET', '/payments/my-shop/obligations'],
      ['GET', '/payments/my-shop'],
      ['GET', '/payments/1/my-shop-details'],
      ['GET', '/notifications'],
      ['PATCH', '/notifications/1/read']
    ]) {
      const response = await fetch(base + path, { method });
      assert.equal(response.status, 401, method + ' ' + path);
      assert.equal((await response.json()).success, false);
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('Batch 1 authenticated HTTP contracts for RFQ filtering, PO summary, Finance reads, Shop payments, and Notifications', async t => {
  const previous = process.env.JWT_SECRET;
  const secret = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const sign = sub => jwt.sign(
    { sub: String(sub), accountType: 'ASSOCIATION', jti: randomUUID(), tokenVersion: 1 },
    secret,
    { expiresIn: 60 }
  );
  const purchasingToken = sign(10);
  const financeToken = sign(20);
  const shopToken = sign(30);
  const unpermittedFinanceToken = sign(21);

  t.mock.method(db.sequelize, 'query', async () => assert.fail('Unexpected DB query'));
  t.mock.method(db.sequelize, 'transaction', async (optsOrCb, maybeCb) => {
    const cb = typeof optsOrCb === 'function' ? optsOrCb : maybeCb;
    return cb({ LOCK: { UPDATE: 'UPDATE' } });
  });
  t.mock.method(db.RevokedTokens, 'findOne', async () => null);
  t.mock.method(db.Users, 'findOne', async ({ where }) => ({
    id: Number(where.id), association_id: 5, full_name: 'HTTP Fixture User', token_version: 1
  }));
  t.mock.method(db.UserRoles, 'findAll', async ({ where }) => {
    const uid = Number(where.user_id);
    if (uid === 10) {
      return [{ role: { id: 1, role_code: 'PURCHASING_OFFICER', permissions: [{ permission_code: 'quotations.view' }, { permission_code: 'purchase_orders.view' }] } }];
    }
    if (uid === 20) {
      return [{ role: { id: 2, role_code: 'FINANCE_OFFICER', permissions: [{ permission_code: 'supplier_payments.view' }, { permission_code: 'shop_payments.view' }] } }];
    }
    if (uid === 21) {
      return [{ role: { id: 2, role_code: 'FINANCE_OFFICER', permissions: [] } }];
    }
    return [{ role: { id: 3, role_code: 'SHOP_OWNER', permissions: [{ permission_code: 'shop.orders.read' }, { permission_code: 'shop.payments.read' }] } }];
  });

  let shopAssignments = [{ shop_id: 77 }];
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => shopAssignments);
  t.mock.method(db.Shops, 'findAll', async () => [{ id: 77, status: 'ACTIVE' }]);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.Areas, 'findAll', async () => [{ id: 1 }]);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: 2 }]);
  t.mock.method(db.RFQs, 'findAll', async () => [{ id: 60 }]);
  t.mock.method(db.RFQs, 'findOne', async () => ({ id: 60, status: 'OPEN', supplierInvitations: [{ id: 5 }] }));

  const { Op } = db.Sequelize;
  t.mock.method(db.SupplierQuotations, 'findAll', async options => {
    assert.equal(options.where.is_current, true);
    assert.equal(options.where.status[Op.ne], 'DRAFT');
    return [{ id: 901, invitation_id: 5, status: 'SUBMITTED', is_current: true }];
  });

  t.mock.method(db.PurchaseOrders, 'findAll', async options => {
    if (options.include?.some(i => i.as === 'items')) {
      return [{ id: 70, po_number: 'PO-70', status: 'ISSUED' }];
    }
    return [{ id: 70, po_number: 'PO-70', status: 'ISSUED' }];
  });
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({
    id: 70, po_number: 'PO-70', status: 'ISSUED', rfq: { id: 60, purchasing_cycle_id: 2 }, items: []
  }));
  t.mock.method(db.PurchaseOrderSupplierResponses, 'findAll', async () => [
    { id: 1, purchase_order_id: 70, response_type: 'ACKNOWLEDGEMENT', response_status: 'ACKNOWLEDGED', responded_at: '2026-12-03T08:00:00Z' }
  ]);
  t.mock.method(db.DeliverySchedules, 'findAll', async () => [
    { id: 2, purchase_order_id: 70, batches: [{ id: 3, batch_number: 1, delivery_reference: 'DEL-3', status: 'DISPATCHED', dispatched_at: '2026-12-03T09:00:00Z' }] }
  ]);

  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async () => [
    {
      id: 311,
      supplier_payment_transaction_id: 301,
      supplier_invoice_id: 401,
      allocated_amount: '150.00',
      SupplierInvoice: {
        id: 401,
        purchase_order_id: 70,
        invoice_number: 'INV-401',
        invoice_total: '150.00',
        invoice_status: 'VERIFIED',
        PurchaseOrder: { id: 70, po_number: 'PO-70', status: 'ISSUED' }
      }
    }
  ]);
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async () => []);
  t.mock.method(db.SupplierPaymentTransactions, 'findAndCountAll', async () => ({
    count: 1,
    rows: [{
      id: 301,
      supplier_organization_id: 9,
      payment_number: 'SP-301',
      payment_status: 'VERIFIED',
      payment_amount: '150.00',
      payment_method: 'BANK_TRANSFER',
      SupplierOrganization: { id: 9, supplier_code: 'SUP-9', organization_name: 'Supplier Nine' }
    }]
  }));
  t.mock.method(db.ShopPaymentTransactions, 'findAll', async () => [
    {
      id: 501,
      shop_id: 77,
      transaction_number: 'TX-501',
      payment_method: 'CASH',
      payment_amount: '40.00',
      payment_date: '2026-12-03',
      verification_status: 'PENDING',
      remarks: 'HTTP Shop Payment'
    }
  ]);
  t.mock.method(db.ShopPaymentTransactions, 'findAndCountAll', async () => ({
    count: 1,
    rows: [{
      id: 501,
      shop_id: 77,
      transaction_number: 'TX-501',
      payment_method: 'CASH',
      payment_amount: '40.00',
      payment_date: '2026-12-03',
      verification_status: 'PENDING',
      remarks: 'HTTP Shop Payment',
      Shop: { id: 77, shop_code: 'S-77', shop_name: 'Corner Shop', area: { area_name: 'Central', association_id: 5 } }
    }]
  }));
  t.mock.method(db.ShopPaymentAllocations, 'findAll', async () => [
    {
      id: 511,
      shop_payment_transaction_id: 501,
      shop_po_liability_id: 801,
      allocation_purpose: 'FINAL_SETTLEMENT',
      allocated_amount: '40.00',
      ShopPOLiability: { id: 801, purchase_order_id: 70, PurchaseOrder: { id: 70, po_number: 'PO-70' } }
    }
  ]);

  const notifRow = {
    id: 601,
    user_id: 30,
    delivery_status: 'SENT',
    read_at: null,
    Notification: {
      id: 701,
      notification_type: 'PAYMENT_REMINDER',
      title: 'Payment pending',
      message: JSON.stringify({ association_id: 5, shop_id: 77 }),
      priority: 'NORMAL',
      creator: { id: 20, association_id: 5 }
    },
    async update(values) { Object.assign(this, values); }
  };
  t.mock.method(db.NotificationRecipients, 'findAll', async () => [notifRow]);
  t.mock.method(db.NotificationRecipients, 'findOne', async ({ where }) =>
    String(where.notification_id) === '701' && String(where.user_id) === '30' ? notifRow : null
  );

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';

  const call = async (path, token, method = 'GET') => {
    const res = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token } });
    return { status: res.status, body: await res.json() };
  };

  // 1. RFQ draft exclusion
  const rfqQuotes = await call('/rfqs/60/quotations', purchasingToken);
  assert.equal(rfqQuotes.status, 200);
  assert.equal(rfqQuotes.body.data.length, 1);

  // 2. Association PO acknowledgement + dispatch summary + shop PO preserved
  const assocPos = await call('/purchase-orders', purchasingToken);
  assert.equal(assocPos.status, 200);
  assert.equal(assocPos.body.data[0].acknowledgement.response_status, 'ACKNOWLEDGED');
  assert.ok(assocPos.body.data[0].dispatch_summary);

  const assocPoDetail = await call('/purchase-orders/70', purchasingToken);
  assert.equal(assocPoDetail.status, 200);
  assert.equal(assocPoDetail.body.data.acknowledgement.response_status, 'ACKNOWLEDGED');

  const shopPos = await call('/purchase-orders/my-shop', shopToken);
  assert.equal(shopPos.status, 200);
  assert.equal(shopPos.body.data[0].acknowledgement, undefined);

  // 3. Finance supplier/shop payment endpoints RBAC + validation + filtering
  assert.equal((await call('/finance/supplier-payments', purchasingToken)).status, 403);
  assert.equal((await call('/finance/supplier-payments', unpermittedFinanceToken)).status, 403);
  assert.equal((await call('/finance/shop-payments', unpermittedFinanceToken)).status, 403);
  assert.equal((await call('/finance/supplier-payments?purchase_order_id=bad', financeToken)).status, 400);
  assert.equal((await call('/finance/shop-payments?verification_status=BAD', financeToken)).status, 400);

  const finSupp = await call('/finance/supplier-payments?purchase_order_id=70&verification_status=VERIFIED', financeToken);
  assert.equal(finSupp.status, 200);
  assert.equal(finSupp.body.data.items.length, 1);

  const finShop = await call('/finance/shop-payments?purchase_order_id=70&verification_status=PENDING', financeToken);
  assert.equal(finShop.status, 200);
  assert.equal(finShop.body.data.items.length, 1);

  // 4. Shop Owner enriched payment list
  const myShopPayments = await call('/payments/my-shop', shopToken);
  assert.equal(myShopPayments.status, 200);
  assert.equal(myShopPayments.body.data[0].remarks, 'HTTP Shop Payment');
  assert.equal(myShopPayments.body.data[0].purchase_order_id, '70');
  assert.equal(myShopPayments.body.data[0].allocations.length, 1);

  // 5. Notifications list & markRead + scoping
  const notifList = await call('/notifications?unread=true', shopToken);
  assert.equal(notifList.status, 200);
  assert.equal(notifList.body.data.items.length, 1);
  assert.equal(notifList.body.data.unread_count, 1);

  const markOk = await call('/notifications/701/read', shopToken, 'PATCH');
  assert.equal(markOk.status, 200);
  assert.equal(markOk.body.data.read, true);

  assert.equal((await call('/notifications/999/read', shopToken, 'PATCH')).status, 404);

  shopAssignments = [];
  assert.equal((await call('/notifications', shopToken)).status, 403);
});
