'use strict';

const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');

const DEFAULT_RECEIPT_PATH = path.join(__dirname, 'finance-rbac-e2e-receipt.json');

function parseArgs(argv) {
  const execute = argv.includes('--execute');
  const dryRun = !execute;
  const receiptIdx = argv.indexOf('--receipt');
  const receiptPath = receiptIdx !== -1 && argv[receiptIdx + 1]
    ? path.resolve(argv[receiptIdx + 1])
    : DEFAULT_RECEIPT_PATH;
  return { execute, dryRun, receiptPath };
}

function assertStrictTargetEnv() {
  const host = process.env.DB_HOST;
  const port = Number(process.env.DB_PORT);
  const database = process.env.DB_NAME;
  const username = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;

  if (host !== '127.0.0.1' || port !== 3308 || database !== 'buylink_dev' || !username || !password) {
    throw new Error(
      'ABORT: Explicit runtime DB_HOST=127.0.0.1, DB_PORT=3308, DB_NAME=buylink_dev, DB_USER, and DB_PASSWORD are required.'
    );
  }

  return { host, port, database, username, password };
}

async function main() {
  const { dryRun, receiptPath } = parseArgs(process.argv.slice(2));
  const cfg = assertStrictTargetEnv();

  if (!fs.existsSync(receiptPath)) {
    throw new Error(`ABORT: Receipt file not found: ${receiptPath}`);
  }
  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  if (receipt.status !== 'COMMITTED') {
    throw new Error(`ABORT: Receipt status must be COMMITTED, got: ${receipt.status}`);
  }
  if (
    receipt.target?.host !== '127.0.0.1' ||
    Number(receipt.target?.port) !== 3308 ||
    receipt.target?.database !== 'buylink_dev'
  ) {
    throw new Error('ABORT: Receipt target mismatch.');
  }

  const sequelize = new Sequelize(cfg.database, cfg.username, cfg.password, {
    host: cfg.host,
    port: cfg.port,
    dialect: 'mariadb',
    logging: false
  });

  try {
    await sequelize.authenticate();
    const [[dbIdentity]] = await sequelize.query('SELECT DATABASE() AS db, @@port AS port');
    if (dbIdentity.db !== 'buylink_dev' || Number(dbIdentity.port) !== 3308) {
      throw new Error(`ABORT: Live DB identity mismatch: ${JSON.stringify(dbIdentity)}`);
    }

    const { created } = receipt;

    if (dryRun) {
      console.log('=== DRY-RUN: rollback-finance-rbac-e2e.js ===');
      console.log('Target DB Verified:', `${cfg.host}:${cfg.port}/${cfg.database}`);
      console.log('Receipt:', receiptPath);
      console.log('Would delete user_roles IDs:', created.userRoleIds);
      console.log('Would delete users IDs:', created.userIds);
      console.log('Would delete role_permissions IDs:', created.rolePermissionIds.length);
      console.log('Would delete unreferenced permissions IDs:', created.permissionIds.length);
      console.log('Would delete unreferenced roles IDs:', created.roleIds);
      console.log('DRY-RUN COMPLETE: Zero database writes executed.');
      return;
    }

    await sequelize.transaction(async transaction => {
      if (created.userIds?.length) {
        const depTables = [
          ['audit_logs', 'user_id'],
          ['supplier_invoices', 'verified_by'],
          ['supplier_payment_transactions', 'recorded_by'],
          ['shop_payment_transactions', 'verified_by']
        ];
        for (const [table, col] of depTables) {
          const [[row]] = await sequelize.query(
            `SELECT COUNT(*) AS cnt FROM \`${table}\` WHERE \`${col}\` IN (:ids)`,
            { replacements: { ids: created.userIds }, transaction }
          );
          if (Number(row.cnt) > 0) {
            throw new Error(`ABORT: Transactional dependency exists in ${table}.${col} for created user.`);
          }
        }
      }

      if (created.userRoleIds?.length) {
        await sequelize.query('DELETE FROM user_roles WHERE id IN (:ids)', {
          replacements: { ids: created.userRoleIds },
          transaction
        });
      }
      if (created.userIds?.length) {
        await sequelize.query('DELETE FROM users WHERE id IN (:ids)', {
          replacements: { ids: created.userIds },
          transaction
        });
      }
      if (created.rolePermissionIds?.length) {
        await sequelize.query('DELETE FROM role_permissions WHERE id IN (:ids)', {
          replacements: { ids: created.rolePermissionIds },
          transaction
        });
      }
      if (created.permissionIds?.length) {
        await sequelize.query(
          'DELETE p FROM permissions p LEFT JOIN role_permissions rp ON rp.permission_id = p.id WHERE p.id IN (:ids) AND rp.id IS NULL',
          { replacements: { ids: created.permissionIds }, transaction }
        );
      }
      if (created.roleIds?.length) {
        await sequelize.query(
          'DELETE r FROM roles r LEFT JOIN user_roles ur ON ur.role_id = r.id LEFT JOIN role_permissions rp ON rp.role_id = r.id WHERE r.id IN (:ids) AND ur.id IS NULL AND rp.id IS NULL',
          { replacements: { ids: created.roleIds }, transaction }
        );
      }
    });

    console.log('ROLLBACK COMMITTED: Receipt-owned Finance/RBAC records removed.');
  } finally {
    await sequelize.close();
  }
}

main().catch(err => {
  console.error('ROLLBACK ERROR:', err.message);
  process.exit(1);
});
