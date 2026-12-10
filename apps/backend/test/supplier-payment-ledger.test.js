'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('../src/services/supplierPaymentLedger.service');

const invoice = {
  invoiceId: '10',
  lines: [
    { id: '11', supplier_invoice_id: '10', line_total_cents: '1000' },
    { id: '12', supplier_invoice_id: '10', line_total_cents: '1000' }
  ],
  allocations: [{ id: '20', supplier_invoice_id: '10', allocated_cents: '400' }],
  reversals: [{ id: '30', supplier_payment_allocation_id: '20', reversal_cents: '150' }]
};

function event(id, type, amount, refs = {}) {
  return {
    id, command_id: id, event_ordinal: 0, event_type: type, amount_cents: amount,
    invoice_id: '10', invoice_item_id: '11', actor_user_id: '90', ...refs
  };
}

const allocation = { allocation_id: '20' };
const reservation = { ...allocation, reservation_event_id: '2' };
const approval = { evidence_ref: 'finance-evidence-1' };
const startingEvents = [event(1, 'AUTHORIZE', 600), event(2, 'RESERVE', 400, allocation)];
const verify = event(3, 'VERIFY', 400, reservation);
const reverse = event(4, 'REVERSE', 150, { ...reservation, ...approval, reversal_id: '30' });
const release = event(5, 'RELEASE_VERIFIED', 100, { ...reservation, ...approval, causal_event_id: '4' });
const balance = events => ledger.rebuildProjection(invoice, events)[0];

test('ledger uses exact cents and preserves BIGINT amounts and identifiers', () => {
  assert.equal(ledger.parseMoney('90071992547409.93'), 9007199254740993n);
  assert.equal(ledger.formatMoney('9007199254740993'), '90071992547409.93');
  assert.throws(() => ledger.parseMoney('0.001'), /decimal LKR/);
  assert.throws(() => ledger.parseMoney('184467440737095516.16'), /BIGINT/);
  assert.throws(() => ledger.formatMoney(Number.MAX_SAFE_INTEGER + 1), /Invalid/);
  const large = ledger.validateEvent(event('9007199254740993', 'AUTHORIZE', '9007199254740993'));
  assert.equal(large.id, '9007199254740993');
  assert.equal(large.amount, 9007199254740993n);
  assert.ok(Object.isFrozen(large));
});

test('holds and authorization partition the original rounded line', () => {
  const held = event(1, 'PLACE_HOLD', 250);
  const authorized = event(2, 'AUTHORIZE', 600);
  const result = balance([held, authorized]);
  assert.equal(result.held_cents, 250n);
  assert.equal(result.authorized_cents, 600n);
  assert.equal(result.unreviewed_cents, 150n);
  assert.equal(result.remaining_capacity_cents, 600n);
  assert.throws(() => balance([held, event(2, 'AUTHORIZE', 751)]), /Inconsistent/);
  const resolved = event(3, 'RESOLVE_HOLD', 100, { causal_event_id: '1' });
  const after = balance([held, authorized, resolved, event(4, 'AUTHORIZE', 100)]);
  assert.equal(after.held_cents, 150n);
  assert.equal(after.authorized_cents, 700n);
  assert.throws(() => balance([held, event(2, 'RESOLVE_HOLD', 251, { causal_event_id: '1' })]), /open hold/);
});

test('reserve respects authorizations and cumulative allocation limits across lines', () => {
  assert.throws(() => balance([event(1, 'AUTHORIZE', 399), startingEvents[1]]), /Inconsistent/);
  const secondLine = { invoice_item_id: '12' };
  assert.throws(() => balance([
    ...startingEvents, event(3, 'AUTHORIZE', 50, secondLine),
    event(4, 'RESERVE', 1, { ...secondLine, ...allocation })
  ]), /exceeds allocation/);
  assert.throws(() => balance([
    ...startingEvents, event(3, 'VERIFY', 1, { ...secondLine, ...reservation })
  ]), /does not match line/);
  assert.throws(() => balance([event(1, 'AUTHORIZE', 10, { invoice_id: '13' })]), /outside invoice/);
});

test('pending-to-verified transfer conserves the reservation and cannot repeat', () => {
  const pending = balance(startingEvents);
  assert.equal(pending.active_pending_cents, 400n);
  const verified = balance([...startingEvents, verify]);
  assert.equal(verified.active_pending_cents, 0n);
  assert.equal(verified.active_verified_cents, 400n);
  assert.equal(verified.net_recorded_cents, 400n);
  assert.equal(verified.remaining_capacity_cents, pending.remaining_capacity_cents);
  assert.throws(() => balance([...startingEvents, verify, event(4, 'VERIFY', 1, reservation)]), /pending reservation/);
});

