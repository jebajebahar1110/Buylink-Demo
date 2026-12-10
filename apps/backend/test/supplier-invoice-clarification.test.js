'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const ledger = require('../src/services/supplierPaymentLedger.service');
const financeRead = require('../src/services/financeRead.service');
const operations = require('../src/services/supplierOperations.service');
const commands = require('../src/services/supplierFinanceLedgerCommands.service');
const clarification = require('../src/services/supplierInvoiceClarification.service');
const migration = require('../migrations/20261203110000-create-supplier-invoice-clarifications');
const financeWorkflow = require('../src/services/supplierFinanceWorkflow.service');

const finance = {
  user: { id: '7', association_id: '2', roles: [{ code: 'FINANCE_OFFICER' }],
    permissions: [{ code: 'supplier_invoices.verify' }] },
  accessScope: { associationId: '2' }
};
const supplier = { supplierUser: { id: '8', supplier_organization_id: '4' } };
const original = { id: '10', purchase_order_id: '9', supplier_organization_id: '4', invoice_number: 'INV-10',
  invoice_status: 'SUBMITTED', is_current: 1, verified_total: null, verified_by: null, verified_at: null };
const lines = [11, 12].map((id, index) => ({
  id: String(id), supplier_invoice_id: '10', purchase_order_item_id: String(index + 5),
  line_total: '1.00', unit_price: '1.00', invoiced_quantity: '1.000'
}));
const order = { id: '9', supplier_organization_id: '4', status: 'ISSUED' };
const createBody = { lines: [{ invoice_item_id: '11', amount_cents: '30', reason: 'QUANTITY', evidence_ref: 'GRN-1' }] };
const responseBody = { explanation: 'Receipt confirmed independently', evidence_ref: 'GRN-2' };
const at = new Date('2026-12-03T04:00:00.000Z');
const millisecondsInDay = 86400000;

function req(context, body = {}, idempotencyKey = 'key-1', clarificationId = '1') {
  return { ...context, params: { invoiceId: '10', clarificationId }, body,
    get: name => name === 'Idempotency-Key' ? idempotencyKey : undefined };
}

