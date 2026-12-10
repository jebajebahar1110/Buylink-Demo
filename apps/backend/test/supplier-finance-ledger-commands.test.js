'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const ops = require('../src/services/supplierOperations.service');
const financeRead = require('../src/services/financeRead.service');
const ledger = require('../src/services/supplierPaymentLedger.service');
const { executeFinanceCommand } = require('../src/services/supplierFinanceLedgerCommands.service');

const finance = {
  user: { id: '7', association_id: '2', roles: [{ code: 'FINANCE_OFFICER' }],
    permissions: [{ code: 'supplier_invoices.verify' }, { code: 'supplier_payments.manage' }] },
  accessScope: { associationId: '2' }
};
const invoice = {
  id: '10', purchase_order_id: '9', supplier_organization_id: '4', invoice_number: 'X-10',
  is_current: true, invoice_status: 'SUBMITTED', verified_total: null, verified_by: null, verified_at: null
};
const line = {
  id: '11', supplier_invoice_id: '10', purchase_order_item_id: '6',
  line_total: '10.00', unit_price: '10.00', invoiced_quantity: '1.000'
};
const order = { id: '9', supplier_organization_id: '4', status: 'ISSUED' };

const authorize = {
  operation: 'AUTHORIZE', idempotencyKey: 'auth-1', invoiceId: '10', invoiceItemId: '11',
  amountCents: '600', reason: 'MATCHED', evidenceRef: '70'
};
const hold = {
  ...authorize, operation: 'PLACE_HOLD', idempotencyKey: 'hold-1', amountCents: '300',
  reason: 'QUANTITY_DISPUTE', evidenceRef: 'receipt-dispute-8'
};
const resolve = {
  ...hold, operation: 'RESOLVE_HOLD', idempotencyKey: 'resolve-1', holdEventId: '1',
  amountCents: '100', reason: 'REVIEWED_RESPONSE', evidenceRef: 'finance-response-2'
};

