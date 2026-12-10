'use strict';
require('dotenv').config();
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const app=require('../src/app');
const db=require('../models');
const ledger=JSON.parse(fs.readFileSync(path.join(os.tmpdir(),'buylink-batch5-provision-ledger.json'),'utf8'));
const {password}=JSON.parse(fs.readFileSync(ledger.credentialsPath,'utf8'));
const evidence=[];

async function main(){
  assert.equal(process.env.DB_HOST,'127.0.0.1');assert.equal(process.env.DB_PORT,'3307');assert.equal(process.env.DB_NAME,'buylink_db');
  const [rows]=await db.sequelize.query('SELECT DATABASE() db,@@port port,CURRENT_USER() account,VERSION() version');
  assert.equal(rows[0].db,'buylink_db');assert.equal(Number(rows[0].port),3307);assert.match(rows[0].account,/^buylink_dev@/);
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/api/v1';
  async function call(method,url,token,body){
    const response=await fetch(base+url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();evidence.push({method,url,status:response.status,success:data.success,message:data.success?undefined:data.message,items:data.data?.items?.length,pagination:data.data?.pagination});
    return {status:response.status,data};
  }
  try{
    const tokens={};
    for(const account of ledger.accounts){
      const supplier=account.role==='SUPPLIER';
      const route=supplier?'/supplier/auth/login':'/auth/login';
      const result=await call('POST',route,null,{email:account.email,password});
      assert.equal(result.status,200,account.email);
      tokens[account.email]=result.data.data.token;
      const me=await call('GET',supplier?'/supplier/auth/me':'/auth/me',tokens[account.email]);
      assert.equal(me.status,200,account.email);
      if(!supplier){
        assert.equal(String(me.data.data.accessScope.associationId),account.associationId);
        assert.ok(me.data.data.user.roles.some(role=>role.code===account.role));
        if(account.role==='SHOP_OWNER') assert.deepEqual(me.data.data.accessScope.shopIds.map(String),[account.shopId]);
      }
    }
    for(const label of ['a','b']){
      const email=role=>'buylink_batch5_test_'+label+'_'+role+'@example.invalid';
      const finance=tokens[email('finance_officer')],admin=tokens[email('association_admin')],purchasing=tokens[email('purchasing_officer')],shop=tokens[email('shop_owner')];
      for(const url of ['/finance/supplier-payments?limit=1&offset=0','/finance/shop-payments?limit=1&offset=0']){
        assert.equal((await call('GET',url,finance)).status,200);
        assert.equal((await call('GET',url,admin)).status,403);
        assert.equal((await call('GET',url,purchasing)).status,403);
      }
      for(const url of ['/payments/my-shop','/payments/my-shop/obligations','/payments/my-shop/advances?limit=1&offset=0','/notifications']) assert.equal((await call('GET',url,shop)).status,200,url);
      assert.equal((await call('GET','/purchasing/cycles',purchasing)).status,200);
      assert.equal((await call('POST','/purchase-orders',admin,{rfq_id:'1'})).status,403);
    }
    fs.writeFileSync(path.join(os.tmpdir(),'buylink-batch5-auth-evidence.json'),JSON.stringify({accounts:ledger.accounts.map(({email,role,associationId,shopId})=>({email,role,associationId,shopId})),requests:evidence},null,2));
    console.log({accounts:ledger.accounts.length,requests:evidence.length,statuses:evidence.reduce((out,row)=>(out[row.status]=(out[row.status]||0)+1,out),{})});
  } finally{await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>db.sequelize.close());

