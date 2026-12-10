'use strict';

const { createHash } = require('node:crypto');

const EVENT_TYPES = Object.freeze([
  'AUTHORIZE', 'PLACE_HOLD', 'RESOLVE_HOLD', 'RESERVE',
  'VERIFY', 'CANCEL_PENDING', 'REVERSE', 'RELEASE_VERIFIED'
]);
const MAX_UNSIGNED = (1n << 64n) - 1n;
const evidenceEvents = new Set(['CANCEL_PENDING', 'REVERSE', 'RELEASE_VERIFIED']);
const paymentEvents = new Set(['RESERVE', 'VERIFY', 'CANCEL_PENDING', 'REVERSE', 'RELEASE_VERIFIED']);

function unsigned(value, label) {
  if ((typeof value !== 'bigint' && typeof value !== 'string' && !Number.isSafeInteger(value)) ||
      !/^(0|[1-9]\d{0,19})$/.test(String(value))) {
    throw new TypeError('Invalid ' + label);
  }
  const number = BigInt(value);
  if (number > MAX_UNSIGNED) throw new RangeError(label + ' exceeds unsigned BIGINT');
  return number;
}

function positive(value, label) {
  const result = unsigned(value, label);
  if (result === 0n) throw new RangeError(label + ' must be positive');
  return result;
}

function id(value, label) {
  return positive(value, label).toString();
}

function optionalId(value, label) {
  return value == null ? null : id(value, label);
}

function parseMoney(value) {
  if (typeof value !== 'string' || !/^\d{1,20}(?:\.\d{1,2})?$/.test(value)) {
    throw new TypeError('Expected a nonnegative decimal LKR string');
  }
  const [whole, fraction = ''] = value.split('.');
  return unsigned(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')), 'LKR cents');
}

function formatMoney(value) {
  const cents = unsigned(value, 'LKR cents');
  return (cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
}

function canonicalJson(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' ||
      Number.isSafeInteger(value)) return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (Object.keys(value).length !== value.length) throw new TypeError('Invalid command array');
    return '[' + Array.from(value, canonicalJson).join(',') + ']';
  }
  if (typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return '{' + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  }
  throw new TypeError('Command payload must be JSON with exact integers or decimal strings');
}

function hashRequest(payload) {
  return createHash('sha256').update(canonicalJson(payload)).digest('hex');
}

// Callers look up the committed command within the unique association/operation/key scope.
function resolveReplay(command, payload) {
  if (command == null) return { replayed: false };
  if (command.request_hash !== hashRequest(payload)) {
    const error = new Error('Idempotency key already used with a different payload');
    error.statusCode = 409;
    throw error;
  }
  return { replayed: true, result: structuredClone(command.result) };
}

function validateEvent(input) {
  const type = input.event_type;
  if (!EVENT_TYPES.includes(type)) throw new TypeError('Unknown ledger event type');
  const ordinal = unsigned(input.event_ordinal, 'event ordinal');
  if (ordinal > 4294967295n) throw new RangeError('Event ordinal exceeds unsigned INTEGER');

  const event = {
    id: id(input.id, 'event ID'),
    commandId: id(input.command_id, 'command ID'),
    ordinal: Number(ordinal),
    invoiceId: id(input.invoice_id, 'invoice version ID'),
    lineId: id(input.invoice_item_id, 'invoice item ID'),
    actorId: id(input.actor_user_id, 'actor ID'),
    allocationId: optionalId(input.allocation_id, 'allocation ID'),
    reservationId: optionalId(input.reservation_event_id, 'reservation event ID'),
    causalId: optionalId(input.causal_event_id, 'causal event ID'),
    reversalId: optionalId(input.reversal_id, 'reversal row ID'),
    amount: positive(input.amount_cents, 'event amount'),
    type
  };

  const isPayment = paymentEvents.has(type);
  if (Boolean(event.allocationId) !== isPayment ||
      Boolean(event.reservationId) !== (isPayment && type !== 'RESERVE') ||
      Boolean(event.causalId) !== ['RESOLVE_HOLD', 'RELEASE_VERIFIED'].includes(type) ||
      Boolean(event.reversalId) !== (type === 'REVERSE')) {
    throw new Error('Invalid references for ' + type);
  }
  if (evidenceEvents.has(type) &&
      (typeof input.evidence_ref !== 'string' || !input.evidence_ref.trim() || input.evidence_ref.length > 255)) {
    throw new Error(type + ' requires Finance evidence');
  }
  return Object.freeze(event);
}