function fixture(t, options = {}) {
  const initial = ledger.rebuildProjection({
    invoiceId: '10', lines: [{ ...line, line_total_cents: '1000' }]
  }, [])[0];
  let state = {
    commands: [], events: [], audits: [], projections: options.projections ?? [initial],
    payments: options.payments ?? [], allocations: options.allocations ?? [], reversals: []
  };
  const locks = [];
  const stages = [];
  let failure;
  let transactions = 0;
  let rollbackCount = 0;
  let owner;
  let signalCommit;
  const committed = new Promise(resolveCommit => { signalCommit = resolveCommit; });
  const stage = name => {
    stages.push(name);
    if (failure === name) throw Error('failed at ' + name);
  };
  const txOf = ({ transaction: tx }) => {
    assert.ok(tx?.active);
    return tx;
  };
  const lock = (name, args) => {
    const tx = txOf(args);
    assert.equal(args.lock, tx.LOCK.UPDATE);
    locks.push(name);
    return tx;
  };
  const rowsFor = (args, name) => txOf(args).data[name];
  const mutable = (row, name, tx) => ({
    ...row,
    async update(changes, args) {
      assert.equal(txOf(args), tx);
      stage(name);
      Object.assign(row, changes);
    }
  });
  t.mock.method(db.sequelize, 'transaction', async (config, work) => {
    assert.equal(config.isolationLevel, 'READ COMMITTED');
    const tx = { active: true, LOCK: { UPDATE: 'UPDATE' }, data: structuredClone(state) };
    transactions++;
    try {
      const result = await work(tx);
      state = tx.data;
      if (tx === owner) signalCommit();
      return result;
    } catch (error) {
      rollbackCount++;
      throw error;
    } finally {
      tx.active = false;
    }
  });
  t.mock.method(db.SupplierPaymentLedgerCommands, 'findOne', async args => {
    const found = rowsFor(args, 'commands').find(row =>
      Object.entries(args.where).every(([key, value]) => row[key] === value));
    return found || null;
  });
  t.mock.method(db.SupplierPaymentLedgerCommands, 'create', async (row, args) => {
    const tx = txOf(args);
    if (options.concurrent === true || options.concurrent === row.operation) {
      if (owner) {
        await committed;
        throw Object.assign(Error('command key conflict'), { name: 'SequelizeUniqueConstraintError' });
      }
      owner = tx;
    }
    const command = { ...row, id: String(tx.data.commands.length + 1) };
    tx.data.commands.push(command);
    stage('claim');
    return mutable(command, 'result', tx);
  });
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findOne', async args => {
    lock('version', args);
    assert.deepEqual(args.where, { invoice_id: '10' });
    return options.enrolled === false ? null : { invoice_id: '10' };
  });
  t.mock.method(db.SupplierInvoiceLineLedgerBalances, 'findAll', async args => {
    const tx = lock('line projections', args);
    assert.deepEqual(args.order, [['invoice_item_id', 'ASC']]);
    return tx.data.projections.map(row => mutable(row, 'projection', tx));
  });
  t.mock.method(db.SupplierInvoices, 'findByPk', async (id, args) => {
    if (args.lock) lock('invoice', args);
    else txOf(args);
    assert.equal(id, '10');
    return { ...invoice, ...options.invoice };
  });
  t.mock.method(db.PurchaseOrders, 'findByPk', async (id, args) => {
    lock('PO', args);
    assert.equal(id, '9');
    return options.foreignOrder ? { ...order, id: '99' } : order;
  });
  t.mock.method(financeRead, 'getScopedOrder', async (req, tx) => {
    assert.ok(tx.active);
    if (req.accessScope.associationId !== '2') throw Object.assign(Error('Purchase order not found.'), { statusCode: 404 });
    assert.equal(req.params.purchaseOrderId, '9');
    return order;
  });
  t.mock.method(db.SupplierPaymentTransactions, 'findAll', async args =>
    lock('payments', args).data.payments.filter(row => args.where.id.map(String).includes(String(row.id))));
  t.mock.method(db.SupplierPaymentAllocations, 'findAll', async args => {
    if (args.lock) {
      return lock('allocations', args).data.allocations.filter(row =>
        args.where.supplier_payment_transaction_id.map(String).includes(String(row.supplier_payment_transaction_id)));
    }
    return rowsFor(args, 'allocations').filter(row => String(row.supplier_invoice_id) === String(args.where.supplier_invoice_id));
  });
  t.mock.method(db.SupplierPaymentAllocationReversals, 'findAll', async args =>
    lock('reversals', args).data.reversals.filter(row =>
      args.where.supplier_payment_allocation_id.map(String).includes(String(row.supplier_payment_allocation_id))));
  for (const [model, table, phase] of [
    [db.SupplierPaymentTransactions, 'payments', 'payment'],
    [db.SupplierPaymentAllocations, 'allocations', 'allocation'],
    [db.SupplierPaymentAllocationReversals, 'reversals', 'reversal']
  ]) {
    t.mock.method(model, 'create', async (row, args) => {
      const rows = rowsFor(args, table);
      if (table === 'payments' && rows.some(payment => payment.payment_number === row.payment_number)) {
        throw Object.assign(Error('duplicate payment number'), { name: 'SequelizeUniqueConstraintError' });
      }
      const result = { ...row, id: String(rows.length + 1) };
      rows.push(result);
      stage(phase);
      return result;
    });
  }
  t.mock.method(db.SupplierInvoiceItems, 'findAll', async args => {
    txOf(args);
    if (args.include) {
      assert.equal(args.include[0].where.purchase_order_id, '9');
      return options.usage ?? [line];
    }
    assert.deepEqual(args.where, { supplier_invoice_id: '10' });
    return [line];
  });
  t.mock.method(db.SupplierPaymentLedgerEvents, 'findAll', async args => [...rowsFor(args, 'events')]);
  t.mock.method(db.SupplierPaymentLedgerEvents, 'create', async (row, args) => {
    const rows = rowsFor(args, 'events');
    const event = { ...row, id: String(rows.length + 1) };
    rows.push(event);
    stage('event');
    return event;
  });
  t.mock.method(db.AuditLogs, 'findByPk', async (id, args) => {
    txOf(args);
    if (id !== '70') return null;
    return {
      action: 'SUPPLIER_INVOICE_SUBMITTED', entity_type: 'supplier_invoice', entity_id: '10',
      new_values: JSON.stringify({
        supplierId: '4', purchaseOrderId: '9',
        header: { invoice_number: 'X-10' }, lines: [line]
      })
    };
  });
  t.mock.method(db.AuditLogs, 'create', async (row, args) => {
    rowsFor(args, 'audits').push(row);
    stage('audit');
  });
  t.mock.method(ops, 'invoiceCapacity', async (po, supplier, tx) => {
    assert.ok(tx.active);
    assert.equal(po, '9');
    assert.equal(supplier, '4');
    return [{ purchase_order_item_id: '6', eligible_quantity: options.eligible ?? '1.000', unit_price: '10.00' }];
  });
  return {
    snapshot: () => structuredClone(state), locks, stages,
    failAt: name => { failure = name; },
    corrupt: change => { change(state); },
    transactions: () => transactions, rollbacks: () => rollbackCount
  };
}

