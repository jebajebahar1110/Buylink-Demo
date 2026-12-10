import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCents, sumCents, formatCents } from '../src/services/financialAmounts.ts';

test('LKR cents distinguish invalid and unavailable values from legitimate zero', () => {
  for (const value of [undefined, null, '', ' ', 'bad', NaN, Infinity, -Infinity, '-1', '1.001']) {
    assert.equal(parseCents(value), null);
    assert.equal(formatCents(parseCents(value)), 'Unavailable');
  }
  assert.equal(formatCents(parseCents(0)), 'LKR 0.00');
  assert.equal(formatCents(parseCents('0.00')), 'LKR 0.00');
  assert.equal(formatCents(parseCents('1234.50')), 'LKR 1,234.50');
});

test('liability summation uses exact cents and fails closed on invalid inputs', () => {
  assert.equal(formatCents(sumCents(['0.10', '0.20'])), 'LKR 0.30');
  assert.equal(sumCents(['1.00', null]), null);
  assert.equal(sumCents(['1.00', 'bad']), null);
  assert.equal(formatCents(sumCents([])), 'LKR 0.00');
});

test('decimal strings retain exact cents at the supported input and aggregate boundaries', () => {
  const maximum = '9999999999999.99';
  assert.equal(parseCents(maximum), 999999999999999n);
  assert.equal(formatCents(parseCents(maximum)), 'LKR 9,999,999,999,999.99');
  assert.equal(sumCents([maximum, maximum, '0.02']), 2000000000000000n);
  assert.equal(formatCents(sumCents([maximum, maximum, '0.02'])), 'LKR 20,000,000,000,000.00');
  for (const value of ['10000000000000.00', '9007199254740991', 9007199254740991, 9007199254740992]) {
    assert.equal(parseCents(value), null, String(value));
  }
});

test('negative zero and unusual decimal representations follow the existing parser contract', () => {
  assert.equal(parseCents(-0), 0n);
  assert.equal(parseCents(JSON.parse('-0')), 0n);
  for (const value of ['-0', '-0.00', '-1.00', '1e2', '1E+2', '+1.00', '1,000.00', '.50', '1.']) {
    assert.equal(parseCents(value), null, String(value));
  }
  // JSON parsing normalizes numeric exponent notation before this helper sees it.
  assert.equal(parseCents(JSON.parse('1e2')), 10000n);
  assert.equal(parseCents('100.00'), 10000n);
});

test('an invalid entry in any position blocks an otherwise exact liability sum', () => {
  for (const invalid of [undefined, null, '', '1e2', '-0.01', '0.001', NaN, Infinity, -Infinity]) {
    assert.equal(sumCents([invalid, '1.00', '2.00']), null, String(invalid));
    assert.equal(sumCents(['1.00', invalid, '2.00']), null, String(invalid));
    assert.equal(sumCents(['1.00', '2.00', invalid]), null, String(invalid));
  }
});
