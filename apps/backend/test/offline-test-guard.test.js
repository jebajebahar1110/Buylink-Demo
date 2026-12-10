'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Socket, Server } = require('node:net');
const mariadb = require('mariadb');
const { Sequelize } = require('sequelize');

test('offline preload blocks MariaDB, Sequelize authentication and external sockets', () => {
  assert.throws(() => mariadb.createConnection({}), /Database connections are disabled/);
  assert.throws(() => mariadb.createPool({}), /Database connections are disabled/);
  assert.throws(() => require('mariadb/callback').createConnection({}), /Database connections are disabled/);
  assert.throws(() => Sequelize.prototype.authenticate(), /Database connections are disabled/);
  assert.throws(() => new Socket().connect({ host: 'invalid.invalid', port: 1 }), /Outbound connections are disabled/);
  assert.throws(() => new Server().listen(0, '127.0.0.1'), /Only explicit offline HTTP tests/);
});
test('ordinary backend testing is explicitly restricted to guarded test files', () => {
  const fs = require('node:fs');
  const pkg = require('../package.json');
  const runner = fs.readFileSync(require.resolve('../scripts/run-offline-tests.js'), 'utf8');
  assert.equal(pkg.scripts.test, 'node scripts/run-offline-tests.js');
  assert.match(runner, /'--require', '\.\/scripts\/offline-test-guard\.js', '--test'/);
  assert.match(runner, /test\/\$\{name\}\.test\.js/);
  assert.doesNotMatch(runner, /test-db-connection/);
  assert.match(runner, /BUYLINK_ALLOW_LIVE_DB_TEST: ''/);
});
