'use strict';

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function recordId(value) {
  if (!['string', 'number', 'bigint'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isSafeInteger(value)) ||
      !/^[1-9]\d{0,19}$/.test(String(value)) || BigInt(value) > 18446744073709551615n) {
    fail('Invalid record ID.');
  }
  return String(value);
}

function fixed(value, scale, digits) {
  const match = typeof value === 'string' &&
    new RegExp('^(\\d{1,' + digits + '})(?:\\.(\\d{1,' + scale + '}))?$').exec(value);
  if (!match) fail('Invalid decimal string.');
  return BigInt(match[1] + (match[2] || '').padEnd(scale, '0'));
}

function format(value, scale) {
  const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, '0');
  return (value < 0n ? '-' : '') + digits.slice(0, -scale) + '.' + digits.slice(-scale);
}

// A JSON numeric zero is exact and must not be confused with a missing value.
// Other numeric inputs retain the decimal-string contract to avoid binary rounding.
const money = value => fixed(value === 0 ? '0' : value, 2, 13);
const quantity = value => fixed(value, 3, 9);

module.exports = { fail, recordId, format, money, quantity };
