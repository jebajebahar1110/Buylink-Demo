'use strict';
require('dotenv').config();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const db = require('../models');

const backupPath = 'C:/Users/USER/AppData/Local/Temp/buylink-batch4-pre-provision-1796324257810.json';
const ledgerPath = path.join(os.tmpdir(), 'buylink-batch5-provision-ledger.json');
const credentialsPath = path.join(os.tmpdir(), 'buylink-batch5-local-credentials.json');
const prefix = 'BUYLINK_BATCH5_TEST';

function approvedMappings() {
  const source = fs.readFileSync(path.join(__dirname, 'seed-rbac-permissions.js'), 'utf8');
  const start = source.indexOf('const permissionDefinitions = ');
  const end = source.indexOf('\nasync function seed()', start);
  assert.ok(start >= 0 && end > start);
  return Function(source.slice(start, end) + '\nreturn {permissionDefinitions, rolePermissionMap};')();
}

async function main() {
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.equal(process.env.DB_PORT, '3307');
  assert.equal(process.env.DB_NAME, 'buylink_db');
  assert.equal(process.env.DB_USER, 'buylink_dev');
  assert.ok(!fs.existsSync(ledgerPath));
  assert.ok(!fs.existsSync(credentialsPath));
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  assert.equal(Object.keys(backup.tables).length, 104);
  assert.equal(backup.tables.SequelizeMeta.rows.length, 18);
  const [identity] = await db.sequelize.query('SELECT DATABASE() db, @@port port, CURRENT_USER() account, VERSION() version');
  const server = identity[0];
  console.log({host: process.env.DB_HOST, port: Number(server.port), database: server.db, account: server.account, server: server.version});
  assert.equal(server.db, 'buylink_db');
  assert.equal(Number(server.port), 3307);
  assert.match(server.account, /^buylink_dev@/);
  assert.match(server.version, /^11\.8\..*MariaDB/);
  const [tables] = await db.sequelize.query('SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  assert.equal(tables.length, 104);
  for (const {name} of tables) {
    assert.match(name, /^[a-zA-Z_]+$/);
    const [rows] = await db.sequelize.query('SELECT COUNT(*) count FROM '+name);
    assert.equal(Number(rows[0].count), backup.tables[name].rows.length, name);
  }
  const [migrationRows] = await db.sequelize.query('SELECT name FROM SequelizeMeta');
  assert.deepEqual(migrationRows.map(row => row.name).sort(), backup.tables.SequelizeMeta.rows.map(row => row.name).sort());
  const {permissionDefinitions, rolePermissionMap} = approvedMappings();
  const definitions = new Map(permissionDefinitions.map(([code,name,module]) => [code,{name,module}]));
  const roles = ['ASSOCIATION_ADMIN','PURCHASING_OFFICER','FINANCE_OFFICER','SHOP_OWNER'];
  for (const role of roles) for (const code of rolePermissionMap[role]) assert.ok(definitions.has(code), code);
  const ledger = {prefix, backupPath, created:{}, accounts:[]};
  const transaction = await db.sequelize.transaction();
  async function create(model, table, values) {
    const row = await model.create(values,{transaction});
    (ledger.created[table] ||= []).push(String(row.id));
    return row.id;
  }
  try {
    const password = crypto.randomBytes(24).toString('base64url');
    const hash = await bcrypt.hash(password,10);
    const roleIds = {};
    for (const role of roles) roleIds[role] = await create(db.Roles,'roles',{role_code:role,role_name:role.replaceAll('_',' '),status:'ACTIVE'});
    const permissionIds = {};
    for (const code of new Set(roles.flatMap(role => rolePermissionMap[role]))) {
      const def=definitions.get(code);
      permissionIds[code]=await create(db.Permissions,'permissions',{permission_code:code,permission_name:def.name,module_name:def.module,description:def.name});
    }
    for (const role of roles) for (const code of rolePermissionMap[role]) {
      await create(db.RolePermissions,'role_permissions',{role_id:roleIds[role],permission_id:permissionIds[code]});
    }
    for (const label of ['A','B']) {
      const associationId=await create(db.Associations,'associations',{association_code:prefix+'_'+label,association_name:prefix+' Association '+label});
      const areaId=await create(db.Areas,'areas',{association_id:associationId,area_code:prefix+'_'+label,area_name:prefix+' Area '+label});
      const shopId=await create(db.Shops,'shops',{area_id:areaId,shop_code:prefix+'_'+label,shop_name:prefix+' Shop '+label});
      for (const role of roles) {
        const email=(prefix+'_'+label+'_'+role+'@example.invalid').toLowerCase();
        const userId=await create(db.Users,'users',{association_id:associationId,full_name:prefix+' '+label+' '+role,email,password_hash:hash});
        await create(db.UserRoles,'user_roles',{user_id:userId,role_id:roleIds[role]});
        if(role==='SHOP_OWNER') await create(db.ShopUserAssignments,'shop_user_assignments',{shop_id:shopId,user_id:userId,assignment_type:'SHOP_OWNER',is_primary:true,status:'ACTIVE'});
        ledger.accounts.push({id:String(userId),email,role,associationId:String(associationId),shopId:role==='SHOP_OWNER'?String(shopId):null});
      }
      const supplierId=await create(db.SupplierOrganizations,'supplier_organizations',{supplier_code:prefix+'_'+label,organization_name:prefix+' Supplier '+label,email:(prefix+'_'+label+'_supplier_org@example.invalid').toLowerCase(),phone:'0000000000',status:'ACTIVE'});
      const email=(prefix+'_'+label+'_supplier@example.invalid').toLowerCase();
      const userId=await create(db.SupplierUsers,'supplier_users',{supplier_organization_id:supplierId,full_name:prefix+' Supplier '+label,email,password_hash:hash,status:'ACTIVE'});
      ledger.accounts.push({id:String(userId),email,role:'SUPPLIER',supplierId:String(supplierId)});
    }
    fs.writeFileSync(credentialsPath,JSON.stringify({password,emails:ledger.accounts.map(a=>a.email)}),{flag:'wx',mode:0o600});
    ledger.credentialsPath=credentialsPath;
    fs.writeFileSync(ledgerPath,JSON.stringify(ledger,null,2),{flag:'wx'});
    await transaction.commit();
    console.log({ledgerPath,accounts:ledger.accounts,createdCounts:Object.fromEntries(Object.entries(ledger.created).map(([table,ids])=>[table,ids.length]))});
  } catch(error) {
    await transaction.rollback();
    throw error;
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>db.sequelize.close());

