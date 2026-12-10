'use strict';

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Sequelize, DataTypes } = require('sequelize');

const SCRIPT_VERSION = '1.0.0';
const DEFAULT_RECEIPT_PATH = path.join(__dirname, 'finance-rbac-e2e-receipt.json');

const FINANCE_USER_EMAIL = 'finance.e2e@buylink.test';
const FINANCE_USER_FULL_NAME = 'BuyLink E2E Finance Officer';
const TARGET_ASSOCIATION_ID = 2;

const PERMISSION_META = {
  // Association Admin (15 missing; 3 product_proposals.* already exist)
  'association.view': ['View Association', 'Association'],
  'association.update': ['Update Association', 'Association'],
  'areas.view': ['View Areas', 'Organization'],
  'areas.manage': ['Manage Areas', 'Organization'],
  'shops.view': ['View Shops', 'Organization'],
  'shops.manage': ['Manage Shops', 'Organization'],
  'users.view': ['View Users', 'Identity'],
  'users.manage': ['Manage Users', 'Identity'],
  'roles.view': ['View Roles', 'Identity'],
  'roles.assign': ['Assign User Roles', 'Identity'],
  'settings.view': ['View Association Settings', 'Settings'],
  'settings.manage': ['Manage Association Settings', 'Settings'],
  'shop_closure.view': ['View Shop Closure Requests', 'Shop Closure'],
  'shop_closure.final_approve': ['Give Final Shop Closure Approval', 'Shop Closure'],
  'association.dashboard.read': ['View Association Dashboard', 'Reports'],

  // Purchasing Officer (18 from seed + 1 route-verified delivery proof permission)
  'purchase_requests.view': ['View Purchase Requests', 'Purchasing'],
  'purchase_requests.review': ['Review Purchase Requests', 'Purchasing'],
  'purchase_requests.decide': ['Decide Purchase Request Changes', 'Purchasing'],
  'consolidation.view': ['View Consolidation', 'Purchasing'],
  'consolidation.manage': ['Manage Consolidation', 'Purchasing'],
  'moq.evaluate': ['Evaluate Supplier MOQ', 'Purchasing'],
  'purchase_orders.revise': ['Revise Purchase Orders', 'Purchase Orders'],
  'delivery.view': ['View Delivery Schedules and Batches', 'Delivery'],
  'delivery.schedule_decide': ['Approve or Reject Delivery Schedules', 'Delivery'],
  'discrepancies.view': ['View Delivery Discrepancies', 'Delivery'],
  'discrepancies.review': ['Review and Resolve Operational Discrepancies', 'Delivery'],
  'delivery_exceptions.review': ['Review Delivery Exceptions', 'Delivery'],
  'supplier_invoice_eligibility.approve': ['Approve Supplier Invoice Eligibility', 'Delivery'],
  'supplier_delivery_proof.read': ['Download Supplier Delivery Proof', 'Delivery'],
  'purchasing.summary.read': ['View Purchasing Summaries', 'Reports'],

  // Finance Officer (20 from seed)
  'shop_advances.view': ['View Shop Advances', 'Finance'],
  'shop_payments.view': ['View Shop Payments', 'Finance'],
  'shop_payments.verify': ['Verify Shop Payments', 'Finance'],
  'shop_payments.allocate': ['Allocate Verified Shop Payments', 'Finance'],
  'shop_credits.view': ['View Shop Credits', 'Finance'],
  'shop_credits.settle': ['Settle or Transfer Shop Credits', 'Finance'],
  'supplier_invoices.view': ['View Supplier Invoices', 'Finance'],
  'supplier_invoices.verify': ['Verify Supplier Invoices', 'Finance'],
  'supplier_invoices.correct': ['Authorize Invoice Corrections', 'Finance'],
  'supplier_payments.view': ['View Supplier Payments', 'Finance'],
  'supplier_payments.manage': ['Manage Supplier Payments', 'Finance'],
  'reconciliation.view': ['View Financial Reconciliation', 'Finance'],
  'reconciliation.manage': ['Manage Financial Reconciliation', 'Finance'],
  'transport_charges.view': ['View Transport Charges', 'Finance'],
  'transport_charges.allocate': ['Allocate and Adjust Transport Charges', 'Finance'],
  'finance.summary.read': ['View Financial Summaries', 'Reports']
};

