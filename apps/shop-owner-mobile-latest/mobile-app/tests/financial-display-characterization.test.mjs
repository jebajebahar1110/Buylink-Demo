import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Replace the transport before importing the real adapters; no requests are made.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './financialAmounts' && /\/paymentService\.ts$/.test(context.parentURL ?? '')) {
      return nextResolve('./financialAmounts.ts', context);
    }
    if (specifier === './apiClient' && /\/(paymentService|orderService)\.ts$/.test(context.parentURL ?? '')) {
      return { url: 'data:text/javascript,export const ApiClient = {}', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { PaymentService } = await import('../src/services/paymentService.ts');
const { OrderService } = await import('../src/services/orderService.ts');
hooks.deregister();

test('payment adapter rejects unavailable or invalid amounts and preserves valid zero', () => {
  for (const value of [undefined, null, '', ' ', 'not-money', NaN, Infinity, -Infinity, '1.001']) {
    assert.throws(() => PaymentService.adaptPaymentToUi({ id: '1', payment_amount: value }), /unavailable or invalid/);
  }
  for (const value of [0, '0.00']) {
    const result = PaymentService.adaptPaymentToUi({ id: '1', payment_amount: value });
    assert.equal(result.rawAmount, 0);
    assert.equal(result.amount, 'LKR 0.00');
  }
});

test('payment adapter displays a valid positive amount with LKR precision', () => {
  const result = PaymentService.adaptPaymentToUi({ id: '1', payment_amount: '10.50' });
  assert.equal(result.rawAmount, 10.5);
  assert.equal(result.amount, 'LKR 10.50');
});

test('order adapter keeps absent or invalid allocation amounts unavailable', () => {
  const result = OrderService.adaptOrderToUi({ id: '1', allocations: [{ id: '2', allocated_quantity: null, unit_price: 'invalid', allocated_goods_value: undefined }] });
  assert.equal(Number.isNaN(result.allocations[0].allocatedQuantity), true);
  assert.equal(Number.isNaN(result.allocations[0].unitPrice), true);
  assert.equal(result.allocations[0].goodsValue, null);
  assert.equal(result.total, null);
  assert.deepEqual(OrderService.adaptOrderToUi({ id: '2' }).allocations, []);
});

test('order adapter preserves supplied zero and allocation zero without fallback', () => {
  const result = OrderService.adaptOrderToUi({ id: '1', total_amount: '0.00', allocations: [{ id: '2', allocated_quantity: '2', unit_price: '3.00', allocated_goods_value: '0.00' }] });
  assert.equal(result.total, 0);
  assert.equal(result.allocations[0].goodsValue, 0);
});

test('order adapter does not infer missing total and retains supplied total', () => {
  const result = OrderService.adaptOrderToUi({ id: '1', allocations: [{ id: '2', allocated_quantity: '3', unit_price: '0.10' }] });
  assert.equal(result.total, null);
  const authoritative = OrderService.adaptOrderToUi({ id: '1', total_amount: '0.31', allocations: [{ id: '2', allocated_quantity: '3', unit_price: '0.10' }] });
  assert.equal(authoritative.total, 0.31);
});

test('order total distinguishes zero and positive values from unavailable inputs', () => {
  for (const value of [undefined, null, '', 'invalid', NaN, Infinity, '1.001']) {
    assert.equal(OrderService.adaptOrderToUi({ id: '1', total_amount: value }).total, null);
  }
  for (const value of [0, '0.00']) assert.equal(OrderService.adaptOrderToUi({ id: '1', total_amount: value }).total, 0);
  assert.equal(OrderService.adaptOrderToUi({ id: '1', total_amount: '12.34' }).total.toFixed(2), '12.34');
});

test('screen-level fallback is removed and invalid liability blocks display and payment', async () => {
  const app = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');
  const screen = await readFile(new URL('../src/screens/payments/PaymentInformationScreen.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /\[\{ product: 'Allocated Order Items', quantity: 1, unitPrice: 0 \}\]/);
  assert.match(screen, /financialDataInvalid/);
  assert.match(screen, /if \(financialDataInvalid\)/);
  assert.match(screen, /formatCents\(parseCents\(val\)\)/);
  assert.doesNotMatch(screen, /amountNum\.toFixed\(2\)/);
});