test('Finance authorization checks persisted invoice evidence and current receipts under the PO lock', async t => {
  const f = fixture(t);
  const beforeInvoice = structuredClone(invoice);
  const result = await executeFinanceCommand(finance, authorize);
  assert.equal(result.authorizedCents, '600');
  assert.equal(result.remainingCapacityCents, '600');
  assert.equal(result.unreviewedCents, '400');
  assert.deepEqual(f.locks, ['version', 'line projections', 'PO', 'invoice']);
  assert.deepEqual(f.stages, ['claim', 'event', 'projection', 'audit', 'result']);
  assert.equal(f.snapshot().events[0].evidence_ref, '70');
  assert.equal(f.snapshot().audits[0].action, 'SUPPLIER_LEDGER_AUTHORIZED');
  assert.deepEqual(invoice, beforeInvoice);
});

test('partial hold resolution restores unreviewed cents without authorizing capacity', async t => {
  const f = fixture(t);
  const placed = await executeFinanceCommand(finance, hold);
  assert.equal(placed.heldCents, '300');
  const result = await executeFinanceCommand(finance, resolve);
  assert.deepEqual(
    [result.heldCents, result.unreviewedCents, result.authorizedCents, result.remainingCapacityCents],
    ['200', '800', '0', '0']
  );
  assert.equal(f.snapshot().events[1].causal_event_id, placed.eventId);
  await assert.rejects(executeFinanceCommand(finance, {
    ...resolve, idempotencyKey: 'resolve-excess', amountCents: '201'
  }), /unresolved hold/);
  assert.equal(f.snapshot().events.length, 2);
});

test('exact line ceiling, held cents and amount syntax fail closed without changing the ledger', async t => {
  const f = fixture(t);
  await executeFinanceCommand(finance, hold);
  await assert.rejects(executeFinanceCommand(finance, { ...authorize, amountCents: '701' }), /unreviewed/);
  const exact = await executeFinanceCommand(finance, { ...authorize, amountCents: '700' });
  assert.equal(exact.unreviewedCents, '0');
  await assert.rejects(executeFinanceCommand(finance, {
    ...hold, idempotencyKey: 'hold-more', amountCents: '1'
  }), /unreviewed/);
  for (const value of ['0', '0.01', '18446744073709551616', 9007199254740992]) {
    await assert.rejects(executeFinanceCommand(finance, { ...authorize, amountCents: value }), { statusCode: 400 });
  }
  assert.equal(f.snapshot().events.length, 2);
});

test('missing or mismatched authorization evidence and exhausted receipt capacity reject', async t => {
  const f = fixture(t, { eligible: '0.999' });
  await assert.rejects(executeFinanceCommand(finance, { ...authorize, evidenceRef: '71' }), /recorded invoice line/);
  await assert.rejects(executeFinanceCommand(finance, authorize), /current approved receipt capacity/);
  assert.equal(f.snapshot().events.length, 0);
});

