'use strict';
require('dotenv').config();
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const db=require('../models');
const app=require('../src/app');
const ledgerPath=path.join(os.tmpdir(),'buylink-batch4-provision-ledger.json');
const ledger=JSON.parse(fs.readFileSync(ledgerPath,'utf8'));
const {password}=JSON.parse(fs.readFileSync(ledger.credentialsPath,'utf8'));
async function main(){
  assert.equal(process.env.DB_HOST,'127.0.0.1');assert.equal(process.env.DB_PORT,'3307');assert.equal(process.env.DB_NAME,'buylink_db');
  const [rows]=await db.sequelize.query('SELECT DATABASE() db,@@port port,CURRENT_USER() account,VERSION() version');
  assert.equal(rows[0].db,'buylink_db');assert.equal(Number(rows[0].port),3307);assert.match(rows[0].account,/^buylink_dev@/);
  const tx=await db.sequelize.transaction();
  try{
    for(const label of ['A','B']){
      const finance=ledger.accounts.find(a=>a.role==='FINANCE_OFFICER'&&a.email.includes('_'+label.toLowerCase()+'_'));
      const note=await db.Notifications.create({notification_type:'TEST',title:'Batch 4 '+label,message:'Synthetic notification '+label,created_by:finance.id},{transaction:tx});
      (ledger.created.notifications ||= []).push(String(note.id));
      const recipient=await db.NotificationRecipients.create({notification_id:note.id,user_id:finance.id,delivery_status:'DELIVERED'},{transaction:tx});
      (ledger.created.notification_recipients ||= []).push(String(recipient.id));
    }
    fs.writeFileSync(ledgerPath,JSON.stringify(ledger,null,2));
    await tx.commit();
  }catch(error){await tx.rollback();throw error}
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/api/v1';
  async function call(method,url,token,body){const response=await fetch(base+url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,body:await response.json()}}
  const evidence=[];
  try{
    const tokens={};for(const label of ['A','B']){
      const a=ledger.accounts.find(x=>x.role==='FINANCE_OFFICER'&&x.email.includes('_'+label.toLowerCase()+'_'));
      const login=await call('POST','/auth/login',null,{email:a.email,password});assert.equal(login.status,200);tokens[label]=login.body.data.token;
    }
    for(const label of ['A','B']){
      const other=label==='A'?'B':'A';const id=ledger.created.notification_recipients[label==='A'?0:1];
      const before=await call('GET','/notifications',tokens[label]);assert.equal(before.status,200);
      const foreign=await call('PATCH','/notifications/'+ledger.created.notification_recipients[other==='A'?0:1]+'/read',tokens[label],{});
      assert.ok([403,404].includes(foreign.status));
      const mark=await call('PATCH','/notifications/'+id+'/read',tokens[label],{});assert.equal(mark.status,200);
      const after=await call('GET','/notifications',tokens[label]);assert.equal(after.status,200);
      const [stored]=await db.sequelize.query('SELECT read_at FROM notification_recipients WHERE id=?',{replacements:[id]});assert.ok(stored[0].read_at);
      evidence.push({association:label,before:before.status,foreign:foreign.status,mark:mark.status,after:after.status,recipientId:id,readPersisted:true});
    }
    fs.writeFileSync(path.join(os.tmpdir(),'buylink-batch4-notification-evidence.json'),JSON.stringify(evidence,null,2));console.log(evidence);
  }finally{await new Promise(resolve=>server.close(resolve))}
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>db.sequelize.close());
