import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiRequest } from '../src/services/apiClient.js';

test('supplier API client surfaces client-error messages and keeps safe fallbacks', async t => {
  const cases = [
    [409, { success: false, message: ' Quotation already submitted.\n' }, 'Quotation already submitted.'],
    [400, { success: false, message: 'Invalid quantity.' }, 'Invalid quantity.'],
    [400, { success: false, message: {} }, 'Supplier API request failed.'],
    [502, null, 'Supplier API request failed.'],
    [500, { success: false, message: 'Internal database detail' }, 'Supplier API request failed.'],
  ];

  for (const [status, payload, message] of cases) {
    await t.test(String(status), async subtest => {
      subtest.mock.method(globalThis, 'fetch', async () => ({
        ok: false,
        status,
        async json() {
          if (payload === null) throw new SyntaxError('Non-JSON response');
          return payload;
        },
      }));
      await assert.rejects(
        apiRequest('/supplier/quotations', { baseUrl: 'http://127.0.0.1:3000/api/v1' }),
        { status, message }
      );
    });
  }
});
