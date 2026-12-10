'use strict';

const assert=require('node:assert/strict');
const {test}=require('node:test');
const db=require('../models');
const ops=require('../src/services/supplierOperations.service');
const {replaceInvoice}=require('../src/services/supplierInvoice.service');
const finance=require('../src/services/supplierFinanceWorkflow.service');
const proof=require('../src/services/supplierDeliveryProof.service');

const tx={LOCK:{UPDATE:'UPDATE'}};
const scope={user:{id:'7'},accessScope:{associationId:'2'},params:{id:'11'}};
const replacement={params:{id:'11'},supplierUser:{id:'1',supplier_organization_id:'2'},body:{
  invoice_number:'REPLACEMENT-2',invoice_date:'2026-11-30',invoice_subtotal:'4.00',invoice_total:'4.00',
  items:[{purchase_order_item_id:'4',invoiced_quantity:'2.000',unit_price:'2.00',line_total:'4.00'}]
}};
function replaceMocks(t,state={}) {
  const prior={id:11,purchase_order_id:9,invoice_status:'REJECTED',is_current:true,
    update:async (change,options)=>{assert.equal(options.transaction,tx);Object.assign(prior,change);},...state.prior};
  t.mock.method(db.sequelize,'transaction',async callback=>callback(tx));
  t.mock.method(db.PurchaseOrders,'findOne',async options=>{
    assert.deepEqual(options.where,{id:'9',supplier_organization_id:'2'});
    assert.equal(options.lock,'UPDATE');
    return {id:9,status:'ISSUED'};
  });
  t.mock.method(db.SupplierInvoices,'findOne',async options=>{
    if(options.where.id==='11'){
      assert.equal(options.where.supplier_organization_id,'2');
      if(options.transaction)assert.equal(options.lock,'UPDATE');
      return state.hidden?null:prior;
    }
    if(options.where.supersedes_invoice_id)return state.child?{id:'12'}:null;
    if(options.where.invoice_number)return state.duplicate?{id:'13'}:null;
    assert.fail('Unexpected invoice lookup');
  });
  t.mock.method(db.SupplierPaymentAllocations,'findOne',async options=>{
    assert.equal(options.where.supplier_invoice_id,'11');
    assert.equal(options.lock,'UPDATE');
    return state.paid?{id:21}:null;
  });
  t.mock.method(ops,'invoiceCapacity',async (_id,_org,transaction)=>{
    assert.equal(transaction,tx);
    assert.equal(prior.is_current,true);
    return [{purchase_order_item_id:'4',unit_price:'2.00',remaining_quantity:state.remaining??'2.000'}];
  });
  t.mock.method(db.SupplierInvoices,'create',async row=>({id:15,...row}));
  t.mock.method(db.SupplierInvoiceItems,'bulkCreate',async rows=>rows);
  t.mock.method(db.AuditLogs,'create',async row=>assert.equal(row.action,'SUPPLIER_INVOICE_REPLACED'));
  return prior;
}

test('a replacement links the unchanged rejected invoice and reserves capacity under the PO lock',async t=>{
  const prior=replaceMocks(t);
  const next=await replaceInvoice(replacement);
  assert.equal(prior.invoice_status,'REJECTED');
  assert.equal(prior.is_current,false);
  assert.equal(next.invoice.supersedes_invoice_id,'11');
  assert.equal(next.invoice.invoice_status,'SUBMITTED');
  await assert.rejects(replaceInvoice(replacement),{statusCode:409});
  assert.equal(db.SupplierInvoices.create.mock.callCount(),1);
});

for(const [name,state,code] of [
  ['foreign organization',{hidden:true},404],['paid status',{prior:{invoice_status:'PAID'}},409],
  ['existing allocation',{paid:true},409],['existing successor',{child:true},409],
  ['excess eligible quantity',{remaining:'1.999'},409],['duplicate number',{duplicate:true},409],
  ['verified evidence',{prior:{verified_total:'4.00'}},409]
])test('replacement refuses '+name,async t=>{
  const prior=replaceMocks(t,state);
  await assert.rejects(replaceInvoice(replacement),{statusCode:code});
  assert.equal(prior.is_current,true);
  assert.equal(db.SupplierInvoices.create.mock.callCount(),0);
});