function fixture(t, options = {}) {
  const seed = { invoiceId: '10', lines: lines.map(row => ({ ...row, line_total_cents: '100' })) };
  const seedAllocations = options.paid ? [{
    id: '41', supplier_invoice_id: '10', supplier_payment_transaction_id: '42',
    allocated_amount: '0.60', allocated_by: '7'
  }] : [];
  const seedPayments = options.paid ? [{
    id: '42', supplier_organization_id: '4', payment_status: 'PENDING', recorded_by: '7',
    payment_amount: '0.60'
  }] : [];
  const preexisting = options.allocated || options.paid ? [{
    id: '1', command_id: '1', event_ordinal: 0, invoice_id: '10', invoice_item_id: '11',
    actor_user_id: '7', event_type: 'AUTHORIZE', amount_cents: '80'
  }] : [];
  if (options.paid) {
    for (const [id, type] of [['2', 'RESERVE'], ['3', 'VERIFY']]) {
      preexisting.push({ ...preexisting[0], id, command_id: id, amount_cents: '60',
        event_type: type, allocation_id: '41', ...(type === 'VERIFY' && { reservation_event_id: '2' }) });
    }
  }
  let state = {
    cases: [], disputed: [], actions: [], outbox: [], audit: [],
    payments: seedPayments, allocations: seedAllocations, reversals: [],
    commands: preexisting.map(event => ({ id: event.command_id })), events: preexisting,
    projections: ledger.rebuildProjection({
      ...seed, allocations: seedAllocations.map(row => ({ ...row, allocated_cents: '60' }))
    }, preexisting), invoice: { ...original }
  };
  let pending = Promise.resolve();
  let failing;
  const writes = [];
  const write = name => {
    writes.push(name);
    if (name === failing) throw Error('failure at ' + name);
  };

  t.mock.method(db.sequelize, 'transaction', async (settings, work) => {
    assert.equal(settings.isolationLevel, settings.readOnly ? 'REPEATABLE READ' : 'READ COMMITTED');
    // Serialized transactions model the shared invoice-version lock. Each test
    // verifies the real service requests that lock, without claiming DB concurrency.
    const task = pending.then(async () => {
      const tx = { data: structuredClone(state), LOCK: { UPDATE: 'UPDATE' }, readOnly: settings.readOnly };
      const result = await work(tx);
      state = tx.data;
      return result;
    });
    pending = task.catch(() => {});
    return task;
  });
  const txOf = args => {
    assert.ok(args.transaction?.data);
    return args.transaction;
  };
  const mutable = (row, tx, name) => row && ({
    ...row,
    async update(values, args) {
      assert.equal(txOf(args), tx);
      assert.ok(!tx.readOnly);
      write(name + '.update');
      Object.assign(row, values);
      Object.assign(this, values);
    }
  });
  function repository(model, name) {
    const read = args => {
      const tx = txOf(args);
      return tx.data[name].filter(row => Object.entries(args.where).every(([k, v]) => String(row[k]) === String(v)))
        .map(row => mutable(row, tx, name));
    };
    t.mock.method(model, 'findOne', async args => read(args)[0] ?? null);
    t.mock.method(model, 'findAll', async args => read(args));
    t.mock.method(model, 'create', async (values, args) => {
      const tx = txOf(args);
      assert.ok(!tx.readOnly);
      write(name + '.create');
      const row = { ...values, id: String(tx.data[name].length + 1) };
      tx.data[name].push(row);
      return mutable(row, tx, name);
    });
  }

  for (const [model, name] of [
    [db.SupplierInvoiceClarifications, 'cases'], [db.SupplierInvoiceClarificationLines, 'disputed'],
    [db.SupplierInvoiceClarificationActions, 'actions'], [db.SupplierInvoiceClarificationOutbox, 'outbox'],
    [db.SupplierPaymentLedgerCommands, 'commands'], [db.SupplierPaymentLedgerEvents, 'events'],
    [db.SupplierInvoiceLineLedgerBalances, 'projections'], [db.SupplierPaymentTransactions, 'payments'],
    [db.SupplierPaymentAllocations, 'allocations'], [db.SupplierPaymentAllocationReversals, 'reversals']
  ]) repository(model, name);

  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findOne', async args => {
    const tx = txOf(args);
    assert.deepEqual(args.where, { invoice_id: '10' });
    if (!tx.readOnly) assert.equal(args.lock, 'UPDATE');
    return options.enrolled === false ? null : { invoice_id: '10' };
  });
  t.mock.method(db.SupplierInvoices, 'findByPk', async (id, args) => {
    assert.equal(id, '10');
    return txOf(args).data.invoice;
  });
  t.mock.method(db.SupplierInvoices, 'findOne', async args => {
    const tx = txOf(args);
    return String(args.where.supplier_organization_id) === '4' ? tx.data.invoice : null;
  });
  t.mock.method(db.PurchaseOrders, 'findByPk', async (id, args) => {
    txOf(args);
    assert.equal(id, '9');
    assert.equal(args.lock, 'UPDATE');
    return order;
  });
  t.mock.method(financeRead, 'getScopedOrder', async (request, tx) => {
    assert.ok(tx.data);
    if (request.accessScope.associationId !== '2') throw Object.assign(Error('PO not found'), { statusCode: 404 });
    return order;
  });
  t.mock.method(db.SupplierInvoiceItems, 'findAll', async args => {
    txOf(args);
    if (args.include) return [lines.find(line => line.purchase_order_item_id === args.where.purchase_order_item_id)];
    assert.equal(args.where.supplier_invoice_id, '10');
    return lines;
  });
  t.mock.method(db.AuditLogs, 'create', async (row, args) => {
    write('audit.create');
    txOf(args).data.audit.push(row);
  });
  return {
    snapshot: () => structuredClone(state), writes, failAt: name => { failing = name; },
    supersede: () => { state.invoice.is_current = 0; }
  };
}

async function delivered() {
  await clarification.create(req(finance, createBody));
  await clarification.send(req(finance));
  await clarification.acknowledge(req(supplier));
}