function calculateCapacity(balance) {
  const authorized = unsigned(balance.authorized_cents, 'authorized cents');
  const pending = unsigned(balance.active_pending_cents, 'pending cents');
  const verified = unsigned(balance.active_verified_cents, 'active verified cents');
  const gross = unsigned(balance.verified_gross_cents, 'verified gross cents');
  const reversed = unsigned(balance.reversed_cents, 'reversed cents');
  const original = unsigned(balance.original_cents, 'original cents');
  const held = unsigned(balance.held_cents, 'held cents');
  const available = authorized - pending - verified;
  const net = gross - reversed;
  const unreviewed = original - held - authorized;
  if (available < 0n || net < 0n || unreviewed < 0n || verified > gross) {
    throw new Error('Inconsistent ledger balance');
  }
  return { remaining_capacity_cents: available, net_recorded_cents: net, unreviewed_cents: unreviewed };
}

function addScopedRows(rows, invoiceId, amountField) {
  const result = new Map();
  for (const row of rows) {
    const key = id(row.id, 'reference ID');
    if (id(row.supplier_invoice_id, 'referenced invoice version') !== invoiceId || result.has(key)) {
      throw new Error('Duplicate or foreign invoice reference');
    }
    result.set(key, { limit: unsigned(row[amountField], amountField), used: 0n });
  }
  return result;
}

function boundedUse(entry, amount, message) {
  if (!entry || entry.used + amount > entry.limit) throw new Error(message);
  entry.used += amount;
}

function applyReview(event, line, holds) {
  const { type, amount } = event;
  if (type === 'AUTHORIZE') {
    line.authorized_cents += amount;
  } else if (type === 'PLACE_HOLD') {
    holds.set(event.id, { lineId: event.lineId, limit: amount, used: 0n });
    line.held_cents += amount;
  } else {
    const hold = holds.get(event.causalId);
    if (!hold || hold.lineId !== event.lineId) throw new Error('Hold reference is outside the line');
    boundedUse(hold, amount, 'Resolution exceeds open hold');
    line.held_cents -= amount;
  }
}

function applyPayment(event, line, allocations, reservations, reversals, reversalEvents) {
  const { type, amount } = event;
  if (type === 'RESERVE') {
    boundedUse(allocations.get(event.allocationId), amount, 'Reservation exceeds allocation');
    reservations.set(event.id, {
      lineId: event.lineId, allocationId: event.allocationId,
      pending: amount, verified: 0n, reversed: 0n, released: 0n
    });
    line.active_pending_cents += amount;
    return;
  }

  const reservation = reservations.get(event.reservationId);
  if (!reservation || reservation.lineId !== event.lineId || reservation.allocationId !== event.allocationId) {
    throw new Error('Reservation reference does not match line and allocation');
  }

  switch (type) {
    case 'VERIFY':
    case 'CANCEL_PENDING':
      if (amount > reservation.pending) throw new Error('Transition exceeds pending reservation');
      reservation.pending -= amount;
      line.active_pending_cents -= amount;
      if (type === 'VERIFY') {
        reservation.verified += amount;
        line.active_verified_cents += amount;
        line.verified_gross_cents += amount;
      }
      break;
    case 'REVERSE': {
      const reversal = reversals.get(event.reversalId);
      if (!reversal || reversal.allocationId !== event.allocationId ||
          reservation.reversed + amount > reservation.verified) {
        throw new Error('Reversal exceeds or does not match verified allocation');
      }
      boundedUse(reversal, amount, 'Reversal exceeds posted reversal row');
      reservation.reversed += amount;
      line.reversed_cents += amount;
      reversalEvents.set(event.id, { reservationId: event.reservationId, limit: amount, used: 0n });
      break;
    }
    case 'RELEASE_VERIFIED': {
      const reversal = reversalEvents.get(event.causalId);
      if (!reversal || reversal.reservationId !== event.reservationId ||
          reservation.released + amount > reservation.verified) {
        throw new Error('Release exceeds or does not match eligible verified reservation');
      }
      boundedUse(reversal, amount, 'Release exceeds unreleased reversal evidence');
      reservation.released += amount;
      line.active_verified_cents -= amount;
      break;
    }
  }
}