test('association, Finance role, permission and caller identity fields are enforced', async t => {
  const f = fixture(t);
  await assert.rejects(executeFinanceCommand({
    ...finance, user: { ...finance.user, roles: [{ code: 'PURCHASING_OFFICER' }] }
  }, hold), { statusCode: 403 });
  await assert.rejects(executeFinanceCommand({
    ...finance, user: { ...finance.user, permissions: [] }
  }, hold), { statusCode: 403 });
  await assert.rejects(executeFinanceCommand(finance, { ...hold, actorId: '9' }), { statusCode: 400 });
  assert.equal(f.transactions(), 0);
  await assert.rejects(executeFinanceCommand({
    user: { ...finance.user, association_id: '3' }, accessScope: { associationId: '3' }
  }, hold), { statusCode: 404 });
  assert.equal(f.snapshot().commands.length, 0);
});

test('legacy invoice without a cohort fails closed before ledger writes', async t => {
  const f = fixture(t, { enrolled: false });
  await assert.rejects(executeFinanceCommand(finance, hold), /not enrolled/);
  assert.equal(f.transactions(), 1);
  assert.deepEqual(f.snapshot().events, []);
  assert.deepEqual(f.snapshot().commands, []);
});

test('previous legacy verification or allocation prevents review', async t => {
  const f = fixture(t, {
    payments: [{ id: '50', supplier_organization_id: '4', payment_status: 'PENDING' }],
    allocations: [{ id: '40', supplier_invoice_id: '10', supplier_payment_transaction_id: '50' }]
  });
  await assert.rejects(executeFinanceCommand(finance, authorize), /do not match ledger reservations/);
  assert.deepEqual(f.snapshot().events, []);
});

for (const [name, projections] of [
  ['missing', []],
  ['stale', [{
    invoice_id: '10', invoice_item_id: '11', authorized_cents: '1', held_cents: '0',
    active_pending_cents: '0', active_verified_cents: '0', verified_gross_cents: '0',
    reversed_cents: '0', last_event_id: null, projection_version: '0'
  }]]
]) {
  test(name + ' projection fails parity without committing a claim', async t => {
    const f = fixture(t, { projections });
    await assert.rejects(executeFinanceCommand(finance, hold), /projection is inconsistent/);
    assert.equal(f.rollbacks(), 1);
    assert.deepEqual(f.snapshot().commands, []);
  });
}

test('idempotency returns the exact stored response and rejects changed payload and actor', async t => {
  const f = fixture(t);
  const first = await executeFinanceCommand(finance, hold);
  await executeFinanceCommand(finance, resolve);
  assert.deepEqual(await executeFinanceCommand(finance, hold), first);
  await assert.rejects(executeFinanceCommand(finance, { ...hold, amountCents: '299' }), { statusCode: 409 });
  await assert.rejects(executeFinanceCommand({
    ...finance, user: { ...finance.user, id: '8' }
  }, hold), { statusCode: 409 });
  assert.equal(f.snapshot().events.length, 2);
  assert.equal(f.snapshot().audits.length, 2);
});

test('simulated concurrent duplicate claim rolls back and replays in a fresh transaction', async t => {
  const f = fixture(t, { concurrent: true });
  const [first, duplicate] = await Promise.all([
    executeFinanceCommand(finance, hold), executeFinanceCommand(finance, hold)
  ]);
  assert.deepEqual(first, duplicate);
  assert.equal(f.transactions(), 3);
  assert.equal(f.rollbacks(), 1);
  assert.equal(f.snapshot().commands.length, 1);
  assert.equal(f.snapshot().events.length, 1);
  assert.equal(f.snapshot().audits.length, 1);
});

for (const phase of ['claim', 'event', 'projection', 'audit', 'result']) {
  test('managed rollback leaves no committed changes after failure at ' + phase, async t => {
    const f = fixture(t);
    const before = f.snapshot();
    f.failAt(phase);
    await assert.rejects(executeFinanceCommand(finance, hold), { message: 'failed at ' + phase });
    assert.equal(f.rollbacks(), 1);
    assert.deepEqual(f.snapshot(), before);
  });
}


