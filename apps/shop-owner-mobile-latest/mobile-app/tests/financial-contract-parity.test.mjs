import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { formatCents, parseCents, sumCents } from '../src/services/financialAmounts.ts';
import { loadRelatedRecords } from '../src/services/loadRelatedRecords.ts';

// Replace transport before loading the real service; fixtures never leave this process.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './financialAmounts' && /\/paymentService\.ts$/.test(context.parentURL ?? '')) {
      return nextResolve('./financialAmounts.ts', context);
    }
    if (specifier === './apiClient' && /\/paymentService\.ts$/.test(context.parentURL ?? '')) {
      return {
        url: 'data:text/javascript,export const ApiClient = { get: async path => globalThis.__financialParityGet(path) }',
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
const { PaymentService } = await import('../src/services/paymentService.ts');
hooks.deregister();
globalThis.__financialParityGet = async () => { throw new Error('Fixture not installed'); };

test('financial summary preserves unavailable liabilities and exact pending allocations', async t => {
  const data = {
    currency: 'LKR',
    liability: { status: 'unavailable', reason: 'unverified', total: null, paid: null, outstanding: null },
    pending: { status: 'available', reason: null, by_liability: [{ shop_po_liability_id: '7', amount: '0.51' }] },
    gross_pending: { status: 'available', by_liability: [{ shop_po_liability_id: '7', amount: '0.51' }] },
    reversal_evidence: { status: 'available', entries: [] },
    payment_guidance: { status: 'unavailable', reason: 'unverified', amount: null },
  };
  t.mock.method(globalThis, '__financialParityGet', async path => {
    assert.equal(path, '/payments/my-shop/financial-summary');
    return { success: true, data };
  });
  assert.deepEqual(await PaymentService.getFinancialSummary(), data);
  data.gross_pending.by_liability[0].amount = 'invalid';
  await assert.rejects(PaymentService.getFinancialSummary(), /invalid/i);
  data.gross_pending.by_liability[0].amount = '0.51';
  data.pending.by_liability[0].amount = 'invalid';
  await assert.rejects(PaymentService.getFinancialSummary(), /invalid/i);
});

test('financial summary preserves linked reversal evidence without deriving a net amount', async t => {
  const data = {
    currency: 'LKR',
    liability: { status: 'unavailable', reason: 'unverified', total: null, paid: null, outstanding: null },
    pending: { status: 'unavailable', reason: 'reversal', by_liability: null },
    gross_pending: { status: 'available', by_liability: [{ shop_po_liability_id: '7', amount: '1.00' }] },
    reversal_evidence: { status: 'available', entries: [{ reversal_id: '4', shop_payment_transaction_id: '5',
      shop_payment_allocation_id: '6', shop_po_liability_id: '7', original_allocation_amount: '1.00', reversal_amount: '0.25' }] },
    payment_guidance: { status: 'unavailable', reason: 'unverified', amount: null },
  };
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data }));
  const result = await PaymentService.getFinancialSummary();
  assert.deepEqual(result.gross_pending, { status: 'available', by_liability: [{ shop_po_liability_id: '7', amount: '1.00' }] });
  assert.deepEqual(result.reversal_evidence.entries, data.reversal_evidence.entries);
  assert.equal(result.pending.by_liability, null);
  data.reversal_evidence.entries[0].reversal_amount = 'NaN';
  await assert.rejects(PaymentService.getFinancialSummary(), /invalid/i);
});

test('financial summary accepts valid available liability and payment_guidance while rejecting mismatched or malformed fields', async t => {
  const validAvailable = {
    currency: 'LKR',
    liability: { status: 'available', reason: null, total: '250.50', paid: '100.00', outstanding: '150.50' },
    pending: { status: 'available', reason: null, by_liability: [{ shop_po_liability_id: '7', amount: '50.00' }] },
    gross_pending: { status: 'available', by_liability: [{ shop_po_liability_id: '7', amount: '50.00' }] },
    reversal_evidence: { status: 'available', entries: [] },
    payment_guidance: { status: 'available', reason: null, amount: '100.50' },
  };
  let payload = structuredClone(validAvailable);
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data: payload }));
  assert.deepEqual(await PaymentService.getFinancialSummary(), validAvailable);

  const invalidMutations = [
    p => { p.liability.total = null; },
    p => { p.liability.paid = null; },
    p => { p.liability.outstanding = '12.345'; },
    p => { p.liability.status = 'unknown'; },
    p => { p.payment_guidance.amount = null; },
    p => { p.payment_guidance.amount = '-1.00'; },
    p => { p.payment_guidance.status = 'unknown'; },
    p => { p.liability = { status: 'unavailable', reason: 'x', total: null, paid: '0.00', outstanding: null }; },
    p => { p.liability = { status: 'unavailable', reason: 'x', total: null, paid: null, outstanding: '0.00' }; },
    p => { p.payment_guidance = { status: 'unavailable', reason: 'x', amount: '10.00' }; },
  ];

  for (const mutate of invalidMutations) {
    payload = structuredClone(validAvailable);
    mutate(payload);
    await assert.rejects(PaymentService.getFinancialSummary(), /Invalid shop financial summary\./);
  }
});

