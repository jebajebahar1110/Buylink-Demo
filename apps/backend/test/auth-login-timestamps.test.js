'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('../src/services/auth.service');
const admin = require('../src/services/admin.service');
const organization = require('../src/services/organization.service');

const email = 'login-timestamps@example.invalid';
const initial = {
  id: 999, association_id: 4, full_name: 'Timestamp Fixture', email, status: 'ACTIVE',
  last_login_at: new Date('2000-01-01T00:00:00Z'),
  updated_at: new Date('2000-01-02T00:00:00Z')
};
const nameChange = { full_name: 'Changed Fixture' };

function fixture(t, { activeRole = true, beforeAccess } = {}) {
  const row = { ...initial };
  const writes = [];
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize.connectionManager, 'getConnection', async () => {
    assert.fail('Timestamp tests must not open a database connection.');
  });
  t.mock.method(db.sequelize, 'transaction', async work => work(transaction));
  t.mock.method(db.Users, 'findOne', async options => {
    if (options.transaction) {
      assert.deepEqual(options.where, { id: 999, association_id: 4 });
      assert.equal(options.lock, transaction.LOCK.UPDATE);
    } else {
      assert.deepEqual(options.where, { email, status: 'ACTIVE' });
    }
    return db.Users.build(row, { isNewRecord: false, raw: true });
  });
  t.mock.method(bcrypt, 'compare', async password => password === 'fixture-password');
  t.mock.method(jwt, 'sign', () => 'fixture-token');
  t.mock.method(db.UserRoles, 'findAll', async () => {
    if (beforeAccess) await beforeAccess();
    return activeRole ? [{ role: { id: 1, role_code: 'ASSOCIATION_ADMIN', permissions: [] } }] : [];
  });
  t.mock.method(db.sequelize, 'query', async (input, options) => {
    // Run the real Sequelize SQL generator and model save. Simulate MariaDB's
    // automatic timestamp only if the SQL leaves updated_at unassigned.
    const sql = typeof input === 'string' ? input : input.query;
    const match = /^UPDATE `users` SET (.*?) WHERE `id` = \$([0-9]+)$/.exec(sql);
    assert.ok(match, 'Expected an update scoped to the synthetic user.');
    const bind = input.bind ?? options.bind;
    assert.equal(bind[Number(match[2]) - 1], 999);
    const fields = {};
    for (const assignment of match[1].split(',')) {
      const part = /^`(\w+)`=(?:\$([0-9]+)|`(\w+)`)$/.exec(assignment);
      assert.ok(part, 'Unexpected Sequelize assignment.');
      const [, column, parameter, reference] = part;
      assert.ok(['last_login_at', 'updated_at', 'full_name'].includes(column));
      fields[column] = reference ?? null;
      if (reference) {
        assert.equal(reference, column);
      } else {
        const value = bind[Number(parameter) - 1];
        row[column] = column.endsWith('_at') && !(value instanceof Date)
          ? new Date(value.replace(' ', 'T') + 'Z')
          : value;
      }
    }
    if (!Object.hasOwn(fields, 'updated_at')) row.updated_at = new Date('2099-01-01T00:00:00Z');
    writes.push(fields);
    return [options.instance, 1];
  });
  return { row, writes };
}

test('successful login advances only last_login_at', async t => {
  const { row, writes } = fixture(t);
  assert.equal((await auth.login(email, 'fixture-password')).token, 'fixture-token');
  assert.ok(row.last_login_at > initial.last_login_at);
  assert.deepEqual(row.updated_at, initial.updated_at);
  assert.deepEqual(writes, [{ last_login_at: null, updated_at: 'updated_at' }]);
});

test('wrong password and missing active role leave both timestamps unchanged', async t => {
  const { row, writes } = fixture(t, { activeRole: false });
  assert.equal(await auth.login(email, 'wrong-password'), null);
  await assert.rejects(auth.login(email, 'fixture-password'), { statusCode: 403 });
  assert.deepEqual(row.last_login_at, initial.last_login_at);
  assert.deepEqual(row.updated_at, initial.updated_at);
  assert.equal(writes.length, 0);
});

for (const [service, update] of [
  ['Admin', () => admin.updateUser(4, 999, nameChange)],
  ['Organization', () => organization.updateUser({
    params: { userId: '999' }, user: { association_id: 4 }, body: nameChange
  })]
]) {
  test(service + ' profile change advances updated_at and preserves last_login_at', async t => {
    const { row, writes } = fixture(t);
    await update();
    assert.equal(row.full_name, nameChange.full_name);
    assert.ok(row.updated_at > initial.updated_at);
    assert.deepEqual(row.last_login_at, initial.last_login_at);
    assert.equal(writes.length, 1);
    assert.equal(Object.hasOwn(writes[0], 'last_login_at'), false);
  });
}

test('login preserves a newer profile timestamp written after the user read', async t => {
  let profileTimestamp;
  const { row, writes } = fixture(t, {
    async beforeAccess() {
      await admin.updateUser(4, 999, nameChange);
      profileTimestamp = row.updated_at;
    }
  });
  await auth.login(email, 'fixture-password');
  assert.ok(profileTimestamp > initial.updated_at);
  assert.equal(row.full_name, nameChange.full_name);
  assert.deepEqual(row.updated_at, profileTimestamp);
  assert.ok(row.last_login_at > initial.last_login_at);
  assert.deepEqual(writes[1], { last_login_at: null, updated_at: 'updated_at' });
});

test('MariaDB login SQL binds the UTC instant and leaves account timestamp as a column expression', () => {
  const instant = new Date('2026-12-01T05:45:30.000+05:30');
  const generator = db.sequelize.getQueryInterface().queryGenerator;
  const result = generator.updateQuery('users', {
    last_login_at: instant,
    updated_at: db.sequelize.col('updated_at')
  }, { id: 999 }, {}, db.Users.rawAttributes);
  assert.equal(db.sequelize.options.timezone, '+00:00');
  assert.match(result.query, /`updated_at`=`updated_at`/);
  assert.match(JSON.stringify(result.bind), /2026-12-01 00:15:30/);
  const projected = db.Users.build({ last_login_at: instant }).toJSON();
  assert.equal(JSON.parse(JSON.stringify(projected)).last_login_at, '2026-12-01T00:15:30.000Z');
});