const ROLE_PERMISSION_TARGETS = {
  FINANCE_OFFICER: [
    'association.view', 'areas.view', 'shops.view',
    'shop_advances.view', 'shop_payments.view', 'shop_payments.verify', 'shop_payments.allocate',
    'shop_credits.view', 'shop_credits.settle',
    'supplier_invoices.view', 'supplier_invoices.verify', 'supplier_invoices.correct',
    'supplier_payments.view', 'supplier_payments.manage',
    'reconciliation.view', 'reconciliation.manage',
    'transport_charges.view', 'transport_charges.allocate',
    'shop_closure.view', 'finance.summary.read'
  ],
  PURCHASING_OFFICER: [
    'association.view', 'areas.view', 'shops.view',
    'purchase_requests.view', 'purchase_requests.review', 'purchase_requests.decide',
    'consolidation.view', 'consolidation.manage', 'moq.evaluate',
    'rfq.view', 'rfq.manage', 'quotations.view', 'quotations.select_supplier',
    'purchase_orders.view', 'purchase_orders.issue', 'purchase_orders.revise',
    'delivery.view', 'delivery.schedule_decide',
    'discrepancies.view', 'discrepancies.review', 'delivery_exceptions.review',
    'supplier_invoice_eligibility.approve', 'supplier_delivery_proof.read',
    'shop_closure.view', 'purchasing.summary.read'
  ],
  ASSOCIATION_ADMIN: [
    'product_proposals.review', 'product_proposals.approve', 'product_proposals.reject',
    'association.view', 'association.update', 'areas.view', 'areas.manage',
    'shops.view', 'shops.manage', 'users.view', 'users.manage',
    'roles.view', 'roles.assign', 'settings.view', 'settings.manage',
    'shop_closure.view', 'shop_closure.final_approve', 'association.dashboard.read'
  ]
};

const FORBIDDEN_FOR_ADMIN = new Set([
  'purchase_requests.review', 'quotations.select_supplier', 'purchase_orders.issue',
  'shop_payments.verify', 'supplier_invoices.verify', 'supplier_payments.manage', 'reconciliation.manage'
]);

const FORBIDDEN_FOR_FINANCE = new Set([
  'purchase_requests.review', 'consolidation.manage', 'quotations.select_supplier',
  'purchase_orders.issue', 'users.manage', 'roles.assign'
]);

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