test('backend-shaped liability decimal fields retain exact cents through the Mobile client', async t => {
  const row = {
    id: 1, shop_id: 2, purchase_order_id: 3,
    allocated_goods_value: '100.10', allocated_transport_amount: '0.20',
    other_charges: '0.00', total_liability: '100.30',
    verified_advance_amount: '0.10', total_paid_amount: '0.20',
    outstanding_amount: '100.00', status: 'PARTIALLY_PAID',
  };
  t.mock.method(globalThis, '__financialParityGet', async path => {
    assert.equal(path, '/payments/my-shop/obligations');
    return { success: true, data: [row] };
  });
  const [liability] = await PaymentService.getObligations();
  assert.equal(formatCents(parseCents(liability.total_liability)), 'LKR 100.30');
  assert.equal(formatCents(sumCents([liability.verified_advance_amount, liability.total_paid_amount])), 'LKR 0.30');
  assert.equal(formatCents(parseCents(liability.outstanding_amount)), 'LKR 100.00');
});

test('backend-shaped payment retains zero and positive decimal amounts through the Mobile adapter', async t => {
  const rows = [
    { id: 1, payment_amount: '0.00', verification_status: 'VERIFIED' },
    { id: 2, payment_amount: '1234.50', verification_status: 'PENDING' },
  ];
  t.mock.method(globalThis, '__financialParityGet', async path => {
    assert.equal(path, '/payments/my-shop');
    return { success: true, data: rows };
  });
  const payments = await PaymentService.getPayments();
  assert.equal(PaymentService.adaptPaymentToUi(payments[0]).amount, 'LKR 0.00');
  assert.equal(PaymentService.adaptPaymentToUi(payments[1]).amount, 'LKR 1,234.50');
  assert.equal(PaymentService.adaptPaymentToUi(payments[1]).status, 'Pending');
});

test('a null obligations payload is rejected as unavailable, not treated as an empty list', async t => {
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data: null }));
  await assert.rejects(PaymentService.getObligations(), /invalid|unavailable/i);
});

test('a null payments payload is rejected as unavailable, not treated as an empty list', async t => {
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data: null }));
  await assert.rejects(PaymentService.getPayments(), /invalid|unavailable/i);
});

test('financial list clients preserve valid empty arrays and reject missing or non-array payloads', async t => {
  let payload = [];
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data: payload }));
  assert.deepEqual(await PaymentService.getObligations(), []);
  assert.deepEqual(await PaymentService.getPayments(), []);
  for (const value of [undefined, {}, 'invalid', 0]) {
    payload = value;
    await assert.rejects(PaymentService.getObligations(), /invalid|unavailable/i);
    await assert.rejects(PaymentService.getPayments(), /invalid|unavailable/i);
  }
});

test('invalid liability fields reject the entire response instead of enabling a partial sum', async t => {
  let amount = '0.00';
  t.mock.method(globalThis, '__financialParityGet', async () => ({
    success: true, data: [{ total_liability: '1.00', total_paid_amount: amount, outstanding_amount: '1.00' }],
  }));
  assert.equal((await PaymentService.getObligations())[0].total_paid_amount, '0.00');
  for (const value of [undefined, null, '', 'invalid', '1.001', NaN, Infinity]) {
    amount = value;
    await assert.rejects(PaymentService.getObligations(), /invalid|unavailable/i);
  }
});

test('full default pages fail closed when financial list completeness cannot be established', async t => {
  let rows = Array.from({ length: 49 }, () => ({
    total_liability: '0.00', total_paid_amount: '0.00', outstanding_amount: '0.00',
  }));
  t.mock.method(globalThis, '__financialParityGet', async () => ({ success: true, data: rows }));
  assert.equal((await PaymentService.getObligations()).length, 49);
  assert.equal((await PaymentService.getPayments()).length, 49);
  for (const size of [50, 51]) {
    rows = Array.from({ length: size }, () => ({
      total_liability: '0.00', total_paid_amount: '0.00', outstanding_amount: '0.00',
    }));
    await assert.rejects(PaymentService.getObligations(), /incomplete|unavailable/i);
    await assert.rejects(PaymentService.getPayments(), /incomplete|unavailable/i);
  }
});

test('unavailable payments or invalid liabilities reach the existing independent error paths', async t => {
  let paymentData = null;
  let liabilityData = [{ total_liability: '1.00', total_paid_amount: '0.00', outstanding_amount: '1.00' }];
  t.mock.method(globalThis, '__financialParityGet', async path => ({
    success: true, data: path.includes('/obligations') ? liabilityData : paymentData,
  }));
  let result = await loadRelatedRecords(() => PaymentService.getPayments(), () => PaymentService.getObligations());
  assert.equal(result.primary.status, 'rejected');
  assert.equal(result.related.status, 'fulfilled');
  paymentData = [];
  liabilityData = [{ total_liability: null, total_paid_amount: '0.00', outstanding_amount: '1.00' }];
  result = await loadRelatedRecords(() => PaymentService.getPayments(), () => PaymentService.getObligations());
  assert.equal(result.primary.status, 'fulfilled');
  assert.equal(result.related.status, 'rejected');
});