test('Finance creates exact partial holds on two lines in one transaction and replays without duplicate events', async t => {
  const f = fixture(t);
  const body = { lines: [...createBody.lines,
    { invoice_item_id: '12', amount_cents: '100', reason: 'DETAILS', evidence_ref: 'GRN-2' }] };
  const result = await clarification.create(req(finance, body));
  assert.deepEqual(await clarification.create(req(finance, { lines: body.lines.slice().reverse() })), result);
  assert.equal(f.snapshot().cases.length, 1);
  assert.deepEqual(f.snapshot().events.map(event => [event.event_type, event.invoice_item_id, event.amount_cents]),
    [['PLACE_HOLD', '11', '30'], ['PLACE_HOLD', '12', '100']]);
  assert.deepEqual(f.snapshot().projections.map(row => row.held_cents), ['30', '100']);
  await assert.rejects(clarification.create(req(finance, createBody, 'different-key')), /matching active dispute/);
  assert.equal(f.snapshot().audit.length, 3);
});

test('authorization and cohort checks deny cross-association, Purchasing, unpermissioned and unenrolled commands', async t => {
  const f = fixture(t, { enrolled: false });
  const cross = { user: { ...finance.user, association_id: '3' }, accessScope: { associationId: '3' } };
  await assert.rejects(clarification.create(req(cross, createBody)), { statusCode: 409 });
  await assert.rejects(clarification.create(req(finance, createBody)), /not enrolled/);
  for (const user of [
    { ...finance.user, roles: [{ code: 'PURCHASING_OFFICER' }] }, { ...finance.user, permissions: [] }
  ]) {
    await assert.rejects(clarification.create(req({ ...finance, user }, createBody)), { statusCode: 403 });
  }
  assert.deepEqual(f.writes, []);
});

test('cross-association and foreign Supplier sessions cannot access an enrolled request', async t => {
  const f = fixture(t);
  const cross = { user: { ...finance.user, association_id: '3' }, accessScope: { associationId: '3' } };
  await assert.rejects(clarification.create(req(cross, createBody)), { statusCode: 404 });
  await clarification.create(req(finance, createBody));
  await clarification.send(req(finance));
  const foreign = { supplierUser: { id: '9', supplier_organization_id: '5' } };
  await assert.rejects(clarification.listSupplier(req(foreign)), { statusCode: 404 });
  await assert.rejects(clarification.acknowledge(req(foreign)), { statusCode: 404 });
  await assert.rejects(clarification.resolve(req(supplier)), { statusCode: 403 });
  assert.equal(f.snapshot().outbox[0].acknowledged_at, undefined);
});

test('overlapping or excessive holds cannot consume already authorized cents', async t => {
  const f = fixture(t, { allocated: true });
  const before = f.snapshot();
  await assert.rejects(clarification.create(req(finance, createBody)), /exceeds unreviewed/);
  await assert.rejects(clarification.create(req(finance, {
    lines: [{ ...createBody.lines[0], amount_cents: '20.01' }]
  })), { statusCode: 400 });
  assert.deepEqual(f.snapshot(), before);
  await clarification.create(req(finance, { lines: [{ ...createBody.lines[0], amount_cents: '20' }] }));
  assert.equal(f.snapshot().projections[0].held_cents, '20');
});

test('a failed or unacknowledged send has no SLA and acknowledgement starts exactly 24 hours once', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: at });
  const f = fixture(t);
  await clarification.create(req(finance, createBody));
  assert.deepEqual(await clarification.listSupplier(req(supplier)), []);
  f.failAt('audit.create');
  await assert.rejects(clarification.send(req(finance)), /failure at audit/);
  assert.deepEqual(f.snapshot().outbox, []);
  f.failAt(null);
  const queued = await clarification.send(req(finance));
  assert.deepEqual(await clarification.send(req(finance)), queued);
  assert.equal(queued.sent_at, null);
  assert.equal(queued.due_at, null);
  await assert.rejects(clarification.respond(req(supplier, responseBody)), /has not been acknowledged/);
  f.failAt('audit.create');
  await assert.rejects(clarification.acknowledge(req(supplier)), /failure at audit/);
  assert.equal(f.snapshot().outbox[0].acknowledged_at, undefined);
  f.failAt(null);
  const sent = await clarification.acknowledge(req(supplier));
  assert.equal(sent.sent_at.getTime(), at.getTime());
  assert.equal(sent.due_at.getTime(), at.getTime() + millisecondsInDay);
  assert.equal(sent.acknowledged_by_supplier_user_id, '8');
  t.mock.timers.tick(1000);
  assert.deepEqual(await clarification.acknowledge(req(supplier)), sent);
  assert.equal(f.snapshot().outbox.length, 1);
});

