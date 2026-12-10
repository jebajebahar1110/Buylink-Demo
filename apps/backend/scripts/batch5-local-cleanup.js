'use strict';
require('dotenv').config();
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const db=require('../models');
const ledgerPath=path.join(os.tmpdir(),'buylink-batch5-provision-ledger.json');
const ledger=JSON.parse(fs.readFileSync(ledgerPath,'utf8'));
const backup=JSON.parse(fs.readFileSync(ledger.backupPath,'utf8'));

async function main(){
  assert.equal(process.env.DB_HOST,'127.0.0.1');assert.equal(process.env.DB_PORT,'3307');assert.equal(process.env.DB_NAME,'buylink_db');assert.equal(process.env.DB_USER,'buylink_dev');
  const [rows]=await db.sequelize.query('SELECT DATABASE() db,@@port port,CURRENT_USER() account,VERSION() version');
  const identity=rows[0];console.log({host:'127.0.0.1',port:Number(identity.port),database:identity.db,account:identity.account,server:identity.version});
  assert.equal(identity.db,'buylink_db');assert.equal(Number(identity.port),3307);assert.match(identity.account,/^buylink_dev@/);assert.match(identity.version,/^11\.8\..*MariaDB/);
  const names=Object.keys(backup.tables);
  const created=ledger.created;
  const all=new Set(Object.keys(created));
  for(const table of names){
    if(table==='SequelizeMeta')continue;
    const [countRows]=await db.sequelize.query('SELECT COUNT(*) count FROM '+table);
    const expected=created[table]?.length||0;
    assert.equal(Number(countRows[0].count),expected,'Unexpected row count before cleanup: '+table);
    if(expected){
      const [idRows]=await db.sequelize.query('SELECT id FROM '+table);
      assert.deepEqual(idRows.map(row=>String(row.id)).sort(),created[table].slice().sort(),'Unexpected ID in '+table);
    }
  }
  const [edges]=await db.sequelize.query('SELECT TABLE_NAME child,REFERENCED_TABLE_NAME parent FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL');
  const parents=new Map([...all].map(table=>[table,new Set()]));
  for(const {child,parent} of edges) if(all.has(child)&&all.has(parent)&&child!==parent) parents.get(child).add(parent);
  const order=[];
  const remaining=new Set(all);
  while(remaining.size){
    const leaves=[...remaining].filter(table=>![...remaining].some(other=>other!==table&&parents.get(other).has(table)));
    assert.ok(leaves.length,'Dependency cycle in cleanup graph');
    for(const table of leaves){order.push(table);remaining.delete(table)}
  }
  const deleteOrder=order;
  const tx=await db.sequelize.transaction();
  try{
    for(const table of deleteOrder){
      const ids=created[table];assert.match(table,/^[a-z_]+$/);
      const marks=ids.map(()=>'?').join(',');
      await db.sequelize.query('DELETE FROM '+table+' WHERE id IN ('+marks+')',{replacements:ids,transaction:tx});
      const [remaining]=await db.sequelize.query('SELECT COUNT(*) count FROM '+table,{transaction:tx});
      assert.equal(Number(remaining[0].count),0,table);
    }
    await tx.commit();
  }catch(error){await tx.rollback();throw error}
  const norm=ddl=>ddl.replace(/ AUTO_INCREMENT=\d+/g,'');
  const [tableRows]=await db.sequelize.query('SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');
  assert.deepEqual(tableRows.map(row=>row.name).sort(),names.slice().sort());
  for(const table of names){
    const [countRows]=await db.sequelize.query('SELECT COUNT(*) count FROM '+table);
    assert.equal(Number(countRows[0].count),backup.tables[table].rows.length,table);
    const [ddlRows]=await db.sequelize.query('SHOW CREATE TABLE '+table);
    assert.equal(norm(ddlRows[0]['Create Table']),norm(backup.tables[table].ddl),table);
  }
  const [migrationRows]=await db.sequelize.query('SELECT name FROM SequelizeMeta');
  assert.deepEqual(migrationRows.map(row=>row.name).sort(),backup.tables.SequelizeMeta.rows.map(row=>row.name).sort());
  console.log({cleanup:'PASS',tables:names.length,applicationRows:0,migrations:migrationRows.length,deletedCounts:Object.fromEntries(Object.entries(created).map(([table,ids])=>[table,ids.length]))});
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>db.sequelize.close());

