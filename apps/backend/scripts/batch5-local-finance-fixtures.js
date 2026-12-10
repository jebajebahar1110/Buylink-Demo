'use strict';
require('dotenv').config();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const db = require('../models');

const ledgerPath = path.join(os.tmpdir(), 'buylink-batch5-provision-ledger.json');

async function main() {
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.equal(process.env.DB_PORT, '3307');
  assert.equal(process.env.DB_NAME, 'buylink_db');
  assert.equal(process.env.DB_USER, 'buylink_dev');
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
  const backup = JSON.parse(fs.readFileSync(ledger.backupPath, 'utf8'));
  const [identityRows] = await db.sequelize.query(
    'SELECT DATABASE() db, @@port port, CURRENT_USER() account, VERSION() version'
  );
  const identity = identityRows[0];
  assert.equal(identity.db, 'buylink_db');
  assert.equal(Number(identity.port), 3307);
  assert.match(identity.account, /^buylink_dev@/);
  assert.match(identity.version, /^11\.8\..*MariaDB/);

  for (const table of Object.keys(backup.tables)) {
    if (table === 'SequelizeMeta') continue;
    const [rows] = await db.sequelize.query(`SELECT COUNT(*) count FROM \`${table}\``);
    assert.equal(Number(rows[0].count), ledger.created[table]?.length || 0, table);
  }

  const actors = (label) => ({
    finance: ledger.accounts.find(a => a.role === 'FINANCE_OFFICER' && a.email.includes(`_${label}_`)),
    shop: ledger.accounts.find(a => a.role === 'SHOP_OWNER' && a.email.includes(`_${label}_`))
  });
  const a = actors('a');
  const b = actors('b');
  assert.ok(a.finance && a.shop && b.finance && b.shop);
  const date = new Date('2026-12-04T00:00:00.000Z');
  const createdRows = [];
  const tx = await db.sequelize.transaction();
  try {
    for (const values of [
      { shop_id: a.shop.shopId, transaction_number: 'BUYLINK_BATCH5_A_PENDING', payment_amount: '1234.50', payment_method: 'BANK_TRANSFER', payment_reference: 'B5-A-001', payment_date: date, verification_status: 'PENDING', recorded_by: a.finance.id, remarks: 'Synthetic Batch 5 verification fixture.', created_at: date, updated_at: date },
      { shop_id: a.shop.shopId, transaction_number: 'BUYLINK_BATCH5_A_VERIFIED', payment_amount: '775.25', payment_method: 'CASH', payment_reference: 'B5-A-002', payment_date: date, verification_status: 'VERIFIED', recorded_by: a.finance.id, verified_by: a.finance.id, verified_at: date, remarks: 'Synthetic Batch 5 verification fixture.', created_at: date, updated_at: date },
      { shop_id: b.shop.shopId, transaction_number: 'BUYLINK_BATCH5_B_PENDING', payment_amount: '999.99', payment_method: 'BANK_TRANSFER', payment_reference: 'B5-B-001', payment_date: date, verification_status: 'PENDING', recorded_by: b.finance.id, remarks: 'Synthetic Batch 5 verification fixture.', created_at: date, updated_at: date }
    ]) {
      const row = await db.ShopPaymentTransactions.create(values, { transaction: tx });
      createdRows.push(String(row.id));
    }
    (ledger.created.shop_payment_transactions ||= []).push(...createdRows);
    const tempPath = `${ledgerPath}.next`;
    fs.writeFileSync(tempPath, JSON.stringify(ledger, null, 2), { flag: 'wx' });
    try {
      await tx.commit();
      fs.renameSync(tempPath, ledgerPath);
    } catch (error) {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      throw error;
    }
  } catch (error) {
    if (!tx.finished) await tx.rollback();
    throw error;
  }
  console.log({ fixture: 'PASS', table: 'shop_payment_transactions', count: createdRows.length, ids: createdRows });
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.sequelize.close());
