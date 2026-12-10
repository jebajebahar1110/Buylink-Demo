'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const migration = require('../migrations/20261203100000-create-supplier-payment-ledger-foundation');
const defineLedger = require('../models/supplierPaymentLedger');

const S = {
  BIGINT: { UNSIGNED: 'BIGINT UNSIGNED' },
  INTEGER: { UNSIGNED: 'INTEGER UNSIGNED' },
  STRING: length => 'VARCHAR(' + length + ')',
  CHAR: length => 'CHAR(' + length + ')',
  DATE: 'DATE',
  JSON: 'JSON'
};
const versions = 'supplier_invoice_ledger_versions';
const commands = 'supplier_payment_ledger_commands';
const events = 'supplier_payment_ledger_events';
const balances = 'supplier_invoice_line_ledger_balances';
const tables = [versions, commands, events, balances];

test('additive migration creates tables and indexes in dependency order without touching legacy rows', async () => {
  const created = new Map();
  const indexes = new Map();
  const existing = new Set([
    'supplier_invoices', 'supplier_invoice_items', 'supplier_payment_allocations',
    'supplier_payment_allocation_reversals', 'associations', 'users'
  ]);
  await migration.up({
    async createTable(name, fields, options) {
      assert.equal(options.engine, 'InnoDB');
      assert.equal(created.has(name), false);
      for (const field of Object.values(fields)) {
        if (!field.references) continue;
        const target = field.references.model;
        assert.ok(target === name || existing.has(target) || created.has(target), 'missing FK target: ' + target);
        assert.equal(field.onDelete, 'RESTRICT');
      }
      created.set(name, fields);
      indexes.set(name, []);
    },
    async addIndex(table, fields, options) {
      assert.ok(created.has(table));
      assert.ok(fields.every(field => Object.hasOwn(created.get(table), field)));
      indexes.get(table).push({ fields, ...options });
    }
  }, S);
  assert.deepEqual([...created.keys()], tables);
  assert.equal(created.get(versions).invoice_id.primaryKey, true);
  assert.equal(created.get(balances).invoice_item_id.primaryKey, true);
  assert.deepEqual(created.get(events).invoice_id.references, { model: versions, key: 'invoice_id' });
  assert.deepEqual(created.get(events).reservation_event_id.references, { model: events, key: 'id' });
  assert.deepEqual(indexes.get(commands), [{
    name: 'uq_spl_command_scope', unique: true, fields: ['association_id', 'operation', 'idempotency_key']
  }]);
  assert.ok(indexes.get(events).some(index => index.unique &&
    index.fields.join(',') === 'command_id,event_ordinal'));
  assert.deepEqual(indexes.get(events).map(index => index.fields), [
    ['command_id', 'event_ordinal'], ['invoice_id', 'invoice_item_id', 'id'],
    ['reservation_event_id', 'id'], ['allocation_id', 'id']
  ]);
  assert.deepEqual(indexes.get(balances)[0].fields, ['invoice_id', 'invoice_item_id']);

  const registered = defineLedger({
    define(name, fields, options) { return { name, fields, options }; }
  }, S);
  assert.equal(registered.length, 4);
  for (const model of registered) {
    assert.deepEqual(model.fields, created.get(model.options.tableName));
    assert.deepEqual(model.options.indexes || [], indexes.get(model.options.tableName));
    assert.equal(typeof model.associate, 'function');
  }
});

test('migration down drops only the additive tables in reverse dependency order', async () => {
  const dropped = [];
  await migration.down({ async dropTable(name) { dropped.push(name); } });
  assert.deepEqual(dropped, [...tables].reverse());
});

