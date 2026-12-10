'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const { calculateShopLiabilitiesForOrder } = require('../src/services/shopLiability.service');
const {
  computeEligibleExcessCents,
  createExcessRequest,
  recordCommitteeReview,
  decideExcessRequest,
  applyExcessAdjustment,
  executeExcessRefund,
  verifyExcessRefund
} = require('../src/services/shopAdvanceExcess.service');

function mockTx(t) {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', async fn => fn(tx));
  return tx;
}

test('Reconciliation: shopLiability caps original-PO advance at min(paid, required) and computeEligibleExcessCents excludes SETTLED excess', async t => {
  mockTx(t);
  t.mock.method(db.PurchaseOrders, 'findOne', async () => ({ id: '50', po_number: 'PO-50', status: 'ISSUED' }));
  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: '201' }]);
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async () => [{ id: '301', shop_id: '8', allocated_goods_value: '10000.00' }]);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAll', async () => [{ required_advance_amount: '3000.00', verified_paid_amount: '4000.00' }]);
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  let createdLiability = null;
  t.mock.method(db.ShopPOLiabilities, 'create', async data => {
    createdLiability = { id: '90', ...data };
    return createdLiability;
  });
  t.mock.method(db.AuditLogs, 'create', async () => ({}));

  const rows = await calculateShopLiabilitiesForOrder({
    params: { purchaseOrderId: '50' },
    user: { id: '40' },
    accessScope: { associationId: '1' }
  });
  assert.equal(rows[0].verified_advance_amount, '3000.00');
  assert.equal(rows[0].outstanding_amount, '7000.00');

  // If PO #1 is OPEN/PARTIALLY_PAID, full 1000.00 excess is eligible
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  const openEligible = await computeEligibleExcessCents({
    shop_id: '8',
    purchase_order_id: '50',
    required_advance_amount: '3000.00',
    verified_paid_amount: '4000.00'
  });
  assert.equal(openEligible, 100000n);

  // If PO #1 is already SETTLED having absorbed all 4000.00, eligible excess is 0
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => ({
    id: '90',
    status: 'SETTLED',
    verified_advance_amount: '4000.00'
  }));
  const settledEligible = await computeEligibleExcessCents({
    shop_id: '8',
    purchase_order_id: '50',
    required_advance_amount: '3000.00',
    verified_paid_amount: '4000.00'
  });
  assert.equal(settledEligible, 0n);
});

test('Next PO Adjustment lifecycle integrates ShopCredits, ShopAccountTransactions, Committee pre-decision comment, and maker-checker', async t => {
  mockTx(t);
  const advance = {
    id: '55',
    shop_id: '8',
    purchase_order_id: '50',
    required_advance_amount: '3000.00',
    verified_paid_amount: '4000.00',
    Shop: { id: '8', area: { association_id: '1' } }
  };
  let reqRow = null;
  let creditRow = null;
  const targetLiability = {
    id: '95',
    shop_id: '8',
    purchase_order_id: '61',
    total_paid_amount: '0.00',
    outstanding_amount: '5000.00',
    status: 'OPEN',
    last_calculated_at: new Date('2026-12-01T09:00:00.000Z'),
    async update(v) { Object.assign(this, v); }
  };
  const ledger = [];
  const audits = [];

  t.mock.method(db.ShopAdvances, 'findByPk', async () => advance);
  t.mock.method(db.ShopPOLiabilities, 'findOne', async ({ where }) =>
    where.status === 'SETTLED' ? null : (String(where.purchase_order_id) === '61' ? targetLiability : null)
  );
  t.mock.method(db.ShopAdvanceExcessRequests, 'findOne', async ({ where }) => {
    if (where.idempotency_key && reqRow?.idempotency_key === where.idempotency_key) return reqRow;
    if (where.shop_advance_id && reqRow) return reqRow;
    return null;
  });
  t.mock.method(db.ShopAdvanceExcessRequests, 'create', async data => {
    reqRow = {
      id: '801',
      ...data,
      Shop: advance.Shop,
      ShopAdvance: advance,
      async update(v) { Object.assign(this, v); }
    };
    return reqRow;
  });
  t.mock.method(db.ShopAdvanceExcessRequests, 'findByPk', async () => reqRow);
  t.mock.method(db.ShopCredits, 'create', async data => {
    creditRow = { id: '301', ...data, async update(v) { Object.assign(this, v); } };
    return creditRow;
  });
  t.mock.method(db.ShopCredits, 'findByPk', async () => creditRow);
  t.mock.method(db.ShopAccountTransactions, 'create', async data => {
    ledger.push(data);
    return data;
  });
  t.mock.method(db.AuditLogs, 'create', async data => {
    audits.push(data);
    return data;
  });

  // 1. Create request by operator 41
  const created = await createExcessRequest({
    params: { id: '55' },
    user: { id: '41' },
    accessScope: { associationId: '1' },
    body: { resolution_type: 'NEXT_PO_ADJUSTMENT', idempotency_key: 'idem-adj-801' }
  });
  assert.equal(created.excess_amount, '1000.00');
  assert.equal(created.status, 'REQUESTED');

  // 2. Committee records optional pre-decision recommendation
  await recordCommitteeReview({
    params: { id: '801' },
    user: { id: '71' },
    accessScope: { associationId: '1' },
    body: { recommendation: 'RECOMMEND_APPROVE', comment: 'Confirmed excess from PO #50' }
  });
  assert.equal(reqRow.status, 'REQUESTED');
  assert.equal(reqRow.committee_recommendation, 'RECOMMEND_APPROVE');

  // 3. Self-approval blocked (403)
  await assert.rejects(
    () => decideExcessRequest({
      params: { id: '801' },
      user: { id: '41' },
      accessScope: { associationId: '1' },
      body: { decision: 'APPROVE' }
    }),
    { statusCode: 403 }
  );

  // 4. Independent FO 42 approves -> creates ShopCredits + CREDIT ledger entry
  await decideExcessRequest({
    params: { id: '801' },
    user: { id: '42' },
    accessScope: { associationId: '1' },
    body: { decision: 'APPROVE', approval_remarks: 'Approved for next PO' }
  });
  assert.equal(reqRow.status, 'ADJUSTMENT_AVAILABLE');
  assert.equal(creditRow.available_amount, '1000.00');
  assert.equal(ledger[0].transaction_type, 'ADVANCE_EXCESS_CREDITED');
  assert.equal(ledger[0].direction, 'CREDIT');

  // 5. Committee review after FO decision blocked (409)
  await assert.rejects(
    () => recordCommitteeReview({
      params: { id: '801' },
      user: { id: '71' },
      accessScope: { associationId: '1' },
      body: { recommendation: 'COMMENT', comment: 'Too late' }
    }),
    { statusCode: 409 }
  );

  // 6. Apply adjustment to PO #61 -> consumes credit + reduces liability + DEBIT ledger entry
  await applyExcessAdjustment({
    params: { id: '801' },
    user: { id: '42' },
    accessScope: { associationId: '1' },
    body: { target_purchase_order_id: '61' }
  });
  assert.equal(reqRow.status, 'ADJUSTMENT_APPLIED');
  assert.equal(creditRow.status, 'CONSUMED');
  assert.equal(creditRow.available_amount, '0.00');
  assert.equal(targetLiability.outstanding_amount, '4000.00');
  assert.equal(targetLiability.last_calculated_at.toISOString(), '2026-12-01T09:00:00.000Z');
  assert.ok(targetLiability.updated_at instanceof Date);
  assert.equal(ledger[1].transaction_type, 'ADVANCE_ADJUSTMENT_APPLIED');
  assert.equal(ledger[1].direction, 'DEBIT');
  assert.equal(audits.length, 4);
});