const reservePayment = {
  ...authorize, operation: 'RESERVE', idempotencyKey: 'reserve-1', amountCents: '400',
  paymentNumber: 'PAY-1', paymentMethod: 'BANK_TRANSFER', paymentDate: '2026-12-03',
  reason: 'PAYMENT_RECORD', evidenceRef: 'finance-record-1'
};

function transition(operation, reservation, changes = {}) {
  return {
    operation, idempotencyKey: operation.toLowerCase() + '-1', invoiceId: '10',
    invoiceItemId: '11', paymentId: reservation.paymentId, allocationId: reservation.allocationId,
    reservationEventId: reservation.eventId, paymentNumber: 'PAY-1', amountCents: '400',
    reason: 'FINANCE_REVIEW', evidenceRef: 'finance-evidence-1',
    ...(operation === 'VERIFY' || operation === 'REVERSE' ? { evidenceReviewed: true } : {}),
    ...(operation === 'CANCEL_PENDING' ? { notExternallyExecuted: true } : {}),
    ...changes
  };
}

async function book(t, options, reserveInput = reservePayment) {
  const f = fixture(t, options);
  await executeFinanceCommand(finance, authorize);
  const result = await executeFinanceCommand(finance, reserveInput);
  return { f, result };
}

test('RESERVE creates exact pending allocations and allows distinct payments up to the line cap', async t => {
  const { f, result } = await book(t);
  assert.equal(result.activePendingCents, '400');
  assert.equal(result.remainingCapacityCents, '200');
  const other = { ...reservePayment, paymentNumber: 'PAY-2', idempotencyKey: 'reserve-2' };
  const before = f.snapshot();
  await assert.rejects(executeFinanceCommand(finance, { ...other, amountCents: '201' }), /authorized available/);
  assert.deepEqual(f.snapshot(), before);
  const exact = await executeFinanceCommand(finance, { ...other, amountCents: '200' });
  assert.equal(exact.remainingCapacityCents, '0');
  assert.equal(f.snapshot().projections[0].active_pending_cents, '600');
  assert.deepEqual(f.snapshot().events.map(row => row.event_type), ['AUTHORIZE', 'RESERVE', 'RESERVE']);
  assert.deepEqual(f.snapshot().allocations.map(row => row.allocated_amount), ['4.00', '2.00']);
});

test('VERIFY transfers surviving pending cents once and leaves legacy publication ineligible', async t => {
  const { f, result } = await book(t);
  await assert.rejects(executeFinanceCommand(finance, transition('VERIFY', result, { amountCents: '401' })), /active pending/);
  const command = transition('VERIFY', result);
  const verified = await executeFinanceCommand(finance, command);
  assert.deepEqual(
    [verified.activePendingCents, verified.activeVerifiedCents, verified.remainingCapacityCents, verified.netRecordedCents],
    ['0', '400', '200', '400']
  );
  assert.deepEqual(await executeFinanceCommand(finance, command), verified);
  await assert.rejects(executeFinanceCommand(finance, { ...command, idempotencyKey: 'verify-other' }), { statusCode: 409 });
  assert.equal(f.snapshot().payments[0].payment_status, 'PENDING');
  assert.equal(f.snapshot().allocations.length, 1);
  assert.equal(f.snapshot().events.filter(event => event.event_type === 'VERIFY').length, 1);
  assert.deepEqual(f.locks.slice(-7), ['version', 'line projections', 'PO', 'invoice', 'payments', 'allocations', 'reversals']);
});

test('CANCEL_PENDING requires non-execution confirmation and releases only the attested pending cents', async t => {
  const { f, result } = await book(t);
  const command = transition('CANCEL_PENDING', result, { amountCents: '125' });
  await assert.rejects(executeFinanceCommand(finance, { ...command, notExternallyExecuted: false }), /not externally executed/);
  await assert.rejects(executeFinanceCommand(finance, { ...command, evidenceRef: ' ' }), /evidence reference/);
  const partial = await executeFinanceCommand(finance, command);
  assert.deepEqual([partial.activePendingCents, partial.remainingCapacityCents], ['275', '325']);
  const finish = { ...command, idempotencyKey: 'cancel-rest', evidenceRef: 'finance-evidence-2' };
  await assert.rejects(executeFinanceCommand(finance, { ...finish, amountCents: '276' }), /active pending/);
  const full = await executeFinanceCommand(finance, { ...finish, amountCents: '275' });
  assert.deepEqual([full.activePendingCents, full.remainingCapacityCents], ['0', '600']);
  assert.deepEqual(f.snapshot().events.filter(row => row.event_type === 'CANCEL_PENDING')
    .map(row => row.amount_cents), ['125', '275']);
  assert.equal(f.snapshot().projections[0].active_pending_cents, '0');
});

