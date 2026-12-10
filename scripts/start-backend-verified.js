'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..', 'apps', 'backend');
require(path.join(backendRoot, 'node_modules', 'dotenv')).config({
  path: path.join(backendRoot, '.env'),
  override: true,
});

const blockedPorts = new Set([3306, 3307, 3308]);
const configuredPort = Number(process.env.DB_PORT);
assert.ok(Number.isInteger(configuredPort) && configuredPort > 0, 'DB_PORT must be configured in apps/backend/.env');
assert.ok(!blockedPorts.has(configuredPort), `Refusing to start against reserved port ${configuredPort}`);

const db = require(path.join(backendRoot, 'models'));

(async () => {
  await db.sequelize.authenticate();
  const [[ident]] = await db.sequelize.query(
    'SELECT @@port AS port, DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account'
  );
  assert.equal(Number(ident.port), configuredPort, `Expected port ${configuredPort}, connected to ${ident.port}`);
  assert.equal(ident.db, process.env.DB_NAME, `Expected DB ${process.env.DB_NAME}, connected to ${ident.db}`);
  if (process.argv.includes('--isolated')) {
    const [[server]] = await db.sequelize.query('SELECT @@datadir AS datadir');
    const expected = path.resolve(backendRoot, '..', '..', 'runtime', `mariadb_${configuredPort}`, 'data');
    assert.equal(path.resolve(server.datadir).toLowerCase(), expected.toLowerCase(), 'Unexpected MariaDB data directory');
  }
  console.log('BUYLINK_DB_IDENTITY_VERIFIED:', JSON.stringify(ident));

  const app = require(path.join(backendRoot, 'src', 'app'));
  const portArgIdx = process.argv.indexOf('--port');
  const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
  const port = Number.isInteger(cliPort) && cliPort > 0 ? cliPort : (Number(process.env.PORT) || 5000);
  const host = process.env.HOST && process.env.HOST.trim() ? process.env.HOST.trim() : undefined;

  const server = host ? app.listen(port, host, onListen) : app.listen(port, onListen);
  function onListen() {
    console.log(`BUYLINK_PORTABLE_BACKEND_LISTENING http://${host || '0.0.0.0'}:${port}`);
  }

  async function shutdown() {
    server.close(async () => {
      await db.sequelize.close();
      process.exit(0);
    });
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})().catch(async (err) => {
  console.error('FAILED_TO_START_BACKEND:', err.message || err);
  try { await db.sequelize.close(); } catch {}
  process.exit(1);
});