test('Supplier response replay and partial/full Finance resolution preserve the original invoice and authorization', async t => {
  const f = fixture(t);
  await delivered();
  const response = await clarification.respond(req(supplier, responseBody));
  assert.deepEqual(await clarification.respond(req(supplier, responseBody)), response);
  await assert.rejects(clarification.respond(req(supplier, { ...responseBody, explanation: 'changed' })), { statusCode: 409 });
  const decision = { response_id: response.id, decision: 'ACCEPT', reason: 'MATCHED', evidence_ref: 'GRN-2',
    lines: [{ invoice_item_id: '11', amount_cents: '10' }] };
  const partial = await clarification.resolve(req(finance, decision));
  assert.equal(partial.closed, false);
  assert.equal(f.snapshot().projections[0].held_cents, '20');
  assert.equal(f.snapshot().projections[0].authorized_cents, '0');
  await assert.rejects(clarification.resolve(req(finance, {
    ...decision, lines: [{ invoice_item_id: '11', amount_cents: '21' }]
  }, 'over')), { statusCode: 409 });
  const last = { ...decision, lines: [{ invoice_item_id: '11', amount_cents: '20' }] };
  const closed = await clarification.resolve(req(finance, last, 'last'));
  assert.equal(closed.closed, true);
  assert.deepEqual(await clarification.resolve(req(finance, last, 'last')), closed);
  await assert.rejects(clarification.respond(req(supplier, responseBody, 'new-response')), /closed/);
  assert.equal(f.snapshot().projections[0].held_cents, '0');
  assert.equal(f.snapshot().projections[0].authorized_cents, '0');
  assert.deepEqual(f.snapshot().events.map(event => event.event_type), ['PLACE_HOLD', 'RESOLVE_HOLD', 'RESOLVE_HOLD']);
  assert.deepEqual(f.snapshot().invoice, original);
  const listed = await clarification.listSupplier(req(supplier));
  assert.equal(listed[0].lines[0].unresolved_cents, '0');
});

test('correction-required holds remain in place and no successor or verification is fabricated', async t => {
  const f = fixture(t);
  await delivered();
  await assert.rejects(clarification.respond(req(supplier, { ...responseBody, corrected_invoice_supplied: true })), /unavailable/);
  const reply = await clarification.respond(req(supplier, responseBody));
  await clarification.resolve(req(finance, {
    response_id: reply.id, decision: 'REQUIRE_CORRECTION', reason: 'NEW_DOCUMENT', evidence_ref: 'GRN-2'
  }));
  await assert.rejects(clarification.respond(req(supplier, responseBody, 'later')), /requires a corrected invoice/);
  assert.deepEqual(f.snapshot().invoice, original);
  assert.equal(f.snapshot().events.length, 1);
  assert.equal(f.snapshot().projections[0].held_cents, '30');
});

test('rejecting a response preserves the hold, allows another response, and rejects an obsolete response reference', async t => {
  const f = fixture(t);
  await delivered();
  const first = await clarification.respond(req(supplier, responseBody));
  await clarification.resolve(req(finance, {
    response_id: first.id, decision: 'REJECT', reason: 'INSUFFICIENT', evidence_ref: 'GRN-2'
  }));
  const second = await clarification.respond(req(supplier, responseBody, 'second'));
  assert.notEqual(first.id, second.id);
  await assert.rejects(clarification.resolve(req(finance, {
    response_id: first.id, decision: 'ACCEPT', reason: 'MATCHED', evidence_ref: 'GRN-2',
    lines: [{ invoice_item_id: '11', amount_cents: '30' }]
  }, 'obsolete')), /currently reviewable/);
  assert.equal(f.snapshot().events.length, 1);
});

