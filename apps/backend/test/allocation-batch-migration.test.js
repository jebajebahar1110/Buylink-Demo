'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const migration = require('../migrations/20261120085500-add-allocation-batch-number');

const table = 'delivery_batch_items';
const support = 'po_allocation_id';
const composite = 'uq_po_allocation_batch_number';
const Sequelize = { TINYINT: { UNSIGNED: 'TINYINT UNSIGNED' } };

function fixture({ keepSupport = false, invalidParents = false, duplicates = false, mismatches = false } = {}) {
  const indexes = new Map();
  const rows = [{ id: '1', parent: 1, batch: undefined, updatedAt: 'unchanged' },
    { id: '2', parent: 2, batch: undefined, updatedAt: 'unchanged' }];
  const applied = new Set();
  const trace = [];
  const index = (name, fields, unique) => ({
    name, type: 'BTREE', unique, fields: fields.map(attribute => ({ attribute, length: null })),
  });
  indexes.set(support, index(support, [support], false));
  const state = { column: null, fault: null };
  function step(name, mutate = () => {}) {
    trace.push(name);
    if (state.fault === name + ':before') throw new Error('Injected ' + state.fault);
    mutate();
    assert.ok(indexes.has(support) || indexes.has(composite), 'FK must retain a supporting key');
    if (state.fault === name + ':after') throw new Error('Injected ' + state.fault);
  }
  const qi = {
    async describeTable(t) {
      assert.equal(t, table);
      return state.column ? { batch_number: state.column } : {};
    },
    async showIndex(t) { assert.equal(t, table); return [...indexes.values()]; },
    async addColumn(t, name, options) {
      assert.equal(t, table);
      assert.equal(name, 'batch_number');
      step('add-column', () => {
        state.column = { type: 'TINYINT(3) UNSIGNED', allowNull: options.allowNull, defaultValue: null };
        assert.equal(options.type, 'TINYINT UNSIGNED');
        rows.forEach(row => { row.batch = null; });
      });
    },
    async changeColumn(t, name, options) {
      assert.equal(t, table);
      assert.equal(name, 'batch_number');
      step('tighten-column', () => {
        assert.equal(options.allowNull, false);
        assert.ok(rows.every(row => row.batch != null));
        state.column.allowNull = false;
      });
    },
    async addIndex(t, options) {
      assert.equal(t, table);
      const addingComposite = options.name === composite;
      step(addingComposite ? 'add-composite' : 'restore-support', () => {
        assert.equal(options.using, undefined);
        assert.deepEqual(options.fields, addingComposite ? [support, 'batch_number'] : [support]);
        assert.equal(options.unique, addingComposite);
        indexes.set(options.name, index(options.name, options.fields, options.unique));
        if (addingComposite && !keepSupport) indexes.delete(support);
      });
    },
    async removeIndex(t, name) {
      assert.equal(t, table);
      step(name === support ? 'remove-support' : 'remove-composite', () => {
        assert.ok(indexes.has(name === support ? composite : support));
        assert.ok(indexes.delete(name));
      });
    },
    async removeColumn(t, name) {
      assert.equal(t, table);
      assert.equal(name, 'batch_number');
      step('drop-column', () => {
        assert.ok(!indexes.has(composite));
        state.column = null;
        rows.forEach(row => { row.batch = undefined; });
      });
    },
    sequelize: {
      async query(sql) {
        if (sql.includes('NOT BETWEEN')) {
          step('preflight-parents');
          return [invalidParents ? [{ invalid: 1 }] : []];
        }
        if (sql.includes('HAVING COUNT(*)')) {
          assert.match(sql, /GROUP BY item\.po_allocation_id, batch\.batch_number/);
          step('preflight-duplicates');
          return [duplicates ? [{ duplicate: 1 }] : []];
        }
        if (sql.includes('UPDATE')) {
          assert.match(sql, /WHERE item\.batch_number IS NULL/);
          assert.match(sql, /item\.updated_at = item\.updated_at/);
          step('backfill', () => rows.forEach(row => {
            if (row.batch === null) row.batch = row.parent;
          }));
          return [[]];
        }
        assert.match(sql, /item\.batch_number <> batch\.batch_number/);
        step('verify-backfill');
        return [mismatches ? [{ mismatch: 1 }] : []];
      },
    },
  };
  return {
    qi, state, indexes, rows, trace, applied,
    async up() { await migration.up(qi, Sequelize); step('ledger-add', () => applied.add('10')); },
    async down() { await migration.down(qi); step('ledger-remove', () => applied.delete('10')); },
    schema() { return { column: state.column, indexes: [...indexes.values()] }; },
  };
}

