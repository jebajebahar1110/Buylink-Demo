'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..', 'apps', 'backend');
const envFile = path.join(backendRoot, '.env');
const externalBackup = process.argv.includes('--external-backup');
const useEnvFile = process.argv.includes('--use-env-file');
if (fs.existsSync(envFile) && (useEnvFile || !process.env.DB_PASSWORD)) {
  require(path.join(backendRoot, 'node_modules', 'dotenv')).config({ path: envFile, override: useEnvFile });
}

const { Sequelize } = require(path.join(backendRoot, 'node_modules', 'sequelize'));

(async () => {
  const port = Number(process.env.DB_PORT || 55108);
  const dbName = process.env.DB_NAME || 'buylink_dev_test';
  if (process.env.BUYLINK_EXPECTED_DB_PORT) assert.equal(port, Number(process.env.BUYLINK_EXPECTED_DB_PORT), 'Configured DB port differs from expected port');
  assert.equal(dbName, 'buylink_dev_test', 'Unexpected database name');
  assert.equal(process.env.DB_HOST || '127.0.0.1', '127.0.0.1', 'Unexpected database host');
  const seq = new Sequelize(dbName, process.env.DB_USER || 'buylink_demo_app', process.env.DB_PASSWORD || '', {
    host: process.env.DB_HOST || '127.0.0.1',
    port,
    dialect: 'mariadb',
    logging: false,
  });

  await seq.authenticate();
  const [[ident]] = await seq.query('SELECT @@port AS port, DATABASE() AS db, VERSION() AS version, @@datadir AS datadir');
  assert.equal(Number(ident.port), port);
  assert.equal(ident.db, dbName);
  const expectedDir = path.resolve(__dirname, '..', 'runtime', `mariadb_${port}`, 'data');
  assert.equal(path.resolve(ident.datadir).toLowerCase(), expectedDir.toLowerCase(), 'Unexpected database data directory');

  const [tables] = await seq.query(
    'SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = :db ORDER BY TABLE_NAME',
    { replacements: { db: dbName } }
  );
  if (externalBackup) assert.ok(tables.length >= 104, `Expected at least 104 tables, found ${tables.length}`);
  else assert.equal(tables.length, 104, `Expected 104 tables, found ${tables.length}`);

  let totalRows = 0;
  for (const t of tables) {
    const [[r]] = await seq.query(`SELECT COUNT(*) AS cnt FROM \`${t.TABLE_NAME}\``);
    totalRows += Number(r.cnt);
  }
  assert.ok(totalRows >= 1727, `Expected >= 1727 rows, found ${totalRows}`);

  const [[mig]] = await seq.query('SELECT COUNT(*) AS cnt FROM sequelizemeta');
  if (externalBackup) assert.ok(Number(mig.cnt) >= 18, `Expected at least 18 SequelizeMeta rows, found ${mig.cnt}`);
  else assert.equal(Number(mig.cnt), 18, `Expected 18 SequelizeMeta rows, found ${mig.cnt}`);

  const [cycle63] = await seq.query("SELECT id, cycle_code, status FROM purchasing_cycles WHERE id = 63");
  assert.equal(cycle63.length, 1, 'Missing Cycle #63');
  const [po35] = await seq.query("SELECT id, po_number, status FROM purchase_orders WHERE id = 35");
  assert.equal(po35.length, 1, 'Missing PO #35');
  const [inv19] = await seq.query("SELECT id, invoice_number, invoice_status FROM supplier_invoices WHERE id = 19");
  assert.equal(inv19.length, 1, 'Missing Supplier Invoice #19');
  const [pay13] = await seq.query("SELECT id, payment_number, payment_status FROM supplier_payment_transactions WHERE id = 13");
  assert.equal(pay13.length, 1, 'Missing Supplier Payment #13');
  const [rec35] = await seq.query("SELECT id, receipt_number, receipt_status FROM shop_receipts WHERE id = 35");
  assert.equal(rec35.length, 1, 'Missing Shop Receipt #35');
  const [[usersCnt]] = await seq.query('SELECT COUNT(*) AS cnt FROM users');
  assert.ok(Number(usersCnt.cnt) >= 21, 'Expected >= 21 users');

  console.log(JSON.stringify({
    verified: true,
    port: Number(ident.port),
    database: ident.db,
    version: ident.version,
    tables: tables.length,
    migrations: Number(mig.cnt),
    totalRows,
    users: Number(usersCnt.cnt),
    cycle63: cycle63[0].cycle_code,
    po35: po35[0].po_number,
    invoice19: inv19[0].invoice_number,
    payment13: pay13[0].payment_number,
    receipt35: rec35[0].receipt_number,
  }));

  await seq.close();
})().catch((err) => {
  console.error('RESTORE_VERIFY_FAILED:', err.message || err);
  process.exit(1);
});