test('VERIFY after partial cancellation checks the exact uncancelled amount', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('CANCEL_PENDING', result, { amountCents: '100' }));
  const command = transition('VERIFY', result, { amountCents: '300' });
  const verified = await executeFinanceCommand(finance, command);
  assert.equal(verified.activeVerifiedCents, '300');
  assert.equal(verified.remainingCapacityCents, '300');
  assert.equal(f.snapshot().events.at(-1).amount_cents, '300');
  await assert.rejects(executeFinanceCommand(finance,
    transition('CANCEL_PENDING', result, { idempotencyKey: 'cancel-executed', amountCents: '1', evidenceRef: 'x' })
  ), /active pending/);
});

test('REVERSE records a partial reversal and RELEASE_VERIFIED separately restores bounded capacity', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('VERIFY', result));
  const reverse = transition('REVERSE', result, { amountCents: '150' });
  const reversed = await executeFinanceCommand(finance, reverse);
  assert.deepEqual([reversed.netRecordedCents, reversed.remainingCapacityCents], ['250', '200']);
  assert.equal(f.snapshot().reversals[0].reversal_amount, '1.50');
  assert.equal(String(f.snapshot().reversals[0].id), f.snapshot().events.at(-1).reversal_id);
  await assert.rejects(executeFinanceCommand(finance, {
    ...reverse, idempotencyKey: 'reverse-over', evidenceRef: 'finance-evidence-2', amountCents: '251'
  }), /unreversed verified/);
  const release = transition('RELEASE_VERIFIED', result, { amountCents: '100', reversalEventId: reversed.eventId });
  await assert.rejects(executeFinanceCommand(finance, { ...release, reversalEventId: result.eventId }), /matching unreleased/);
  await assert.rejects(executeFinanceCommand(finance, { ...release, amountCents: '151' }), /matching unreleased/);
  const released = await executeFinanceCommand(finance, release);
  assert.deepEqual([released.netRecordedCents, released.remainingCapacityCents], ['250', '300']);
  assert.deepEqual(await executeFinanceCommand(finance, release), released);
  await assert.rejects(executeFinanceCommand(finance, {
    ...release, idempotencyKey: 'different-release'
  }), /evidence was already used/);
  await assert.rejects(executeFinanceCommand(finance, {
    ...release, idempotencyKey: 'extra-release', evidenceRef: 'release-2', amountCents: '51'
  }), /matching unreleased/);
  const state = f.snapshot();
  assert.equal(state.projections[0].active_verified_cents, '300');
  assert.deepEqual(state.events.map(row => row.event_type), ['AUTHORIZE', 'RESERVE', 'VERIFY', 'REVERSE', 'RELEASE_VERIFIED']);
});

test('payment commands reject wrong permission, foreign scope and unsupported mixed-cohort payloads', async t => {
  const { f, result } = await book(t);
  const before = f.snapshot();
  await assert.rejects(executeFinanceCommand({
    ...finance, user: { ...finance.user, permissions: [{ code: 'supplier_invoices.verify' }] }
  }, reservePayment), { statusCode: 403 });
  await assert.rejects(executeFinanceCommand({
    user: { ...finance.user, association_id: '3' }, accessScope: { associationId: '3' }
  }, { ...reservePayment, paymentNumber: 'FOREIGN', idempotencyKey: 'foreign' }), { statusCode: 404 });
  await assert.rejects(executeFinanceCommand(finance, {
    ...reservePayment, invoiceIds: ['10', '91']
  }), /Unexpected command fields/);
  for (const changes of [
    { paymentId: '9' }, { allocationId: '9' }, { paymentNumber: 'OTHER' },
    { reservationEventId: '9' }, { invoiceItemId: '9' }
  ]) {
    await assert.rejects(executeFinanceCommand(finance, transition('VERIFY', result, changes)), /not found|does not match/);
  }
  assert.deepEqual(f.snapshot(), before);
});

