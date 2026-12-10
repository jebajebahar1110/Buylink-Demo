'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const ops = require('../src/services/supplierOperations.service');
const portal = require('../src/services/supplierPortal.service');
const { submitInvoice } = require('../src/services/supplierInvoice.service');
const migration = require('../migrations/20261129090000-create-supplier-portal-controls');
const req = { supplierUser:{ id:'3', supplier_organization_id:'2' },params:{ id:'4' },query:{} };

test('delivery list is cursor-bounded and ignores client organization selectors',async t=>{
  const query = t.mock.method(db.sequelize,'query',async (text, options)=>{
    assert.match(text,/po\.supplier_organization_id=:org AND po\.status='ISSUED'/);
    assert.match(text,/s\.supplier_organization_id/);
    assert.match(text,/b\.id<:before/);
    assert.match(text,/b\.dispatched_at<DATE_ADD/);
    assert.equal(options.replacements.org,'2');
    assert.equal(options.replacements.before,'9');
    assert.equal(options.replacements.take,2);
    return [{id:8n},{id:7n}];
  });
  const page=await ops.deliveries({...req,query:{supplier_organization_id:'99',before:'9',limit:'1',to:'2026-11-29'}});
  assert.deepEqual(page,{items:[{id:'8'}],next_cursor:'8'});
  await assert.rejects(ops.deliveries({...req,query:{from:'2026-02-30'}}),{statusCode:400});
  assert.equal(query.mock.callCount(),1);
});

test('delivery, invoice and published payment detail fail closed for foreign identifiers',async t=>{
  t.mock.method(db.sequelize,'transaction',(opts,work)=>{assert.equal(opts.readOnly,true);return work({});});
  t.mock.method(db.sequelize,'query',async (text, options)=>{
    assert.equal(options.replacements.org,'2');assert.equal(options.replacements.id,'4');
    assert.match(text,/supplier_organization_id=:org/);
    if(text.includes('supplier_payment_transactions')) {
      assert.match(text,/JOIN supplier_payment_publications/);assert.match(text,/payment_status='VERIFIED'/);
    }
    return [];
  });
  for(const action of [ops.delivery,ops.invoice,ops.payment])await assert.rejects(action(req),{statusCode:404});
});

test('invoice capacity counts only approved current accepted receipts and deducts cumulative usage',async t=>{
  const transaction={};
  t.mock.method(db.sequelize,'query',async (text, options)=>{
    assert.equal(options.transaction,transaction);
    assert.equal(options.replacements.org,'2');
    if(text.includes('supplier_receipt_approvals')) {
      assert.match(text,/approved_quantity=ri\.quantity_accepted/);
      assert.match(text,/FOR UPDATE/);
      return [{item_id:4,batch_item_id:1,quantity_accepted:'1.250'},
        {item_id:4,batch_item_id:2,quantity_accepted:'1.000'},{item_id:4,batch_item_id:2,quantity_accepted:'1.000'}];
    }
    if(text.includes('supplier_invoice_items')){
      assert.match(text,/i\.supersedes_invoice_id,i\.is_current,i\.invoice_status/);
      return [{invoice_id:1,is_current:1,invoice_status:'SUBMITTED',item_id:4,invoiced_quantity:'0.250'}];
    }
    return [{id:4,ordered_quantity:'9.000',unit_price:'2.00'}];
  });
  const result=await ops.invoiceCapacity('1','2',transaction);
  assert.equal(result[0].remaining_quantity,'1.000');
  ops.checkInvoiceCapacity([{purchase_order_item_id:'4',invoiced_quantity:'1.000',unit_price:'2.00',line_total:'2.00'}],result);
  assert.throws(()=>ops.checkInvoiceCapacity([{purchase_order_item_id:'4',invoiced_quantity:'1.001'}],result),{statusCode:409});
  assert.throws(()=>ops.checkInvoiceCapacity([{purchase_order_item_id:'4',invoiced_quantity:'1.000',unit_price:'2.01',line_total:'2.01'}],result),{statusCode:409});
});