test('superseded requests are historical and cannot accept active responses', async t => {
  const f = fixture(t);
  await delivered();
  f.supersede();
  assert.equal((await clarification.listSupplier(req(supplier)))[0].status, 'INACTIVE');
  await assert.rejects(clarification.respond(req(supplier, responseBody)), /not eligible/);
});

test('overdue processing starts at the exact deadline, queues once, and never releases holds', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: at });
  const f = fixture(t);
  await delivered();
  t.mock.timers.tick(millisecondsInDay - 1);
  assert.deepEqual(await clarification.processOverdue(req(finance)), { status: 'AWAITING_RESPONSE', queued: [] });
  t.mock.timers.tick(1);
  assert.deepEqual(await clarification.processOverdue(req(finance)), { status: 'OVERDUE', queued: ['REMINDER', 'ESCALATION'] });
  assert.deepEqual(await clarification.processOverdue(req(finance)), { status: 'OVERDUE', queued: [] });
  assert.equal(f.snapshot().outbox.length, 3);
  assert.equal(f.snapshot().events.length, 1);
  assert.equal(f.snapshot().projections[0].held_cents, '30');
  assert.equal(f.snapshot().projections[0].authorized_cents, '0');
});

test('serialized competing disputes and duplicate responses commit only one effect', async t => {
  const f = fixture(t);
  const full = { lines: [{ ...createBody.lines[0], amount_cents: '100' }] };
  const claims = await Promise.allSettled([
    clarification.create(req(finance, full)), clarification.create(req(finance, full, 'other'))
  ]);
  assert.deepEqual(claims.map(result => result.status), ['fulfilled', 'rejected']);
  await clarification.send(req(finance));
  await clarification.acknowledge(req(supplier));
  const responses = await Promise.all([
    clarification.respond(req(supplier, responseBody)), clarification.respond(req(supplier, responseBody))
  ]);
  assert.deepEqual(responses[0], responses[1]);
  assert.equal(f.snapshot().events.length, 1);
  assert.equal(f.snapshot().actions.length, 1);
});

for (const phase of ['events.create', 'projections.update', 'audit.create', 'disputed.create']) {
  test('clarification creation rolls back ledger, projection and case on ' + phase, async t => {
    const f = fixture(t);
    const before = f.snapshot();
    f.failAt(phase);
    await assert.rejects(clarification.create(req(finance, createBody)), new RegExp('failure at ' + phase));
    assert.deepEqual(f.snapshot(), before);
  });
}

test('resolution action failure rolls back the resolved event, line amount and closure', async t => {
  const f = fixture(t);
  await delivered();
  const response = await clarification.respond(req(supplier, responseBody));
  const before = f.snapshot();
  f.failAt('actions.create');
  await assert.rejects(clarification.resolve(req(finance, {
    response_id: response.id, decision: 'ACCEPT', reason: 'MATCHED', evidence_ref: 'GRN-2',
    lines: [{ invoice_item_id: '11', amount_cents: '30' }]
  })), /failure at actions/);
  assert.deepEqual(f.snapshot(), before);
});