for (const [name, options, expected] of [
  ['mixed invoice payment', {
    allocations: [
      { id: '1', supplier_invoice_id: '10', supplier_payment_transaction_id: '1' },
      { id: '2', supplier_invoice_id: '91', supplier_payment_transaction_id: '1' }
    ]
  }, /Mixed-invoice or mixed-cohort/],
  ['foreign Supplier payment', {
    payments: [{ id: '1', supplier_organization_id: '99', payment_status: 'PENDING' }],
    allocations: [{ id: '1', supplier_invoice_id: '10', supplier_payment_transaction_id: '1' }]
  }, /do not match ledger/],
  ['foreign PO', { foreignOrder: true }, /Invoice not found/],
  ['unenrolled invoice', { enrolled: false }, /not enrolled/],
  ['missing projection', { projections: [] }, /projection is inconsistent/]
]) {
  test('payment command rejects ' + name + ' and rolls back its claim', async t => {
    const f = fixture(t, options);
    await assert.rejects(executeFinanceCommand(finance, reservePayment), expected);
    assert.equal(f.snapshot().commands.length, 0);
    assert.equal(f.snapshot().events.length, 0);
  });
}

for (const phase of ['payment', 'allocation', 'event', 'projection', 'audit', 'result']) {
  test('RESERVE rolls back all records after failure at ' + phase, async t => {
    const f = fixture(t);
    await executeFinanceCommand(finance, authorize);
    f.failAt(phase);
    const before = f.snapshot();
    await assert.rejects(executeFinanceCommand(finance, reservePayment), { message: 'failed at ' + phase });
    assert.deepEqual(f.snapshot(), before);
  });
}

test('REVERSE rolls back the posted reversal row and financial events after a persistence failure', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('VERIFY', result));
  const before = f.snapshot();
  const command = transition('REVERSE', result, { amountCents: '100' });
  for (const phase of ['reversal', 'event', 'projection', 'audit', 'result']) {
    f.failAt(phase);
    await assert.rejects(executeFinanceCommand(finance, command), { message: 'failed at ' + phase });
    assert.deepEqual(f.snapshot(), before);
  }
});


test('concurrent duplicate RESERVE owns one payment and allocation and replays the stored result', async t => {
  const f = fixture(t, { concurrent: 'RESERVE' });
  await executeFinanceCommand(finance, authorize);
  const [result, duplicate] = await Promise.all([
    executeFinanceCommand(finance, reservePayment), executeFinanceCommand(finance, reservePayment)
  ]);
  assert.deepEqual(result, duplicate);
  assert.equal(f.rollbacks(), 1);
  assert.equal(f.snapshot().payments.length, 1);
  assert.equal(f.snapshot().allocations.length, 1);
  assert.equal(f.snapshot().projections[0].active_pending_cents, '400');
  await assert.rejects(executeFinanceCommand(finance, { ...reservePayment, amountCents: '399' }), { statusCode: 409 });
  await assert.rejects(executeFinanceCommand({
    ...finance, user: { ...finance.user, id: '8' }
  }, reservePayment), { statusCode: 409 });
  assert.deepEqual(f.snapshot().events.map(row => row.event_type), ['AUTHORIZE', 'RESERVE']);
});

test('a replay fails closed when the original event is missing, even with a matching zero projection', async t => {
  const f = fixture(t);
  await executeFinanceCommand(finance, hold);
  f.corrupt(state => {
    state.events = [];
    state.projections = ledger.rebuildProjection({
      invoiceId: '10', lines: [{ ...line, line_total_cents: '1000' }]
    }, []);
  });
  const before = f.snapshot();
  await assert.rejects(executeFinanceCommand(finance, hold), { statusCode: 409 });
  assert.deepEqual(f.snapshot(), before);
});