test('Finance rejection requires an allowlisted reason and exposes no internal remarks',async t=>{
  await assert.rejects(finance.reviewInvoice({...scope,body:{decision:'REJECT',reason_code:'private note'}}),{statusCode:400});
  await assert.rejects(finance.reviewInvoice({...scope,body:{decision:'REJECT'}}),{statusCode:400});
  t.mock.method(db.sequelize,'transaction',async cb=>cb(tx));
  t.mock.method(db.sequelize,'query',async (sql,opts)=>{
    assert.equal(opts.transaction,tx);
    if(sql.startsWith('SELECT po.id')){assert.match(sql,/a.association_id=:association/);return [{id:9}];}
    if(sql.startsWith('SELECT id,invoice_status'))return [{id:11,invoice_status:'SUBMITTED',is_current:1,invoice_total:'4.00',remarks:'INTERNAL'}];
    if(sql.includes('FROM supplier_payment_allocations'))return [];
    assert.match(sql,/supplier_rejection_code=:reason/);
    assert.equal(opts.replacements.reason,'QUANTITY_MISMATCH');
    return [];
  });
  t.mock.method(db.AuditLogs,'create',async()=>{});
  t.mock.method(db.SupplierInvoiceLedgerVersions, 'findOne', async () => null);
  assert.deepEqual(await finance.reviewInvoice({...scope,body:{decision:'REJECT',reason_code:'QUANTITY_MISMATCH'}}),
    {id:'11',invoice_status:'REJECTED',supplier_rejection_code:'QUANTITY_MISMATCH'});
});

test('Finance records a pending payment, reserving only eligible verified invoice balance', async t=>{
  t.mock.method(db.sequelize,'transaction',async cb=>cb(tx));
  let allocated='0.00';
  t.mock.method(db.sequelize,'query',async (sql,opts)=>{
    assert.equal(opts.transaction,tx);
    if(sql.includes('JOIN purchase_orders')){
      assert.match(sql,/i.supplier_organization_id=:org AND a.association_id=:association/);
      return [{id:'11',invoice_status:'VERIFIED',is_current:1,verified_total:'4.00',verified_at:'2026-11-30',verified_by:'7'}];
    }
    assert.match(sql,/FOR UPDATE/);
    return [{allocated_amount:allocated}];
  });
  t.mock.method(db.SupplierPaymentTransactions,'create',async row=>{assert.equal(row.payment_status,'PENDING');assert.equal(row.verified_by,undefined);assert.ok(row.created_at instanceof Date);assert.equal(row.updated_at,row.created_at);return {id:'21'};});
  t.mock.method(db.SupplierPaymentAllocations,'bulkCreate',async rows=>{assert.equal(rows[0].allocated_amount,'4.00');assert.ok(rows[0].created_at instanceof Date);assert.equal(rows[0].updated_at,rows[0].created_at);});
  t.mock.method(db.AuditLogs,'create',async()=>{});
  const req={...scope,body:{supplier_organization_id:'2',payment_number:'PAY-21',payment_amount:'4.00',payment_method:'BANK_TRANSFER',
    payment_date:'2026-11-30',allocations:[{supplier_invoice_id:'11',allocated_amount:'4.00'}]}};
  assert.deepEqual(await finance.recordPayment(req),{id:'21',payment_status:'PENDING'});
  allocated='0.01';
  await assert.rejects(finance.recordPayment(req),{statusCode:409});
  await assert.rejects(finance.recordPayment({...req,body:{...req.body,payment_amount:'5.00'}}),{statusCode:400});
  assert.equal(db.SupplierPaymentTransactions.create.mock.callCount(),1);
});

test('payment verification requires matching reviewed evidence and verified allocations',async t=>{
  t.mock.method(db.sequelize,'transaction',async cb=>cb(tx));
  t.mock.method(db.sequelize,'query',async (sql,opts)=>{
    assert.equal(opts.transaction,tx);
    if(sql.startsWith('SELECT p.payment_status'))return [{payment_number:'PAY-21',payment_amount:'4.00',payment_status:'PENDING'}];
    if(sql.startsWith('SELECT x.allocated_amount'))return [{allocated_amount:'4.00'}];
    if(sql.startsWith('SELECT COUNT'))return [{n:1}];
    assert.match(sql,/verified_at=CURRENT_TIMESTAMP,verified_by=:actor/);return [];
  });
  t.mock.method(db.AuditLogs,'create',async()=>{});
  const body={payment_number:'PAY-21',payment_amount:'4.00',evidence_reviewed:true};
  await assert.rejects(finance.verifyPayment({...scope,body:{...body,evidence_reviewed:false}}),{statusCode:400});
  await assert.rejects(finance.verifyPayment({...scope,body:{...body,payment_amount:'4.01'}}),{statusCode:409});
  assert.deepEqual(await finance.verifyPayment({...scope,body}),{id:'11',payment_status:'VERIFIED'});
});