test('concurrent partial submissions cannot consume the same eligible PO quantity twice',async t=>{
  let queue=Promise.resolve(),used=false;
  const trx={LOCK:{UPDATE:'UPDATE'}};
  t.mock.method(db.sequelize,'transaction',work=>{
    const result=queue.then(()=>work(trx));
    queue=result.catch(()=>{});
    return result;
  });
  t.mock.method(db.PurchaseOrders,'findOne',async opts=>{
    assert.deepEqual(opts.where,{id:'1',supplier_organization_id:'2'});
    assert.equal(opts.lock,'UPDATE');
    return {id:'1',status:'ISSUED'};
  });
  t.mock.method(ops,'invoiceCapacity',async (order,org,tx)=>{
    assert.equal(tx,trx);
    return [{purchase_order_item_id:'4',unit_price:'2.00',remaining_quantity:used?'0.250':'1.250'}];
  });
  t.mock.method(db.SupplierInvoices,'findOne',async()=>null);
  t.mock.method(db.SupplierInvoices,'create',async values=>({id:5,...values}));
  t.mock.method(db.SupplierInvoiceItems,'bulkCreate',async lines=>{used=true;return lines;});
  t.mock.method(db.AuditLogs,'create',async()=>{});
  const call=number=>submitInvoice({...req,params:{purchaseOrderId:'1'},body:{invoice_number:number,
    invoice_date:'2026-11-29',invoice_subtotal:'2.00',invoice_total:'2.00',
    items:[{purchase_order_item_id:'4',invoiced_quantity:'1.000',unit_price:'2.00',line_total:'2.00'}]}});
  const results=await Promise.allSettled([call('A'),call('B')]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(results.find(result=>result.status==='rejected').reason.statusCode,409);
});

test('notification reads use per-user state and cross-organization events cannot be marked',async t=>{
  const transaction={};
  t.mock.method(db.sequelize,'transaction',work=>work(transaction));
  const query=t.mock.method(db.sequelize,'query',async (text, options)=>{
    assert.equal(options.replacements.org,'2');assert.equal(options.replacements.user,'3');
    if(text.includes('LEFT JOIN supplier_notification_reads')) {
      assert.match(text,/r\.supplier_user_id=:user/);
      assert.match(text,/r\.read_at IS NULL/);return [];
    }
    assert.match(text,/i\.supplier_organization_id=:org/);return [];
  });
  assert.deepEqual(await portal.notifications({...req,query:{unread:'true'}}),{items:[],next_page:null});
  await assert.rejects(portal.setNotificationRead({...req,params:{id:'4',type:'RFQ'},body:{read:true}}),{statusCode:404});
  assert.equal(query.mock.callCount(),2);
});

test('report totals share one read-only snapshot and represent missing payment migration explicitly',async t=>{
  const tx={};
  t.mock.method(db.sequelize,'transaction',(opts,work)=>{assert.deepEqual(opts,{readOnly:true,isolationLevel:'REPEATABLE READ'});return work(tx);});
  t.mock.method(db.sequelize,'query',async (text, options)=>{
    assert.equal(options.replacements.org,'2');assert.equal(options.replacements.from,'2026-11-01');assert.equal(options.transaction,tx);
    assert.match(text,/supplier_organization_id=:org/);
    if(text.includes('supplier_payment_publications'))throw Object.assign(new Error(),{code:'ER_NO_SUCH_TABLE'});
    return [{status:'SUBMITTED',total:2n,amount:'16.00'}];
  });
  const result=await portal.summary({...req,query:{from:'2026-11-01'}});
  assert.deepEqual(result.groups.payments,{available:false,rows:[]});
  assert.deepEqual(result.groups.invoices.rows,[{status:'SUBMITTED',total:'2',amount:'16.00'}]);
});

test('migration defines isolated approval, publication, and per-user read keys with reverse rollback',async()=>{
  const created=[],dropped=[];
  await migration.up({createTable:async(name,columns)=>created.push({name,columns})},db.Sequelize);
  await migration.down({dropTable:async name=>dropped.push(name)});
  assert.deepEqual(created.map(row=>row.name),[...dropped].reverse());
  assert.equal(created[0].columns.receipt_item_id.references.model,'shop_receipt_items');
  assert.equal(created[1].columns.payment_id.references.model,'supplier_payment_transactions');
  assert.deepEqual(Object.entries(created[2].columns).filter(([,field])=>field.primaryKey).map(([name])=>name),
    ['supplier_user_id','event_type','entity_id']);
});

test('officer approval cannot write on an out-of-association receipt',async t=>{
  t.mock.method(db.sequelize,'transaction',work=>work({}));
  const query=t.mock.method(db.sequelize,'query',async (text,options)=>{
    assert.match(text,/ar\.association_id=:association/);
    assert.equal(options.replacements.association,'9');
    return [];
  });
  await assert.rejects(ops.approveReceipt({params:{id:'1'},user:{id:'6'},accessScope:{associationId:'9'},body:{}}),{statusCode:404});
  assert.equal(query.mock.callCount(),1);
});

test('finance publication rejects mixed-association allocation evidence before writing',async t=>{
  t.mock.method(db.sequelize,'transaction',work=>work({}));
  const query=t.mock.method(db.sequelize,'query',async (text,options)=>{
    assert.equal(options.replacements.association,'9');
    assert.doesNotMatch(text,/^INSERT/);
    if(text.includes('AS publication_hash')) {
      assert.match(text,/ar\.association_id=v\.association_id/);
      return [{publication_hash:null}];
    }
    return [{id:'1'}];
  });
  await assert.rejects(portal.publishPayment({params:{id:'1'},user:{id:'6'},accessScope:{associationId:'9'},body:{}}),{statusCode:409});
  assert.equal(query.mock.callCount(),4);
});

test('mounted Supplier portal routes fail closed before data access without authentication',async t=>{
  const {once}=require('node:events');
  const query=t.mock.method(db.sequelize,'query',()=>assert.fail('Unauthenticated request reached the database'));
  const server=require('../src/app').listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api/v1';
  const routes=['deliveries','deliveries/4','invoices','invoices/4','purchase-orders/4/invoice-eligibility',
    'payments','payments/4','dashboard','reports','notifications'];
  for(const path of routes)assert.equal((await fetch(base+'/supplier/'+path)).status,401);
  assert.equal((await fetch(base+'/supplier/notifications/PO/4',{method:'PATCH'})).status,401);
  assert.equal((await fetch(base+'/purchasing/receipt-items/4/invoice-approval',{method:'POST'})).status,401);
  assert.equal((await fetch(base+'/finance/supplier-payments/4/publication',{method:'POST'})).status,401);
  assert.equal(query.mock.callCount(),0);
});

test('only the current non-rejected invoice version reserves capacity', async t => {
  let versions=[];
  t.mock.method(db.sequelize,'query',async (text,opts)=>{
    assert.match(text,/supplier_organization_id=:org/);
    assert.equal(opts.replacements.org,'2');
    if(text.includes('supplier_receipt_approvals'))return [{item_id:4,batch_item_id:1,quantity_accepted:'5.000'}];
    if(text.includes('supplier_invoice_items'))return versions;
    return [{id:4,ordered_quantity:'5.000',unit_price:'10.00'}];
  });
  const row=(id,is_current,invoice_status,invoiced_quantity,supersedes_invoice_id=null)=>({
    invoice_id:id,item_id:4,is_current,invoice_status,invoiced_quantity,supersedes_invoice_id
  });
  const remaining=async()=>(await ops.invoiceCapacity('1','2'))[0].remaining_quantity;
  versions=[row(1,1,'SUBMITTED','1.000')];
  assert.equal(await remaining(),'4.000');
  versions=[row(1,0,'SUBMITTED','1.000'),row(2,1,'SUBMITTED','2.000',1)];
  assert.equal(await remaining(),'3.000');
  versions=[row(1,0,'SUBMITTED','1.000'),row(2,1,'REJECTED','2.000',1)];
  assert.equal(await remaining(),'5.000');
  versions=[row(1,0,'SUBMITTED','1.000'),row(2,0,'REJECTED','2.000',1),row(3,1,'VERIFIED','3.000',2)];
  assert.equal(await remaining(),'2.000');
  versions=[row(1,1,'SUBMITTED','1.000'),row(2,1,'SUBMITTED','2.000',1)];
  await assert.rejects(remaining(),{statusCode:409});
  versions=[row(1,0,'REJECTED','1.000',2),row(2,1,'REJECTED','2.000',1)];
  await assert.rejects(remaining(),{statusCode:409});
  versions=[row(3,1,'SUBMITTED','2.000',99)];
  await assert.rejects(remaining(),{statusCode:409});
});

test('payment list, detail, aggregates and notifications use current verification and allocation evidence',async t=>{
  const tx={};
  t.mock.method(db.sequelize,'transaction',(opts,work)=>{assert.equal(opts.readOnly,true);return work(tx);});
  const current={verified_at:'2026-11-29',verifier:'7',allocations:['30']};
  const digest=()=>JSON.stringify(current);
  let published=digest();
  let checked=0;
  t.mock.method(db.sequelize,'query',async(text,options)=>{
    if(!text.includes('supplier_payment_publications'))return [];
    checked++;
    assert.match(text,/p\.verified_at IS NOT NULL/);
    assert.match(text,/JOIN users v ON v\.id=p\.verified_by/);
    assert.match(text,/p\.verified_by,v\.association_id/);
    assert.match(text,/JSON_ARRAY\(a\.id,a\.supplier_invoice_id,a\.allocated_amount/);
    assert.match(text,/ORDER BY a\.id SEPARATOR/);
    assert.match(text,/OCTET_LENGTH\(GROUP_CONCAT/);
    assert.equal(options.replacements.org,'2');
    if(current.verified_at==null||published!==digest())return [];
    return text.includes('DISTINCT i.id')?[]:[{id:'4',status:'VERIFIED',total:'1'}];
  });
  assert.equal((await ops.payments(req)).items.length,1);
  assert.equal((await ops.payment(req)).id,'4');
  current.allocations.push('31');
  assert.equal((await ops.payments(req)).items.length,0);
  await assert.rejects(ops.payment(req),{statusCode:404});
  assert.deepEqual((await portal.summary(req)).groups.payments.rows,[]);
  assert.deepEqual((await portal.notifications(req)).items,[]);
  published=digest();
  current.verifier='8';
  await assert.rejects(ops.payment(req),{statusCode:404});
  published=digest();
  assert.equal((await ops.payments(req)).items.length,1);
  current.verified_at=null;
  published=digest();
  assert.equal((await ops.payments(req)).items.length,0);
  assert.equal(checked,10);
});

test('Finance can republish changed evidence, while a missing verification timestamp prevents writes',async t=>{
  const tx={};let digest=null,stored=null;
  t.mock.method(db.sequelize,'transaction',work=>work(tx));
  const writes=[];
  const audit=[];
  t.mock.method(db.AuditLogs,'create',async (row,opts)=>{assert.equal(opts.transaction,tx);audit.push(row);});
  t.mock.method(db.sequelize,'query',async(text,opts)=>{
    assert.equal(opts.transaction,tx);
    if(text.startsWith('INSERT')){
      assert.match(text,/ON DUPLICATE KEY UPDATE/);
      stored=opts.replacements.hash;writes.push(stored);return [];
    }
    if(text.includes(' AS publication_hash')){
      assert.match(text,/p\.verified_at IS NOT NULL AND YEAR\(p\.verified_at\)>0/);
      assert.match(text,/v\.association_id=:association/);
      return digest?[{publication_hash:digest}]:[];
    }
    if(text.startsWith('SELECT publication_hash,published_at'))return stored?[{publication_hash:stored,published_at:'2026-11-29'}]:[];
    if(text.startsWith('SELECT published_at'))return [{published_at:'2026-11-29'}];
    assert.match(text,/FOR UPDATE/);
    return [{id:'4'}];
  });
  const request={params:{id:'4'},user:{id:'7'},accessScope:{associationId:'9'},body:{}};
  await assert.rejects(portal.publishPayment(request),{statusCode:409});
  assert.deepEqual(writes,[]);
  digest='a'.repeat(64);
  await portal.publishPayment(request);
  assert.equal(stored,digest);
  await portal.publishPayment(request);
  assert.equal(writes.length,1);
  assert.equal(audit.length,1);
  digest='b'.repeat(64);
  await portal.publishPayment(request);
  assert.deepEqual(writes,['a'.repeat(64),'b'.repeat(64)]);
  assert.equal(audit.length,2);
  assert.equal(JSON.parse(audit[1].old_values).publication_hash,'a'.repeat(64));
});