test('Refund lifecycle enforces proof, maker-checker execution vs verification, and REFUNDED terminal rule', async t => {
  mockTx(t);
  const reqRow = {
    id: '802',
    shop_advance_id: '56',
    shop_id: '8',
    resolution_type: 'REFUND',
    excess_amount: '500.00',
    status: 'APPROVED',
    Shop: { id: '8', area: { association_id: '1' } },
    async update(v) { Object.assign(this, v); }
  };
  let refundRow = null;
  const ledger = [];

  t.mock.method(db.ShopAdvanceExcessRequests, 'findByPk', async () => reqRow);
  t.mock.method(db.ShopAdvanceRefunds, 'findOne', async () => null);
  t.mock.method(db.ShopAdvanceRefunds, 'create', async data => {
    refundRow = { id: '901', ...data, Shop: reqRow.Shop, async update(v) { Object.assign(this, v); } };
    return refundRow;
  });
  t.mock.method(db.ShopAdvanceRefunds, 'findByPk', async () => refundRow);
  t.mock.method(db.ShopAccountTransactions, 'create', async data => {
    ledger.push(data);
    return data;
  });
  t.mock.method(db.AuditLogs, 'create', async () => ({}));

  // Missing CASH recipient details rejected (400)
  await assert.rejects(
    () => executeExcessRefund({
      params: { id: '802' },
      user: { id: '41' },
      accessScope: { associationId: '1' },
      body: {
        refund_method: 'CASH',
        refund_reference_number: 'REF-CASH-1',
        refund_date: '2026-12-03',
        proof_reference: 'VOUCHER-1'
      }
    }),
    { statusCode: 400 }
  );

  // Execute CASH refund by operator 41
  await executeExcessRefund({
    params: { id: '802' },
    user: { id: '41' },
    accessScope: { associationId: '1' },
    body: {
      refund_method: 'CASH',
      refund_reference_number: 'REF-CASH-1',
      refund_date: '2026-12-03',
      proof_reference: 'VOUCHER-1',
      recipient_name: 'Nimal Perera',
      recipient_identification: 'NIC-881234567V'
    }
  });
  assert.equal(reqRow.status, 'REFUND_EXECUTED');
  assert.equal(refundRow.verification_status, 'PENDING_VERIFICATION');

  // Same user 41 cannot verify their own refund (403)
  await assert.rejects(
    () => verifyExcessRefund({
      params: { id: '901' },
      user: { id: '41' },
      accessScope: { associationId: '1' },
      body: { decision: 'VERIFIED' }
    }),
    { statusCode: 403 }
  );

  // Independent FO 42 verifies -> REFUNDED + DEBIT ledger entry
  await verifyExcessRefund({
    params: { id: '901' },
    user: { id: '42' },
    accessScope: { associationId: '1' },
    body: { decision: 'VERIFIED', verification_remarks: 'Signed voucher checked' }
  });
  assert.equal(refundRow.verification_status, 'REFUNDED');
  assert.equal(reqRow.status, 'REFUNDED');
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].transaction_type, 'SHOP_ADVANCE_REFUNDED');
});