test('delivery proof type, size and name come from verified input',()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jttkAAAAASUVORK5CYII=','base64');
  assert.equal(proof.proofInput(png,'image/png',encodeURIComponent('../private name.exe')).name,'private_name.png');
  assert.throws(()=>proof.proofInput(png,'image/jpeg','proof.jpg'),{statusCode:415});
  assert.throws(()=>proof.proofInput(Buffer.from('not an image'),'image/png','proof.png'),{statusCode:415});
  assert.throws(()=>proof.proofInput(Buffer.alloc(proof.MAX_PROOF_BYTES+1),'image/png','proof.png'),{statusCode:413});
});

test('proof lookup scopes direct delivery IDs and never returns storage paths',async t=>{
  let found=false;
  t.mock.method(db.sequelize,'query',async (sql,opts)=>{
    assert.match(sql,/po.supplier_organization_id=:org/);
    assert.deepEqual(opts.replacements,{id:'11',org:'2'});
    return found?[{original_file_name:'proof.png',mime_type:'image/png',file_size_bytes:42,
      uploaded_at:'2026-11-30',stored_file_name:'private',checksum:'private'}]:[];
  });
  const req={params:{id:'11'},supplierUser:{supplier_organization_id:'2'}};
  await assert.rejects(proof.proofMetadata(req),{statusCode:404});
  found=true;
  assert.deepEqual(await proof.proofMetadata(req),{
    file_name:'proof.png',mime_type:'image/png',file_size_bytes:42,uploaded_at:'2026-11-30'
  });
});

test('proof upload scopes the delivery under a row lock and reuses identical uploads',async t=>{
  const storage=require('node:fs/promises'), crypto=require('node:crypto');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jttkAAAAASUVORK5CYII=','base64');
  const original=process.env.SUPPLIER_PROOF_DIRECTORY;
  process.env.SUPPLIER_PROOF_DIRECTORY=require('node:os').tmpdir();
  t.after(()=>{if(original===undefined)delete process.env.SUPPLIER_PROOF_DIRECTORY;else process.env.SUPPLIER_PROOF_DIRECTORY=original;});
  const req={params:{id:'11'},supplierUser:{id:'1',supplier_organization_id:'2'},body:png,
    get:name=>name==='Content-Type'?'image/png':'proof.png'};
  let authorized=false, existing=null, unavailable=false;
  t.mock.method(db.sequelize,'transaction',async cb=>cb(tx));
  t.mock.method(db.sequelize,'query',async (sql,options)=>{
    assert.equal(options.transaction,tx);
    if(sql.startsWith('SELECT b.id')){
      assert.match(sql,/po.supplier_organization_id=:org.*FOR UPDATE/);
      return authorized?[{id:11}]:[];
    }
    if(sql.startsWith('SELECT m.original_file_name'))return existing?[existing]:[];
    assert.match(sql,/INSERT INTO supplier_delivery_proofs/);
    assert.equal(options.replacements.id,'11');
    return [];
  });
  t.mock.method(storage,'mkdir',async()=>{if(unavailable)throw new Error('storage failure');});
  t.mock.method(storage,'lstat',async p=>({isDirectory:()=>p===process.env.SUPPLIER_PROOF_DIRECTORY,
    isFile:()=>p!==process.env.SUPPLIER_PROOF_DIRECTORY,isSymbolicLink:()=>false,mode:0o700,size:png.length}));
  t.mock.method(storage,'readFile',async()=>png);
  t.mock.method(storage,'open',async()=>({writeFile:async()=>{},sync:async()=>{},close:async()=>{}}));
  t.mock.method(db.FileMetadata,'create',async values=>({id:'5',...values,uploaded_at:'2026-11-30'}));
  t.mock.method(db.AuditLogs,'create',async()=>{});
  await assert.rejects(proof.uploadProof(req),{statusCode:404});
  authorized=true;unavailable=true;
  await assert.rejects(proof.uploadProof(req),{statusCode:503});
  unavailable=false;
  const uploaded=await proof.uploadProof(req);
  assert.deepEqual(uploaded,{file_name:'proof.png',mime_type:'image/png',file_size_bytes:png.length,uploaded_at:'2026-11-30'});
  existing={checksum:crypto.createHash('sha256').update(png).digest('hex'),stored_file_name:'e7f8dcd0-fd62-424b-a75f-2aa5d770b936.png',original_file_name:'proof.png',mime_type:'image/png',file_size_bytes:png.length,uploaded_at:'2026-11-30'};
  assert.deepEqual(await proof.uploadProof(req),uploaded);
  existing.checksum='different';
  await assert.rejects(proof.uploadProof(req),{statusCode:409});
  assert.equal(db.FileMetadata.create.mock.callCount(),1);
});