test('a replay fails closed on a stale stored projection without appending further events', async t => {
  const f = fixture(t);
  await executeFinanceCommand(finance, authorize);
  f.corrupt(state => { state.projections[0].authorized_cents = '599'; });
  const before = f.snapshot();
  await assert.rejects(executeFinanceCommand(finance, authorize), /projection is inconsistent/);
  assert.deepEqual(f.snapshot(), before);
});

test('release rejects reversal rows whose approver or reason differs from the immutable event', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('VERIFY', result));
  const reversed = await executeFinanceCommand(finance, transition('REVERSE', result, { amountCents: '150' }));
  const command = transition('RELEASE_VERIFIED', result, {
    amountCents: '100', reversalEventId: reversed.eventId
  });
  f.corrupt(state => { state.reversals[0].reversed_by = '99'; });
  const before = f.snapshot();
  await assert.rejects(executeFinanceCommand(finance, command), /reversal rows do not match/);
  assert.deepEqual(f.snapshot(), before);
  f.corrupt(state => {
    state.reversals[0].reversed_by = '7';
    state.reversals[0].reversal_reason = 'altered';
  });
  await assert.rejects(executeFinanceCommand(finance, command), /reversal rows do not match/);
});


test('partial cancellation, reversal and successive releases rebuild exactly from immutable history', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('CANCEL_PENDING', result, { amountCents: '50' }));
  await executeFinanceCommand(finance, transition('VERIFY', result, { amountCents: '350' }));
  const reversal = await executeFinanceCommand(finance, transition('REVERSE', result, { amountCents: '150' }));
  const release = transition('RELEASE_VERIFIED', result, {
    amountCents: '60', reversalEventId: reversal.eventId
  });
  await executeFinanceCommand(finance, release);
  const first = f.snapshot();
  const replayed = await executeFinanceCommand(finance, release);
  assert.equal(replayed.remainingCapacityCents, '310');
  assert.deepEqual(f.snapshot(), first);
  const last = await executeFinanceCommand(finance, {
    ...release, idempotencyKey: 'release-after-partial', amountCents: '90', evidenceRef: 'release-evidence-2'
  });
  assert.deepEqual([last.remainingCapacityCents, last.netRecordedCents], ['400', '200']);
  const state = f.snapshot();
  assert.deepEqual(state.events.slice(0, first.events.length), first.events);
  const rebuilt = ledger.rebuildProjection({
    invoiceId: '10', lines: [{ ...line, line_total_cents: '1000' }],
    allocations: state.allocations.map(row => ({ ...row, allocated_cents: ledger.parseMoney(row.allocated_amount) })),
    reversals: state.reversals.map(row => ({ ...row, reversal_cents: ledger.parseMoney(row.reversal_amount) }))
  }, state.events);
  ledger.assertProjectionParity(rebuilt, state.projections);
});

test('retry after rolled-back release writes once and the key is unusable across association scope', async t => {
  const { f, result } = await book(t);
  await executeFinanceCommand(finance, transition('VERIFY', result));
  const reversed = await executeFinanceCommand(finance, transition('REVERSE', result, { amountCents: '150' }));
  const command = transition('RELEASE_VERIFIED', result, {
    amountCents: '150', reversalEventId: reversed.eventId
  });
  const before = f.snapshot();
  f.failAt('result');
  await assert.rejects(executeFinanceCommand(finance, command), /failed at result/);
  assert.deepEqual(f.snapshot(), before);
  f.failAt(null);
  const released = await executeFinanceCommand(finance, command);
  assert.equal(released.remainingCapacityCents, '350');
  assert.deepEqual(await executeFinanceCommand(finance, command), released);
  const committed = f.snapshot();
  await assert.rejects(executeFinanceCommand({
    user: { ...finance.user, association_id: '3' }, accessScope: { associationId: '3' }
  }, command), { statusCode: 404 });
  assert.deepEqual(f.snapshot(), committed);
  assert.equal(committed.events.filter(row => row.event_type === 'RELEASE_VERIFIED').length, 1);
});