for (const keepSupport of [false, true]) {
  test('rollback restores the baseline and reapply converges, retained standalone key=' + keepSupport, async () => {
    const f = fixture({ keepSupport });
    const baseline = f.schema();
    const originals = structuredClone(f.rows);
    await f.up();
    const final = structuredClone(f.schema());
    assert.deepEqual([...f.indexes.keys()], [composite]);
    await f.down();
    assert.ok(f.trace.indexOf('restore-support') < f.trace.indexOf('remove-composite'));
    assert.deepEqual(f.schema(), baseline);
    assert.deepEqual(f.rows, originals);
    assert.equal(f.applied.size, 0);
    await migration.down(f.qi);
    assert.deepEqual(f.schema(), baseline);
    await f.up();
    assert.deepEqual(f.schema(), final);
    assert.deepEqual(f.rows.map(row => row.batch), [1, 2]);
    assert.equal(f.applied.size, 1);
  });
}

for (const [flag, error] of [
  ['invalidParents', /missing or invalid parent/],
  ['duplicates', /duplicate projected allocation/],
  ['mismatches', /backfill is incomplete/],
]) {
  test('rejects ' + flag + ' without recording migration 10', async () => {
    const f = fixture({ [flag]: true });
    await assert.rejects(f.up(), error);
    assert.equal(f.applied.size, 0);
    assert.equal(f.trace.includes('add-column'), flag === 'mismatches');
    assert.ok(!f.trace.includes('tighten-column'));
  });
}

for (const fault of ['add-column:before', 'add-column:after', 'backfill:before', 'backfill:after',
  'verify-backfill:before', 'tighten-column:before', 'tighten-column:after', 'add-composite:before',
  'add-composite:after', 'remove-support:before', 'remove-support:after', 'ledger-add:before']) {
  test('up failure boundary ' + fault, async () => {
    const f = fixture({ keepSupport: true });
    const original = f.rows.map(({ id, updatedAt }) => ({ id, updatedAt }));
    f.state.fault = fault;
    await assert.rejects(f.up(), /Injected/);
    assert.equal(f.applied.size, 0);
    const partial = structuredClone(f.schema());
    const rows = structuredClone(f.rows);
    const operations = f.trace.length;
    f.state.fault = null;
    if (!partial.column) {
      await f.up();
      assert.equal(f.applied.size, 1);
      assert.deepEqual(f.rows.map(row => row.batch), [1, 2]);
    } else {
      await assert.rejects(f.up(), /already present or partially applied/);
      assert.equal(f.trace.length, operations);
      assert.equal(f.applied.size, 0);
      assert.deepEqual(f.schema(), partial);
      assert.deepEqual(f.rows, rows);
    }
    assert.deepEqual(f.rows.map(({ id, updatedAt }) => ({ id, updatedAt })), original);
  });
}

for (const fault of ['restore-support:before', 'restore-support:after', 'remove-composite:before',
  'remove-composite:after', 'drop-column:before', 'drop-column:after', 'ledger-remove:before']) {
  test('down resumes safely at ' + fault, async () => {
    const f = fixture();
    const baseline = f.schema();
    const original = structuredClone(f.rows);
    await f.up();
    f.state.fault = fault;
    await assert.rejects(f.down(), /Injected/);
    assert.ok(f.applied.has('10'));
    assert.ok(f.indexes.has(support) || f.indexes.has(composite));
    f.state.fault = null;
    await f.down();
    assert.deepEqual(f.schema(), baseline);
    assert.deepEqual(f.rows, original);
    assert.equal(f.applied.size, 0);
  });
}

test('down refuses a malformed support index before removing the composite key', async () => {
  const f = fixture({ keepSupport: true });
  await f.up();
  f.indexes.set(support, { name: support, unique: true, type: 'BTREE', fields: [{ attribute: support }] });
  await assert.rejects(f.down(), /Unexpected po_allocation_id index definition/);
  assert.ok(f.indexes.has(composite));
  assert.ok(f.applied.has('10'));
});

test('installed MariaDB query generator omits explicit USING BTREE for rollback support', () => {
  const { Sequelize: ORM } = require('sequelize');
  const orm = new ORM('fixture', 'fixture', '', { dialect: 'mariadb', logging: false });
  const sql = orm.getQueryInterface().queryGenerator.addIndexQuery(table, {
    name: support, fields: [support], unique: false,
  });
  assert.match(sql, /ADD INDEX `po_allocation_id` \(`po_allocation_id`\)/);
  assert.doesNotMatch(sql, /USING BTREE/i);
});