test('download refuses an absent or unsafe storage key after scoped lookup',async t=>{
  const storage=require('node:fs/promises');
  const original=process.env.SUPPLIER_PROOF_DIRECTORY;
  process.env.SUPPLIER_PROOF_DIRECTORY=require('node:os').tmpdir();
  t.after(()=>{if(original===undefined)delete process.env.SUPPLIER_PROOF_DIRECTORY;else process.env.SUPPLIER_PROOF_DIRECTORY=original;});
  let key='../private.png';
  t.mock.method(db.sequelize,'query',async sql=>{
    assert.match(sql,/po.supplier_organization_id=:org/);
    return [{stored_file_name:key,original_file_name:'proof.png',mime_type:'image/png'}];
  });
  const read=t.mock.method(storage,'lstat',async()=>{throw Object.assign(new Error('missing'),{code:'ENOENT'});});
  const req={params:{id:'11'},supplierUser:{supplier_organization_id:'2'}};
  await assert.rejects(proof.downloadProof(req,{}),{statusCode:404});
  assert.equal(read.mock.callCount(),0);
  key='e7f8dcd0-fd62-424b-a75f-2aa5d770b936.png';
  await assert.rejects(proof.downloadProof(req,{}),{statusCode:404});
  assert.equal(read.mock.callCount(),1);
});

test('simulated overlapping replacement transactions allow one successor',async t=>{
  replaceMocks(t);
  let done=Promise.resolve();
  const transactions=[];
  db.sequelize.transaction.mock.mockImplementation(async callback=>{
    const predecessor=done;
    let release;
    done=new Promise(resolve=>{release=resolve;});
    transactions.push(done);
    await predecessor;
    try{return await callback(tx);}
    finally{release();}
  });
  const results=await Promise.allSettled([replaceInvoice(replacement),replaceInvoice(replacement)]);
  assert.equal(transactions.length,2);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(results.find(x=>x.status==='rejected').reason.statusCode,409);
  assert.equal(db.SupplierInvoices.create.mock.callCount(),1);
});

test('mounted Supplier routes reject a valid token from the wrong organization for direct IDs',async t=>{
  const crypto=require('node:crypto'),jwt=require('jsonwebtoken');
  const {once}=require('node:events');
  const old=process.env.JWT_SECRET;
  const secret=crypto.randomBytes(32).toString('hex');
  process.env.JWT_SECRET=secret;
  t.after(()=>{if(old===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=old;});
  t.mock.method(db.RevokedTokens,'findOne',async()=>null);
  t.mock.method(db.SupplierUsers,'findOne',async()=>({id:9,supplier_organization_id:3,token_version:1,organization:{status:'APPROVED'}}));
  t.mock.method(db.SupplierInvoices,'findOne',async opts=>{
    assert.deepEqual(opts.where,{id:'11',supplier_organization_id:'3'});
    return null;
  });
  t.mock.method(db.sequelize,'query',async (sql,opts)=>{
    assert.match(sql,/supplier_organization_id=:org/);
    assert.equal(opts.replacements.org,'3');
    return [];
  });
  const token=jwt.sign({sub:'9',accountType:'SUPPLIER',supplierOrganizationId:'3',jti:crypto.randomUUID(),tokenVersion:1},secret,{expiresIn:60});
  const app=require('../src/app');
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api/v1';
  for(const route of ['/supplier/invoices/11','/supplier/deliveries/11/proof','/supplier/deliveries/11/proof/download']){
    const response=await fetch(base+route,{headers:{authorization:'Bearer '+token}});
    assert.equal(response.status,404);
  }
  const response=await fetch(base+'/supplier/invoices/11/replacement',{method:'POST',
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(replacement.body)});
  assert.equal(response.status,404);
});