function writeReceiptAtomic(filePath, payload) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  const fd = fs.openSync(tmpPath, 'w', 0o600);
  try {
    fs.writeSync(fd, JSON.stringify(payload, null, 2), 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

async function getCounts(sequelize, transaction) {
  const tables = ['roles', 'permissions', 'role_permissions', 'users', 'user_roles'];
  const counts = {};
  for (const t of tables) {
    const [[row]] = await sequelize.query(`SELECT COUNT(*) AS cnt FROM \`${t}\``, { transaction });
    counts[t] = Number(row.cnt);
  }
  return counts;
}

async function main() {
  const { execute, dryRun, receiptPath } = parseArgs(process.argv.slice(2));
  const cfg = assertStrictTargetEnv();

  let financePassword = null;
  if (execute) {
    financePassword = process.env.FINANCE_E2E_PASSWORD || '';
    if (financePassword.length < 12 || !/[A-Za-z]/.test(financePassword) || !/[0-9]/.test(financePassword)) {
      throw new Error(
        'ABORT: --execute requires FINANCE_E2E_PASSWORD (>= 12 chars, letters + digits) in process env.'
      );
    }
  }

  for (const code of ROLE_PERMISSION_TARGETS.ASSOCIATION_ADMIN) {
    if (FORBIDDEN_FOR_ADMIN.has(code)) throw new Error(`SoD violation: ASSOCIATION_ADMIN cannot have ${code}`);
  }
  for (const code of ROLE_PERMISSION_TARGETS.FINANCE_OFFICER) {
    if (FORBIDDEN_FOR_FINANCE.has(code)) throw new Error(`SoD violation: FINANCE_OFFICER cannot have ${code}`);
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

    // Verify preserved baseline entities
    const [[assoc]] = await sequelize.query('SELECT id, status FROM associations WHERE id = 2');
    const [[area]] = await sequelize.query('SELECT id, status FROM areas WHERE id = 5');
    const [[shop]] = await sequelize.query('SELECT id, status FROM shops WHERE id = 7');
    const [[shopOwner]] = await sequelize.query('SELECT id, status FROM users WHERE id = 14');
    const [[supOrg]] = await sequelize.query('SELECT id, status FROM supplier_organizations WHERE id = 1');
    const [[supUser]] = await sequelize.query('SELECT id, status FROM supplier_users WHERE id = 1');

    if (!assoc || !area || !shop || !shopOwner || !supOrg || !supUser) {
      throw new Error('ABORT: Required baseline Shop Owner / Supplier / Org records missing.');
    }

    const baselineCounts = await getCounts(sequelize);

    const Roles = sequelize.define('roles', {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      role_code: DataTypes.STRING(50),
      role_name: DataTypes.STRING(100),
      description: DataTypes.TEXT,
      is_system_role: DataTypes.BOOLEAN,
      status: DataTypes.STRING(20)
    }, { tableName: 'roles', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });

    const Permissions = sequelize.define('permissions', {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      permission_code: DataTypes.STRING(100),
      permission_name: DataTypes.STRING(150),
      module_name: DataTypes.STRING(80),
      description: DataTypes.TEXT
    }, { tableName: 'permissions', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });

    const RolePermissions = sequelize.define('role_permissions', {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      role_id: DataTypes.BIGINT.UNSIGNED,
      permission_id: DataTypes.BIGINT.UNSIGNED
    }, { tableName: 'role_permissions', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });

    const Users = sequelize.define('users', {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      association_id: DataTypes.BIGINT.UNSIGNED,
      full_name: DataTypes.STRING(150),
      email: DataTypes.STRING(150),
      password_hash: DataTypes.STRING(255),
      status: DataTypes.STRING(20)
    }, { tableName: 'users', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });

    const UserRoles = sequelize.define('user_roles', {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: DataTypes.BIGINT.UNSIGNED,
      role_id: DataTypes.BIGINT.UNSIGNED,
      assigned_by: DataTypes.BIGINT.UNSIGNED,
      assigned_at: DataTypes.DATE
    }, { tableName: 'user_roles', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });

    if (dryRun) {
      const existingRoles = await Roles.findAll({ raw: true });
      const existingPerms = await Permissions.findAll({ raw: true });
      const existingLinks = await RolePermissions.findAll({ raw: true });
      const existingFinanceUser = await Users.findOne({ where: { email: FINANCE_USER_EMAIL }, raw: true });

      const roleByCode = new Map(existingRoles.map(r => [r.role_code, r]));
      const permByCode = new Map(existingPerms.map(p => [p.permission_code, p]));
      const linkSet = new Set(existingLinks.map(l => `${l.role_id}:${l.permission_id}`));

      const allTargetPermCodes = [...new Set(Object.values(ROLE_PERMISSION_TARGETS).flat())];
      const missingPerms = allTargetPermCodes.filter(c => !permByCode.has(c));

      const roleAdditions = {};
      for (const [roleCode, codes] of Object.entries(ROLE_PERMISSION_TARGETS)) {
        const r = roleByCode.get(roleCode);
        roleAdditions[roleCode] = codes.filter(c => {
          const p = permByCode.get(c);
          return !r || !p || !linkSet.has(`${r.id}:${p.id}`);
        });
      }

      console.log('=== DRY-RUN: setup-finance-rbac-e2e.js ===');
      console.log('Target DB Verified:', `${cfg.host}:${cfg.port}/${cfg.database}`);
      console.log('Baseline Counts:', JSON.stringify(baselineCounts));
      console.log('Preserved Baseline IDs: assoc=2, area=5, shop=7, shopOwner=14, supOrg=1, supUser=1');
      console.log('Role FINANCE_OFFICER:', roleByCode.has('FINANCE_OFFICER') ? `REUSE id=${roleByCode.get('FINANCE_OFFICER').id}` : 'CREATE');
      console.log('New Permissions to Create:', missingPerms.length, missingPerms);
      for (const [roleCode, adds] of Object.entries(roleAdditions)) {
        console.log(`Role-Permission Additions [${roleCode}]:`, adds.length, adds);
      }
      console.log('Finance Officer Test User:', existingFinanceUser ? `REUSE id=${existingFinanceUser.id}` : `CREATE (${FINANCE_USER_EMAIL}, association_id=${TARGET_ASSOCIATION_ID})`);
      console.log('DRY-RUN COMPLETE: Zero database writes executed.');
      return;
    }

    // --execute mode
    const created = { roleIds: [], permissionIds: [], rolePermissionIds: [], userIds: [], userRoleIds: [] };
    const reused = { roleIds: [], permissionIds: [], rolePermissionIds: [], userIds: [], userRoleIds: [] };

    const passwordHash = await bcrypt.hash(financePassword, 12);

    const finalCounts = await sequelize.transaction(async transaction => {
      // 1. FINANCE_OFFICER role
      let financeRole = await Roles.findOne({
        where: { role_code: 'FINANCE_OFFICER' },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!financeRole) {
        financeRole = await Roles.create({
          role_code: 'FINANCE_OFFICER',
          role_name: 'Finance Officer',
          description: 'Verifies invoices, shop payments, and manages supplier payments and reconciliations',
          is_system_role: true,
          status: 'ACTIVE'
        }, { transaction });
        created.roleIds.push(Number(financeRole.id));
      } else {
        reused.roleIds.push(Number(financeRole.id));
      }

      const purchasingRole = await Roles.findOne({
        where: { role_code: 'PURCHASING_OFFICER', status: 'ACTIVE' },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const adminRole = await Roles.findOne({
        where: { role_code: 'ASSOCIATION_ADMIN', status: 'ACTIVE' },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!purchasingRole || !adminRole) {
        throw new Error('Required active PURCHASING_OFFICER or ASSOCIATION_ADMIN role missing.');
      }
      reused.roleIds.push(Number(purchasingRole.id), Number(adminRole.id));

      const roleMap = {
        FINANCE_OFFICER: financeRole,
        PURCHASING_OFFICER: purchasingRole,
        ASSOCIATION_ADMIN: adminRole
      };

      // 2. Permissions
      const permMap = new Map();
      const allTargetCodes = [...new Set(Object.values(ROLE_PERMISSION_TARGETS).flat())];
      for (const code of allTargetCodes) {
        let perm = await Permissions.findOne({ where: { permission_code: code }, transaction });
        if (!perm) {
          const meta = PERMISSION_META[code];
          if (!meta) throw new Error(`Missing metadata for permission ${code}`);
          perm = await Permissions.create({
            permission_code: code,
            permission_name: meta[0],
            module_name: meta[1],
            description: meta[0]
          }, { transaction });
          created.permissionIds.push(Number(perm.id));
        } else {
          reused.permissionIds.push(Number(perm.id));
        }
        permMap.set(code, perm);
      }

      // 3. Role-Permission Links
      for (const [roleCode, codes] of Object.entries(ROLE_PERMISSION_TARGETS)) {
        const roleId = roleMap[roleCode].id;
        for (const code of codes) {
          const permId = permMap.get(code).id;
          let link = await RolePermissions.findOne({
            where: { role_id: roleId, permission_id: permId },
            transaction
          });
          if (!link) {
            link = await RolePermissions.create({ role_id: roleId, permission_id: permId }, { transaction });
            created.rolePermissionIds.push(Number(link.id));
          } else {
            reused.rolePermissionIds.push(Number(link.id));
          }
        }
      }

      // 4. Finance Officer Test User
      let financeUser = await Users.findOne({
        where: { email: FINANCE_USER_EMAIL },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!financeUser) {
        financeUser = await Users.create({
          association_id: TARGET_ASSOCIATION_ID,
          full_name: FINANCE_USER_FULL_NAME,
          email: FINANCE_USER_EMAIL,
          password_hash: passwordHash,
          status: 'ACTIVE'
        }, { transaction });
        created.userIds.push(Number(financeUser.id));
      } else {
        reused.userIds.push(Number(financeUser.id));
      }

      let userRole = await UserRoles.findOne({
        where: { user_id: financeUser.id, role_id: financeRole.id },
        transaction
      });
      if (!userRole) {
        userRole = await UserRoles.create({
          user_id: financeUser.id,
          role_id: financeRole.id,
          assigned_by: null,
          assigned_at: new Date()
        }, { transaction });
        created.userRoleIds.push(Number(userRole.id));
      } else {
        reused.userRoleIds.push(Number(userRole.id));
      }

      return getCounts(sequelize, transaction);
    });

    const receipt = {
      status: 'COMMITTED',
      scriptVersion: SCRIPT_VERSION,
      executedAt: new Date().toISOString(),
      target: { host: cfg.host, port: cfg.port, database: cfg.database },
      financeUserEmail: FINANCE_USER_EMAIL,
      associationId: TARGET_ASSOCIATION_ID,
      created,
      reused,
      baselineCounts,
      finalCounts
    };

    writeReceiptAtomic(receiptPath, receipt);
    console.log('COMMITTED: Finance Officer & RBAC setup completed.');
    console.log('Receipt written to:', receiptPath);
  } finally {
    await sequelize.close();
  }
}

main().catch(err => {
  console.error('SETUP ERROR:', err.message);
  process.exit(1);
});
