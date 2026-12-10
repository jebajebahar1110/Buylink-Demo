import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  quotationLineTotal,
  roundQuotationLineAmount,
  sumRoundedQuotationTotals
} from '../src/services/quotationDraft.js';
import { mapQuotation } from '../src/services/rfqService.js';

test('PD-028: quotationDraft line and total rounding match backend BigInt cent rounding without float drift', () => {
  // 1.005 * 100 in IEEE-754 is 100.49999999999999; BigInt half-up rounding yields exact 1.01
  assert.equal(roundQuotationLineAmount('1.005', '1.00'), 1.01);
  assert.equal(roundQuotationLineAmount('1.500', '0.01'), 0.02);

  // 0.1 + 0.2 avoids 0.30000000000000004 float drift
  assert.equal(
    sumRoundedQuotationTotals([
      { offered_quantity: '0.100', unit_price: '1.00' },
      { offered_quantity: '0.200', unit_price: '1.00' }
    ]),
    0.3
  );

  const draft = {
    prices: { a: '1.00', b: '0.01' },
    offeredQuantities: { a: '1.005', b: '1.500' }
  };
  assert.equal(quotationLineTotal(draft, 'a'), 1.01);
  assert.equal(quotationLineTotal(draft, 'b'), 0.02);
  assert.equal(
    sumRoundedQuotationTotals([
      { offered_quantity: draft.offeredQuantities.a, unit_price: draft.prices.a },
      { offered_quantity: draft.offeredQuantities.b, unit_price: draft.prices.b }
    ]),
    1.03
  );
});

test('PD-028: rfqService.mapQuotation accumulates rounded per-line totals cleanly per currency', () => {
  const mapped = mapQuotation({
    id: 90,
    quotation_number: 'Q-90',
    invitation_id: 61,
    status: 'SUBMITTED',
    is_current: true,
    revision_number: 1,
    items: [
      { id: 1, rfq_item_id: 11, offered_quantity: '0.100', unit_price: '1.00', currency_code: 'LKR' },
      { id: 2, rfq_item_id: 12, offered_quantity: '0.200', unit_price: '1.00', currency_code: 'LKR' },
      { id: 3, rfq_item_id: 13, offered_quantity: '1.005', unit_price: '1.00', currency_code: 'USD' }
    ]
  });
  assert.deepEqual(mapped.totals, { LKR: 0.3, USD: 1.01 });
});

test('PD-028: QuotationRequests review and total UI use rounded quotation helpers', () => {
  const source = readFileSync(
    new URL('../src/pages/QuotationRequests/QuotationRequests.jsx', import.meta.url),
    'utf8'
  );
  assert.match(source, /sumRoundedQuotationTotals\(/);
  assert.match(source, /roundQuotationLineAmount\(line\.offered_quantity,\s*line\.unit_price\)/);
  assert.doesNotMatch(source, /line\.offered_quantity\s*\*\s*line\.unit_price/);
});