// All rows are trusted-scope inputs loaded by a future caller. Replay independently checks
// consistency and never consumes the mutable projection or writes back to its input.
function rebuildProjection({ invoiceId, lines, allocations = [], reversals = [] }, events) {
  const version = id(invoiceId, 'invoice version ID');
  const lineRefs = addScopedRows(lines, version, 'line_total_cents');
  const allocationRefs = addScopedRows(allocations, version, 'allocated_cents');
  const reversalRefs = new Map();
  for (const row of reversals) {
    const key = id(row.id, 'reversal ID');
    const allocationId = id(row.supplier_payment_allocation_id, 'reversal allocation ID');
    if (reversalRefs.has(key) || !allocationRefs.has(allocationId)) throw new Error('Duplicate or foreign reversal');
    reversalRefs.set(key, { allocationId, limit: positive(row.reversal_cents, 'reversal cents'), used: 0n });
  }
  const balances = new Map(Array.from(lineRefs, ([key, row]) => [key, {
    invoice_id: version, invoice_item_id: key, original_cents: row.limit,
    authorized_cents: 0n, held_cents: 0n, active_pending_cents: 0n,
    active_verified_cents: 0n, verified_gross_cents: 0n, reversed_cents: 0n,
    last_event_id: null, projection_version: 0n
  }]));
  const holds = new Map();
  const reservations = new Map();
  const reversalEvents = new Map();
  const commandOrdinals = new Set();
  let last = 0n;
  for (const input of events) {
    const event = validateEvent(input);
    const line = balances.get(event.lineId);
    const commandOrdinal = event.commandId + ':' + event.ordinal;
    if (BigInt(event.id) <= last || commandOrdinals.has(commandOrdinal)) {
      throw new Error('Duplicate or out-of-order ledger event');
    }
    if (event.invoiceId !== version || !line) throw new Error('Event is outside invoice version');
    commandOrdinals.add(commandOrdinal);
    last = BigInt(event.id);
    if (paymentEvents.has(event.type)) {
      applyPayment(event, line, allocationRefs, reservations, reversalRefs, reversalEvents);
    } else {
      applyReview(event, line, holds);
    }
    calculateCapacity(line);
    line.last_event_id = event.id;
    line.projection_version += 1n;
  }
  return Array.from(balances.values(), line => Object.freeze({ ...line, ...calculateCapacity(line) }));
}

const projectionAmounts = [
  'authorized_cents', 'held_cents', 'active_pending_cents', 'active_verified_cents',
  'verified_gross_cents', 'reversed_cents', 'projection_version'
];

function assertProjectionParity(rebuilt, stored) {
  const expected = new Map(rebuilt.map(line => [line.invoice_item_id, line]));
  for (const row of stored) {
    const key = id(row.invoice_item_id, 'projection item ID');
    const line = expected.get(key);
    if (!line || id(row.invoice_id, 'projection invoice ID') !== line.invoice_id ||
        optionalId(row.last_event_id, 'projection event ID') !== line.last_event_id ||
        projectionAmounts.some(field => unsigned(row[field], field) !== line[field])) {
      throw new Error('Stored ledger projection differs from event replay');
    }
    expected.delete(key);
  }
  if (expected.size) throw new Error('Stored ledger projection is missing lines');
}

module.exports = {
  EVENT_TYPES, parseMoney, formatMoney, hashRequest, resolveReplay, validateEvent,
  calculateCapacity, rebuildProjection, assertProjectionParity
};