test('Finance can separately authorize resolved cents using approved receipt and submission evidence', async t => {
  const f = fixture(t);
  await delivered();
  const response = await clarification.respond(req(supplier, responseBody));
  await clarification.resolve(req(finance, {
    response_id: response.id, decision: 'ACCEPT', reason: 'MATCHED', evidence_ref: 'GRN-2',
    lines: [{ invoice_item_id: '11', amount_cents: '30' }]
  }));
  t.mock.method(db.AuditLogs, 'findByPk', async () => ({
    action: 'SUPPLIER_INVOICE_SUBMITTED', entity_type: 'supplier_invoice', entity_id: '10',
    new_values: JSON.stringify({ purchaseOrderId: '9', supplierId: '4',
      header: { invoice_number: 'INV-10' }, lines })
  }));
  t.mock.method(operations, 'invoiceCapacity', async () => [
    { purchase_order_item_id: '5', eligible_quantity: '1.000', unit_price: '1.00' }
  ]);
  const result = await commands.executeFinanceCommand(finance, {
    operation: 'AUTHORIZE', invoiceId: '10', invoiceItemId: '11', idempotencyKey: 'auth',
    amountCents: '30', reason: 'MATCHED', evidenceRef: '80'
  });
  assert.equal(result.remainingCapacityCents, '30');
  assert.deepEqual(f.snapshot().events.map(event => event.event_type), ['PLACE_HOLD', 'RESOLVE_HOLD', 'AUTHORIZE']);
});

test('legacy whole-invoice review rejects an enrolled invoice before updating or auditing it', async t => {
  const queries = [];
  t.mock.method(db.sequelize, 'transaction', async work => work({}));
  t.mock.method(db.sequelize, 'query', async query => {
    queries.push(query);
    assert.match(query, /^SELECT/);
    return query.includes('FROM supplier_payment_allocations') ? [] : [original];
  });
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findOne', async () => ({ invoice_id: '10' }));
  await assert.rejects(financeWorkflow.reviewInvoice({ ...req(finance, { decision: 'VERIFY' }), params: { id: '10' } }),
    /requires line-level Finance review/);
  assert.equal(queries.length, 3);
});

test('clarification migration source is additive and drops in reverse dependency order', async () => {
  const tables = [];
  const indexes = [];
  const S = {
    BIGINT: { UNSIGNED: 'BIGINT' }, STRING: length => 'VARCHAR' + length,
    CHAR: length => 'CHAR' + length, DATE: precision => 'DATE' + precision, JSON: 'JSON'
  };
  const existing = new Set(['supplier_invoice_ledger_versions', 'supplier_invoice_items', 'users',
    'supplier_users', 'supplier_payment_ledger_events']);
  await migration.up({
    async createTable(name, columns) {
      for (const column of Object.values(columns)) {
        if (column.references) assert.ok(existing.has(column.references.model) || column.references.model === name);
      }
      tables.push(name);
      existing.add(name);
    },
    async addIndex(name, keys, index) {
      assert.ok(tables.includes(name));
      if (index.unique) indexes.push(keys);
    }
  }, S);
  assert.equal(tables.length, 4);
  assert.ok(indexes.some(keys => keys.join(',') === 'clarification_id,event_type'));
  const dropped = [];
  await migration.down({ async dropTable(name) { dropped.push(name); } });
  assert.deepEqual(dropped, [...tables].reverse());
});



test('disputes cannot consume already paid cents on a ledger invoice', async t => {
  const f = fixture(t, { paid: true });
  const before = f.snapshot();
  await assert.rejects(clarification.create(req(finance, createBody)), /exceeds unreviewed/);
  assert.deepEqual(f.snapshot(), before);
  await clarification.create(req(finance, { lines: [{ ...createBody.lines[0], amount_cents: '20' }] }));
  const line = f.snapshot().projections[0];
  assert.deepEqual([line.held_cents, line.authorized_cents, line.active_verified_cents], ['20', '80', '60']);
});

test('Finance sees queued overdue work and an unreviewed response is not automatically adequate', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: at });
  fixture(t);
  await delivered();
  await clarification.respond(req(supplier, responseBody));
  assert.equal((await clarification.listFinance(req(finance)))[0].status, 'FINANCE_REVIEW_PENDING');
  t.mock.timers.tick(millisecondsInDay);
  await clarification.processOverdue(req(finance));
  const [caseRow] = await clarification.listFinance(req(finance));
  assert.equal(caseRow.status, 'OVERDUE');
  assert.deepEqual(caseRow.outbox.map(event => event.type), ['SEND', 'REMINDER', 'ESCALATION']);
  assert.equal(caseRow.outbox[2].acknowledged_at, null);
  assert.equal((await clarification.listSupplier(req(supplier)))[0].outbox, undefined);
});

