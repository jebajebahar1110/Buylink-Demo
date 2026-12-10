import test from 'node:test'
import assert from 'node:assert/strict'
import { compareQuotations, comparableTotals, formatMoney } from '../src/pages/purchasing/quotationComparison.js'

const detail = { items: [{ id: 1, product_id: 10, requested_quantity: '2.000' }, { id: 2, product_id: 11, requested_quantity: '3.000' }] }
const item = (id, quantity, price, currency = 'LKR') => ({ rfq_item_id: id, offered_quantity: quantity, unit_price: price, currency_code: currency })
const quote = (id, invitation, items, revision = 1, status = 'SUBMITTED') => ({ id, invitation_id: invitation, revision_number: revision, status, items })

test('groups latest eligible supplier revisions and calculates equal totals and ties exactly', () => {
  const result = compareQuotations(detail, [quote(1, 1, [item(1, '2.000', '10.00'), item(2, '3.000', '5.00')]), quote(2, 1, [item(1, '2.000', '4.00'), item(2, '3.000', '4.00')], 2, 'REJECTED'), quote(3, 2, [item(1, '2.000', '10.00'), item(2, '3.000', '5.00')])])
  assert.equal(result.suppliers.length, 2)
  assert.equal(result.suppliers[0].quote.id, 1)
  assert.equal(formatMoney(result.suppliers[0].total, 'LKR'), 'LKR 35.00')
  assert.equal(comparableTotals(result.suppliers).savings, 0n)
})

test('excludes incomplete, non-equivalent, duplicate and mixed-currency quotations', () => {
  const result = compareQuotations(detail, [quote(1, 1, [item(1, '1.000', '2.00')]), quote(2, 2, [item(1, '2.000', '2.00'), item(2, '3.000', '3.00', 'USD')]), quote(3, 3, [item(1, '2.000', '2.00'), item(1, '2.000', '2.00')])])
  assert.ok(result.suppliers.every(s => !s.complete && s.total === null))
  assert.equal(comparableTotals(result.suppliers).low, null)
})

test('expired and non-submitted quotations are not eligible for a lowest total', () => {
  const result = compareQuotations({ items: [{ id: 1, requested_quantity: '1' }] }, [
    { ...quote(1, 1, [item(1, '1', '1.00')]), valid_until: '2000-01-01' },
    quote(2, 2, [item(1, '1', '2.00')], 1, 'ACCEPTED'),
  ])
  assert.equal(comparableTotals(result.suppliers).low, null)
})

test('does not compare totals across currencies and rounds decimal line totals to cents', () => {
  const one = { items: [{ id: 1, requested_quantity: '1.005' }] }
  const result = compareQuotations(one, [quote(1, 1, [item(1, '1.005', '10.00')]), quote(2, 2, [item(1, '1.005', '10.00', 'USD')])])
  assert.equal(result.suppliers[0].total, 1005n)
  assert.equal(comparableTotals(result.suppliers).low, 1005n)
  assert.equal(result.suppliers[1].eligible, false)
})
