'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const {
  calculateShopAdvancesForIssuedOrder,
  submitShopAdvancePayment,
  verifyShopAdvancePayment,
  escalateOverdueAdvanceVerifications
} = require('../src/services/shopAdvance.service');

function mockTx(t) {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', async fn => fn(tx));
  return tx;
}

test('calculateShopAdvancesForIssuedOrder computes 30% BigInt cents with half-up rounding and idempotency', async t => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const existingByAlloc = new Map([['101', { id: '501', po_allocation_id: '101' }]]);
  const createdAdvances = [];
  const createdHistory = [];
  const audits = [];

  t.mock.method(db.ShopAdvances, 'findOne', async ({ where }) => existingByAlloc.get(String(where.po_allocation_id)) || null);
  t.mock.method(db.ShopAdvances, 'create', async data => {
    const row = { id: String(500 + createdAdvances.length + 2), ...data };
    createdAdvances.push(row);
    return row;
  });
  t.mock.method(db.ShopAdvanceHistory, 'create', async data => {
    createdHistory.push(data);
    return data;
  });
  t.mock.method(db.AuditLogs, 'create', async data => {
    audits.push(data);
    return data;
  });

  const allocations = [
    { id: '101', shop_id: '8', allocated_goods_value: '100.00' }, // idempotent skip
    { id: '102', shop_id: '9', allocated_goods_value: '100.05' }, // 10005 * 30 + 50 = 300200 / 100 = 3002 -> 30.02
    { id: '103', shop_id: '10', allocated_goods_value: '0.05' }   // 5 * 30 + 50 = 200 / 100 = 2 -> 0.02
  ];

  const result = await calculateShopAdvancesForIssuedOrder({ id: '77' }, allocations, '12', tx, new Date('2026-12-03T06:00:00.000Z'));
  assert.equal(result.length, 3);
  assert.equal(createdAdvances.length, 2);
  assert.equal(createdAdvances[0].required_advance_amount, '30.02');
  assert.equal(createdAdvances[0].outstanding_advance_amount, '30.02');
  assert.equal(createdAdvances[0].verified_paid_amount, '0.00');
  assert.equal(createdAdvances[0].status, 'PENDING');
  assert.equal(createdAdvances[1].required_advance_amount, '0.02');
  assert.equal(createdHistory.length, 2);
  assert.equal(createdHistory[0].calculation_version, 1);
  assert.equal(audits.length, 2);
  assert.equal(audits[0].action, 'SHOP_ADVANCE_CALCULATED');
});

test('submitShopAdvancePayment accepts BANK_TRANSFER and CASH, rejects CHEQUE, and blocks overpayment/scope mismatch', async t => {
  mockTx(t);
  const advance = {
    id: '55',
    shop_id: '8',
    required_advance_amount: '30.00',
    verified_paid_amount: '0.00',
    outstanding_advance_amount: '30.00'
  };
  const created = [];
  const audits = [];

  t.mock.method(db.ShopAdvances, 'findByPk', async id => (String(id) === '55' ? advance : null));
  t.mock.method(db.ShopAdvancePayments, 'findOne', async ({ where }) =>
    created.find(p => p.payment_reference_number === where.payment_reference_number) || null
  );
  t.mock.method(db.ShopAdvancePayments, 'findAll', async () =>
    created.filter(p => p.verification_status === 'PENDING')
  );
  t.mock.method(db.ShopAdvancePayments, 'create', async data => {
    const row = { id: String(created.length + 1), ...data };
    created.push(row);
    return row;
  });
  t.mock.method(db.AuditLogs, 'create', async data => audits.push(data));

  const baseReq = { user: { id: '30' }, shopId: '8' };

  await assert.rejects(
    () => submitShopAdvancePayment({
      ...baseReq,
      body: {
        shop_advance_id: '55',
        payment_reference_number: 'ADV-CHQ-1',
        payment_method: 'CHEQUE',
        evidence_reference: 'CHQ-991',
        payment_amount: '10.00',
        payment_date: '2026-12-03'
      }
    }),
    { statusCode: 400, message: /CHEQUE is not accepted/ }
  );

  await assert.rejects(
    () => submitShopAdvancePayment({
      ...baseReq,
      body: {
        shop_advance_id: '55',
        payment_reference_number: 'ADV-BNK-0',
        payment_method: 'BANK_TRANSFER',
        evidence_reference: '   ',
        payment_amount: '10.00',
        payment_date: '2026-12-03'
      }
    }),
    { statusCode: 400 }
  );

  await assert.rejects(
    () => submitShopAdvancePayment({
      ...baseReq,
      shopId: '99',
      body: {
        shop_advance_id: '55',
        payment_reference_number: 'ADV-BNK-1',
        payment_method: 'BANK_TRANSFER',
        evidence_reference: 'TX-PROOF-100',
        payment_amount: '10.00',
        payment_date: '2026-12-03'
      }
    }),
    { statusCode: 403 }
  );

  const bankPayment = await submitShopAdvancePayment({
    ...baseReq,
    body: {
      shop_advance_id: '55',
      payment_reference_number: 'ADV-BNK-1',
      payment_method: 'BANK_TRANSFER',
      evidence_reference: 'TX-PROOF-100',
      payment_amount: '20.00',
      payment_date: '2026-12-03'
    }
  });
  assert.equal(bankPayment.verification_status, 'PENDING');

  const cashPayment = await submitShopAdvancePayment({
    ...baseReq,
    body: {
      shop_advance_id: '55',
      payment_reference_number: 'ADV-CSH-1',
      payment_method: 'CASH',
      evidence_reference: 'ASSOC-RCPT-200',
      payment_amount: '10.00',
      payment_date: '2026-12-03'
    }
  });
  assert.equal(cashPayment.verification_status, 'PENDING');

  await assert.rejects(
    () => submitShopAdvancePayment({
      ...baseReq,
      body: {
        shop_advance_id: '55',
        payment_reference_number: 'ADV-CSH-2',
        payment_method: 'CASH',
        evidence_reference: 'ASSOC-RCPT-201',
        payment_amount: '1.00',
        payment_date: '2026-12-03'
      }
    }),
    { statusCode: 409 }
  );
  assert.equal(audits.length, 2);
});

