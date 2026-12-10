import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Only the synchronous adapter is exercised. Its transport remains offline.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './financialAmounts' && /\/paymentService\.ts$/.test(context.parentURL ?? '')) {
      return nextResolve('./financialAmounts.ts', context);
    }
    if (specifier === './apiClient' && context.parentURL?.endsWith('/paymentService.ts')) {
      return {
        url: 'data:text/javascript,export const ApiClient = globalThis.mobilePaymentTestTransport',
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
const calls = [];
globalThis.mobilePaymentTestTransport = {
  async get(path) {
    calls.push(['GET', path]);
    return { data: [{ id: '55', outstanding_advance_amount: '30.00' }] };
  },
  async post(path, body) {
    calls.push(['POST', path, body]);
    return { data: { id: '701' } };
  },
};
const { PaymentService } = await import('../src/services/paymentService.ts').finally(() => hooks.deregister());
delete globalThis.mobilePaymentTestTransport;

test('payment adapter keeps every PO ID and preserves identifiers above the safe integer range', () => {
  const payment = PaymentService.adaptPaymentToUi({
    id: '12',
    payment_amount: '0.00',
    purchase_order_id: '9007199254740993',
    purchase_order_ids: ['9007199254740993', '15'],
  });
  assert.deepEqual(payment.purchaseOrderIds, ['9007199254740993', '15']);
});

test('payment adapter handles legacy single-PO and unallocated payments', () => {
  assert.deepEqual(PaymentService.adaptPaymentToUi({ purchase_order_id: 23, payment_amount: '0.00' }).purchaseOrderIds, ['23']);
  assert.deepEqual(PaymentService.adaptPaymentToUi({ purchase_order_id: null, payment_amount: '0.00' }).purchaseOrderIds, []);
});

test('advance payments use the scoped list and submit contracts', async () => {
  const [advance] = await PaymentService.getAdvances(20, 0);
  const input = {
    shop_advance_id: advance.id,
    payment_reference_number: 'ADV-1',
    payment_method: 'CASH',
    evidence_reference: 'R-1',
    payment_amount: '30.00',
    payment_date: '2026-12-03',
  };
  assert.deepEqual(await PaymentService.submitAdvancePayment(input), { id: '701' });
  assert.deepEqual(calls, [
    ['GET', '/payments/my-shop/advances?limit=20&offset=0'],
    ['POST', '/payments/my-shop/advances', input],
  ]);
});
