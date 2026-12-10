import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadRelatedRecords } from '../src/services/loadRelatedRecords.ts';

test('secondary failure preserves primary records and differs from an empty result', async () => {
  const error = new Error('fixture');
  const records = [{ id: '7' }];
  const result = await loadRelatedRecords(async () => records, async () => { throw error; });
  assert.equal(result.primary.value, records);
  assert.equal(result.related.status, 'rejected');
  assert.equal(result.related.reason, error);
  const retry = await loadRelatedRecords(async () => records, async () => []);
  assert.deepEqual(retry.related, { status: 'fulfilled', value: [] });
});

test('primary failure does not erase successful related data', async () => {
  const result = await loadRelatedRecords(() => { throw new Error('fixture'); }, async () => [{ id: '9' }]);
  assert.equal(result.primary.status, 'rejected');
  assert.deepEqual(result.related.value, [{ id: '9' }]);
});

test('screens distinguish errors from empty data and expose retry', async () => {
  const files = [
    ['deliveries/MyDeliveriesScreen.tsx', /!isLoading && !loadError && visibleDeliveries.length === 0/],
    ['payments/PaymentHistoryScreen.tsx', /!isLoading && !loadError && samplePayments.length === 0/],
    ['payments/PaymentInformationScreen.tsx', /!isLoadingPayments && !obligationsLoadError && !financialDataInvalid && !paymentLoadError/],
  ];
  for (const [path, guard] of files) {
    const source = await readFile(new URL('../src/screens/' + path, import.meta.url), 'utf8');
    assert.match(source, guard);
    assert.match(source, /onPress=\{onRetry\}/);
  }
});