test('verifyShopAdvancePayment updates ShopAdvances only on VERIFIED and requires remarks on REJECTED', async t => {
  mockTx(t);
  const advance = {
    id: '55',
    shop_id: '8',
    Shop: { id: '8', area: { association_id: '1' } },
    required_advance_amount: '30.00',
    verified_paid_amount: '0.00',
    outstanding_advance_amount: '30.00',
    status: 'PENDING',
    async update(values) { Object.assign(this, values); }
  };
  const payment = {
    id: '10',
    shop_advance_id: '55',
    payment_amount: '30.00',
    verification_status: 'PENDING',
    async update(values) { Object.assign(this, values); }
  };

  t.mock.method(db.ShopAdvancePayments, 'findByPk', async () => payment);
  t.mock.method(db.ShopAdvances, 'findByPk', async () => advance);
  t.mock.method(db.AuditLogs, 'create', async () => ({}));

  const req = { user: { id: '40' }, associationId: '1', params: { id: '10' } };

  await assert.rejects(
    () => verifyShopAdvancePayment({ ...req, body: { decision: 'REJECTED', verification_remarks: '' } }),
    { statusCode: 400 }
  );

  const verified = await verifyShopAdvancePayment({
    ...req,
    body: { decision: 'VERIFIED', verification_remarks: 'Bank statement matched' }
  });
  assert.equal(verified.payment.verification_status, 'VERIFIED');
  assert.equal(verified.advance.verified_paid_amount, '30.00');
  assert.equal(verified.advance.outstanding_advance_amount, '0.00');
  assert.equal(verified.advance.status, 'VERIFIED');

  await assert.rejects(
    () => verifyShopAdvancePayment({ ...req, body: { decision: 'VERIFIED' } }),
    { statusCode: 409 }
  );
});

test('escalateOverdueAdvanceVerifications notifies FINANCE_OFFICER once and logs missing-recipient safely', async t => {
  mockTx(t);
  const now = new Date('2026-12-03T12:00:00.000Z');
  const overduePayment = {
    id: '701',
    shop_advance_id: '55',
    shop_id: '8',
    payment_reference_number: 'ADV-701',
    payment_amount: '30.00',
    submitted_by: '30',
    created_at: new Date('2026-12-02T11:00:00.000Z'),
    escalation_notified_at: null,
    Shop: { id: '8', area: { association_id: '1' }, shop_name: 'Lanka Mart' },
    async update(values) { Object.assign(this, values); }
  };

  let financeUsers = [];
  const notifications = [];
  const recipients = [];
  const audits = [];

  t.mock.method(db.ShopAdvancePayments, 'findAll', async () =>
    overduePayment.escalation_notified_at ? [] : [overduePayment]
  );
  t.mock.method(db.Users, 'findAll', async () => financeUsers);
  t.mock.method(db.Notifications, 'create', async data => {
    const row = { id: '9001', ...data };
    notifications.push(row);
    return row;
  });
  t.mock.method(db.NotificationRecipients, 'bulkCreate', async rows => {
    recipients.push(...rows);
    return rows;
  });
  t.mock.method(db.AuditLogs, 'create', async data => {
    audits.push(data);
    return data;
  });

  // 1) Missing recipient: must NOT set escalation_notified_at
  const missingSummary = await escalateOverdueAdvanceVerifications({ now });
  assert.equal(missingSummary.escalated_count, 0);
  assert.equal(missingSummary.missing_recipient_count, 1);
  assert.equal(overduePayment.escalation_notified_at, null);
  assert.equal(audits[0].action, 'SHOP_ADVANCE_ESCALATION_MISSING_RECIPIENT');

  // 2) Active FINANCE_OFFICER present: notifies and sets escalation_notified_at
  financeUsers = [{ id: '41' }, { id: '42' }];
  const escalatedSummary = await escalateOverdueAdvanceVerifications({ now });
  assert.equal(escalatedSummary.escalated_count, 1);
  assert.equal(notifications.length, 1);
  assert.equal(recipients.length, 2);
  assert.ok(overduePayment.escalation_notified_at instanceof Date);

  // 3) Re-run is idempotent
  const secondRun = await escalateOverdueAdvanceVerifications({ now });
  assert.equal(secondRun.escalated_count, 0);
});