test('partial and full pending cancellation require evidence and release exact cents', () => {
  const first = event(3, 'CANCEL_PENDING', 100, { ...reservation, ...approval });
  const partial = balance([...startingEvents, first]);
  assert.equal(partial.active_pending_cents, 300n);
  assert.equal(partial.remaining_capacity_cents, 300n);
  const last = event(4, 'CANCEL_PENDING', 300, { ...reservation, ...approval });
  assert.equal(balance([...startingEvents, first, last]).remaining_capacity_cents, 600n);
  assert.throws(() => balance([...startingEvents, first, last,
    event(5, 'CANCEL_PENDING', 1, { ...reservation, ...approval })]), /pending reservation/);
  assert.throws(() => balance([...startingEvents, event(3, 'CANCEL_PENDING', 1, reservation)]), /Finance evidence/);
});

test('reversal affects net only, and separately approved release is bounded by its reversal', () => {
  const reversed = balance([...startingEvents, verify, reverse]);
  assert.equal(reversed.net_recorded_cents, 250n);
  assert.equal(reversed.remaining_capacity_cents, 200n);
  const released = balance([...startingEvents, verify, reverse, release]);
  assert.equal(released.net_recorded_cents, 250n);
  assert.equal(released.remaining_capacity_cents, 300n);
  assert.throws(() => balance([...startingEvents, verify, reverse,
    event(5, 'REVERSE', 1, { ...reservation, ...approval, reversal_id: '30' })]), /posted reversal row/);
  assert.throws(() => balance([...startingEvents, verify, reverse, release,
    event(6, 'RELEASE_VERIFIED', 51, { ...reservation, ...approval, causal_event_id: '4' })]), /unreleased reversal/);
  assert.throws(() => balance([...startingEvents, verify, release]), /eligible verified/);
});

test('event stream rejects duplicate identities, ordinals and invalid reference combinations', () => {
  assert.throws(() => balance([...startingEvents, startingEvents[1]]), /Duplicate or out-of-order/);
  assert.throws(() => balance([startingEvents[0],
    event(2, 'AUTHORIZE', 1, { command_id: 1 })]), /Duplicate or out-of-order/);
  assert.throws(() => ledger.validateEvent(event(1, 'UNKNOWN', 100)), /Unknown/);
  assert.throws(() => ledger.validateEvent(event(1, 'AUTHORIZE', 100, allocation)), /Invalid references/);
  assert.throws(() => ledger.validateEvent(event(1, 'RESERVE', 0, allocation)), /positive/);
});

test('command hashing is deterministic, returns a detached replay result and conflicts on a changed payload', () => {
  const payload = { lines: [{ amount: '4.00', invoice: '10' }], evidence: 'A' };
  const command = { request_hash: ledger.hashRequest(payload), result: { paymentId: '40' } };
  const replay = ledger.resolveReplay(command, { evidence: 'A', lines: [{ invoice: '10', amount: '4.00' }] });
  assert.deepEqual(replay, { replayed: true, result: { paymentId: '40' } });
  replay.result.paymentId = '50';
  assert.equal(command.result.paymentId, '40');
  assert.throws(() => ledger.resolveReplay(command, { ...payload, evidence: 'B' }), { statusCode: 409 });
  assert.deepEqual(ledger.resolveReplay(null, payload), { replayed: false });
  assert.throws(() => ledger.hashRequest({ amount: 0.1 }), /exact integers/);
});

test('projection rebuild checks parity and a correction successor cannot inherit the stream', () => {
  const events = [...startingEvents, verify, reverse, release];
  const rebuilt = ledger.rebuildProjection(invoice, events);
  assert.deepEqual(ledger.rebuildProjection(invoice, events), rebuilt);
  const stored = rebuilt.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value === 'bigint' ? value.toString() : value])));
  ledger.assertProjectionParity(rebuilt, stored);
  assert.throws(() => ledger.assertProjectionParity(rebuilt, stored.slice(0, 1)), /missing lines/);
  assert.throws(() => ledger.assertProjectionParity(rebuilt, [
    { ...stored[0], active_verified_cents: '400' }, stored[1]
  ]), /differs/);

  const successor = {
    invoiceId: '40',
    lines: [{ id: '41', supplier_invoice_id: '40', line_total_cents: '1000' }]
  };
  const [newBalance] = ledger.rebuildProjection(successor, []);
  assert.equal(newBalance.authorized_cents, 0n);
  assert.equal(newBalance.remaining_capacity_cents, 0n);
  assert.equal(newBalance.net_recorded_cents, 0n);
  assert.equal(newBalance.last_event_id, null);
  assert.throws(() => ledger.rebuildProjection(successor, [events[0]]), /outside invoice/);
});


test('capacity calculation rejects unsafe or negative balance fields before using them', () => {
  const [projected] = ledger.rebuildProjection(invoice, []);
  const fields = ['original_cents', 'authorized_cents', 'held_cents', 'active_pending_cents',
    'active_verified_cents', 'verified_gross_cents', 'reversed_cents'];
  for (const field of fields) {
    assert.throws(() => ledger.calculateCapacity({ ...projected, [field]: -1n }), /Invalid/);
  }
  const unsafe = Object.fromEntries(fields.map(field => [field, Number(projected[field])]));
  unsafe.original_cents = Number.MAX_SAFE_INTEGER + 1;
  assert.throws(() => ledger.calculateCapacity(unsafe), /Invalid/);
});

