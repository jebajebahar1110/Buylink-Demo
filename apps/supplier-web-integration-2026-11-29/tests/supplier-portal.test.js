import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceBody, portalGet, portalWrite, reportCsv } from '../src/services/supplierPortal.js';
import { completionLabels } from '../src/pages/Operations/completionLabels.js';
import { portalLabels, portalStatus, messages } from '../src/pages/Operations/portalLabels.js';

const options={baseUrl:'http://localhost:5000/api/v1', token:'fixture'};
const lines=[{purchase_order_item_id:'12',unit_price:'2.01',remaining_quantity:'1.250'}];

test('invoice body uses eligible PO terms and exact minor-unit totals',()=>{
  const body=invoiceBody('  INV-1 ','2026-11-29',lines,{'12':'1.250'});
  assert.deepEqual(body,{invoice_number:'INV-1',invoice_date:'2026-11-29',invoice_subtotal:'2.51',invoice_total:'2.51',
    items:[{purchase_order_item_id:'12',invoiced_quantity:'1.250',unit_price:'2.01',line_total:'2.51'}]});
  assert.throws(()=>invoiceBody('I','2026-11-29',lines,{'12':'1.251'}));
  assert.throws(()=>invoiceBody('I','2026-11-29',lines,{'12':'1.0001'}));
  assert.throws(()=>invoiceBody('I','2026-02-30',lines,{'12':'1'}));
});

test('report CSV exports returned aggregates only and escapes spreadsheet formulas',()=>{
  const csv=reportCsv({payments:{available:false,rows:[{status:'FAKE'}]},
    invoices:{available:true,rows:[{status:'=bad',total:'2',amount:'16.00'}]}});
  assert.match(csv,/"invoices","'=bad","2","16.00"/);
  assert.doesNotMatch(csv,/FAKE|payments/);
});

test('portal list filters and notification writes retain bearer and business error behavior',async t=>{
  const seen=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    seen.push([url,init]);
    return init.method==='PATCH'?Response.json({success:false},{status:403}):
      Response.json({success:true,data:{items:[],next_cursor:null}});
  });
  await portalGet('deliveries',options,{before:'42',from:'2026-11-01',search:'A & B'});
  await assert.rejects(portalWrite('notifications/RFQ/42','PATCH',{read:true},options),{status:403});
  assert.equal(seen[0][0],options.baseUrl+'/supplier/deliveries?before=42&from=2026-11-01&search=A+%26+B');
  assert.equal(seen[1][1].headers.Authorization,'Bearer fixture');
  assert.equal(seen[1][1].body,'{"read":true}');
});



test('invoice verification and rejection labels are available in all supported languages', () => {
  const languages = ['en', 'ta', 'si'];
  for (const status of ['VERIFIED', 'REJECTED']) {
    assert.equal(new Set(languages.map(language => portalStatus(status, language))).size, 3);
    assert.ok(languages.every(language => portalStatus(status, language) !== status));
  }
  assert.equal(new Set(languages.map(language => portalLabels(language).rejectionNotesUnavailable)).size, 3);
});

test('three languages provide every shared operational label',()=>{
  for(const language of ['en','ta','si']){
    assert.equal(messages[language].length,Object.keys(portalLabels(language)).length);
    assert.ok(Object.values(portalLabels(language)).every(value=>typeof value==='string'&&value.length>0));
  }
  assert.equal(new Set(['en','ta','si'].map(language=>portalLabels(language).submit)).size,3);
});

test('all Supplier completion labels exist in English, Tamil and Sinhala', () => {
  const english = Object.keys(completionLabels.en).sort();
  for (const language of ['ta', 'si']) {
    assert.deepEqual(Object.keys(completionLabels[language]).sort(), english);
    for (const key of english) assert.ok(completionLabels[language][key].trim());
  }
});

const pngBytes = Uint8Array.of(137,80,78,71,13,10,26,10);

test('invoice details use the scoped endpoint and preserve server line values and denial', async t => {
  const {getSupplierInvoice}=await import('../src/services/supplierPortal.js');
  const detail={invoice:{id:'44',invoice_status:'VERIFIED'},items:[{purchase_order_item_id:'20',line_total:'10.01'}]};
  let reply=Response.json({success:true,data:detail});
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.ok(url.endsWith('/supplier/invoices/44'));
    assert.equal(request.headers.Authorization,'Bearer fixture');
    return reply;
  });
  const settings={...options,token:'fixture'};
  assert.deepEqual(await getSupplierInvoice('44',settings),detail);
  reply=Response.json({success:true,data:{...detail,invoice:{id:'45'}}});
  await assert.rejects(getSupplierInvoice('44',settings),/Invalid invoice details/);
  reply=new Response(null,{status:403});
  await assert.rejects(getSupplierInvoice('44',settings),{status:403});
});

test('invoice submission confirms the exact order and number and preserves duplicate and auth errors', async t => {
  const {submitSupplierInvoice}=await import('../src/services/supplierPortal.js');
  const body={invoice_number:'INV-1'};
  const invoice={id:'44',purchase_order_id:'22',invoice_number:'INV-1',invoice_status:'SUBMITTED'};
  let reply=Response.json({success:true,data:{invoice}});
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.ok(url.endsWith('/supplier/purchase-orders/22/invoices')||url.endsWith('/supplier/invoices/42/replacement'));
    assert.equal(request.method,'POST');
    assert.deepEqual(JSON.parse(request.body),body);
    return reply;
  });
  assert.equal(await submitSupplierInvoice('22',null,body,options),'44');
  reply=Response.json({success:true,data:{invoice:{...invoice,purchase_order_id:'23'}}});
  await assert.rejects(submitSupplierInvoice('22',null,body,options),/not confirmed/);
  reply=Response.json({success:true,data:{invoice:{...invoice,supersedes_invoice_id:'42'}}});
  assert.equal(await submitSupplierInvoice('22','42',body,options),'44');
  for(const status of [400,401,403,409,503]){
    reply=new Response(null,{status});
    await assert.rejects(submitSupplierInvoice('22',null,body,options),{status});
  }
});

test('invoice status recovery follows pages, matches exact order and number, and performs only GETs', async t => {
  const {findSupplierInvoice}=await import('../src/services/supplierPortal.js');
  const replies=[
    {items:[{id:'46',purchase_order_id:'22',invoice_number:'INV-10'}, {id:'45',purchase_order_id:'23',invoice_number:'INV-1'}],next_cursor:'45'},
    {items:[{id:'44',purchase_order_id:'22',invoice_number:'INV-1',invoice_status:'REJECTED'}]},
    {items:[]}
  ];
  const fetch=t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.equal(request.method,'GET');
    const parsed=new URL(url);
    assert.ok(parsed.pathname.endsWith('/supplier/invoices'));
    assert.equal(parsed.searchParams.get('search'),'INV-1');
    if(replies.length===2)assert.equal(parsed.searchParams.get('before'),'45');
    return Response.json({success:true,data:replies.shift()});
  });
  assert.deepEqual(await findSupplierInvoice('22','INV-1',options),{id:'44',status:'REJECTED'});
  assert.equal(await findSupplierInvoice('22','INV-1',options),null);
  assert.equal(fetch.mock.callCount(),3);
});

const proofMetadata = { file_name:'proof.png', mime_type:'image/png', file_size_bytes:'8' };

test('proof download forwards the active abort signal and validates the scoped payload', async t => {
  const { downloadDeliveryProof } = await import('../src/services/supplierPortal.js');
  const { readFile } = await import('node:fs/promises');
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.ok(url.endsWith('/supplier/deliveries/44/proof/download'));
    assert.equal(request.signal, controller.signal);
    assert.equal(request.credentials, 'omit');
    assert.equal(request.headers.Authorization, 'Bearer fixture');
    return new Response(pngBytes, { headers: { 'Content-Type': 'image/png' } });
  });
  const blob = await downloadDeliveryProof('44', 'fixture', { signal: controller.signal, baseUrl: options.baseUrl, proof: proofMetadata });
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), pngBytes);
  const source = await readFile(new URL('../src/pages/Operations/SupplierOperations.jsx', import.meta.url), 'utf8');
  assert.match(source, /pending\.current\?\.abort\(\)[\s\S]*?\},\[id,token\]\)/);
  assert.match(source, /downloadDeliveryProof\(id,token,\{signal:controller\.signal,proof\}\);\s*if\(controller\.signal\.aborted\)return;/);
});

test('proof requests preserve authorization errors and reject invalid successful responses', async t => {
  const { downloadDeliveryProof, getDeliveryProof } = await import('../src/services/supplierPortal.js');
  const responses = [
    new Response(null, {status:401}),
    new Response(null, {status:403}),
    new Response(null, {status:404}),
    new Response('invalid image', {headers:{'Content-Type':'image/png'}}),
    new Response(pngBytes, {headers:{'Content-Type':'image/png'}}),
    Response.json({success:true,data:{file_name:'proof.png'}})
  ];
  t.mock.method(globalThis,'fetch',async()=>responses.shift());
  const read = proof => downloadDeliveryProof('44','fixture',{baseUrl:options.baseUrl,proof});
  for (const status of [401,403,404]) await assert.rejects(read(), {status});
  await assert.rejects(read(), /Invalid proof download/);
  await assert.rejects(read({...proofMetadata,file_size_bytes:9}), /Invalid proof download/);
  await assert.rejects(getDeliveryProof('44',options), /Invalid proof metadata/);
});

test('proof upload sends raw bytes, preserves denial and aborts an active request', async t => {
  const { uploadDeliveryProof } = await import('../src/services/supplierPortal.js');
  let xhr;
  const original = Object.getOwnPropertyDescriptor(globalThis,'XMLHttpRequest');
  t.after(()=>{if(original)Object.defineProperty(globalThis,'XMLHttpRequest',original);else delete globalThis.XMLHttpRequest;});
  globalThis.XMLHttpRequest=class {
    constructor(){xhr=this;this.upload={};this.headers={};}
    open(method,url){this.method=method;this.url=url;}
    setRequestHeader(name,value){this.headers[name]=value;}
    send(body){this.body=body;}
    abort(){this.onabort();this.onloadend();}
  };
  const file = new File([pngBytes],'proof photo.png',{type:'image/png'});
  const send = signal => uploadDeliveryProof('44',file,'fixture',undefined,signal,options);
  const upload = send();
  assert.equal(xhr.method,'POST');
  assert.ok(xhr.url.endsWith('/supplier/deliveries/44/proof'));
  assert.deepEqual(xhr.headers, {Authorization:'Bearer fixture','Content-Type':'image/png','X-Proof-Filename':'proof%20photo.png'});
  assert.equal(xhr.body,file);
  xhr.status=200;
  xhr.response={success:true,data:proofMetadata};
  xhr.onload();
  xhr.onloadend();
  assert.deepEqual(await upload,proofMetadata);
  const denied=send();
  xhr.status=403;
  xhr.onload();
  xhr.onloadend();
  await assert.rejects(denied,{status:403});
  const controller=new AbortController();
  const cancelled=send(controller.signal);
  controller.abort();
  await assert.rejects(cancelled,/not confirmed/);
  await assert.rejects(uploadDeliveryProof('44',new File(['x'],'x.txt',{type:'text/plain'}),'fixture'),/Invalid proof file/);
});


test('DeliveryProof resets state via key on id or token change without setState in useEffect', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/pages/Operations/SupplierOperations.jsx', import.meta.url), 'utf8');
  assert.match(source, /function DeliveryProof\(\{id,token,t,language,onUnauthorized\}\)\s*\{\s*return <DeliveryProofPanel key=\{`\$\{id\}:\$\{token\}`\}/);
});
test('notification pages use authenticated filters and distinguish denial from empty results', async t => {
  const {listSupplierNotifications}=await import('../src/services/supplierPortal.js');
  const row={event_type:'RFQ',entity_id:'42',reference:'RFQ-42',event_at:'2026-12-02T09:00:00Z',read_at:null};
  const replies=[
    Response.json({success:true,data:{items:[row],next_page:3}}),
    Response.json({success:true,data:{items:[],next_page:null}}),
    new Response(null,{status:403})
  ];
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.equal(url,options.baseUrl+'/supplier/notifications?page=2&unread=true');
    assert.equal(request.headers.Authorization,'Bearer '+options.token);
    return replies.shift();
  });
  const filters={page:2,unread:'true'};
  assert.deepEqual(await listSupplierNotifications(options,filters),{items:[row],next_page:3});
  assert.deepEqual(await listSupplierNotifications(options,filters),{items:[],next_page:null});
  await assert.rejects(listSupplierNotifications(options,filters),{status:403});
});

test('notification writes require the exact event and requested read state and never retry a lost response', async t => {
  const {setSupplierNotificationRead}=await import('../src/services/supplierPortal.js');
  const row={event_type:'PO',entity_id:'42',read_at:null};
  const saved={...row,read_at:'2026-12-02T09:00:00Z'};
  const responses=[saved,{...saved,entity_id:'43'},row,new Error('Lost response'),null];
  const fetch=t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.equal(url,options.baseUrl+'/supplier/notifications/PO/42');
    assert.equal(request.method,'PATCH');
    assert.deepEqual(JSON.parse(request.body),{read:true});
    const result=responses.shift();
    if(result instanceof Error)throw result;
    return result?Response.json({success:true,data:result}):new Response(null,{status:404});
  });
  assert.deepEqual(await setSupplierNotificationRead(row,true,options),saved);
  await assert.rejects(setSupplierNotificationRead(row,true,options),/not confirmed/);
  await assert.rejects(setSupplierNotificationRead(row,true,options),/not confirmed/);
  await assert.rejects(setSupplierNotificationRead(row,true,options),/Unable to reach/);
  assert.equal(fetch.mock.callCount(),4);
  await assert.rejects(setSupplierNotificationRead(row,true,options),{status:404});
  await assert.rejects(setSupplierNotificationRead({...row,event_type:'OTHER'},true,options),/Invalid notification reference/);
  assert.equal(fetch.mock.callCount(),5);
});
test('dashboard retains successful scoped sections when another endpoint fails', async t => {
  const {loadSupplierDashboard}=await import('../src/services/supplierDashboard.js');
  const batch={id:'21',status:'DISPATCHED'};
  const now=Date.now();
  const invitation=(id,delay)=>({id,rfq_id:id,supplier_organization_id:'9',response_deadline:new Date(now+delay).toISOString(),
    rfq:{id,status:'OPEN',items:[]}});
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.equal(request.headers.Authorization,'Bearer '+options.token);
    const path=new URL(url);
    const data={
      '/api/v1/supplier/rfqs':[invitation('11',7200000),invitation('12',3600000),invitation('13',-3600000)],
      '/api/v1/supplier/purchase-orders':[{id:'15',supplier_organization_id:'9',status:'ISSUED',items:[]}],
      '/api/v1/supplier/deliveries':{items:[batch]},
      '/api/v1/supplier/deliveries/21':{batch,items:[{id:'31',quantity_dispatched:'2.000'}],receipts:[{delivery_batch_item_id:'31',quantity_accepted:'1.000'}]},
      '/api/v1/supplier/notifications':{items:[],next_page:null}
    }[path.pathname];
    if(path.pathname.endsWith('/notifications'))assert.equal(path.searchParams.get('unread'),'true');
    if(path.pathname.endsWith('/invoices'))return new Response(null,{status:503});
    assert.ok(data);
    return Response.json({success:true,data});
  });
  const sections=await loadSupplierDashboard(options,'9');
  assert.deepEqual(sections.rfqs.value.map(row=>row.databaseId),['12','11']);
  assert.equal(sections.orders.value[0].status,'ISSUED');
  assert.equal(sections.deliveries.value.latest.receipts[0].quantity_accepted,'1.000');
  assert.equal(sections.invoices.reason.status,503);
  assert.deepEqual(sections.notifications.value,{items:[],next_page:null});
});

test('dashboard rejects unauthorized sessions and cancelled refreshes', async t => {
  const {loadSupplierDashboard}=await import('../src/services/supplierDashboard.js');
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:401}));
  await assert.rejects(loadSupplierDashboard(options,'9'),{status:401});
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(loadSupplierDashboard({...options,signal:controller.signal},'9'),/cancelled/);
});
test('notification previous-page control remains available when the current request fails', async () => {
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../src/pages/Operations/SupplierOperations.jsx',import.meta.url),'utf8');
  const notifications=source.split('function Notifications(')[1].split('export default')[0];
  assert.match(notifications,/page>1[\s\S]*?setPage\(page-1\)[\s\S]*?<State request=\{request\}/);
});
test('dashboard keeps the delivery batch and its record link when detail loading fails', async t => {
  const {loadSupplierDashboard}=await import('../src/services/supplierDashboard.js');
  const {readFile}=await import('node:fs/promises');
  const batch={id:'21',status:'DISPATCHED',batch_number:1,po_number:'PO-3'};
  t.mock.method(globalThis,'fetch',async url=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/deliveries/21'))return new Response(null,{status:503});
    if(path.endsWith('/deliveries'))return Response.json({success:true,data:{items:[batch]}});
    if(path.endsWith('/invoices')||path.endsWith('/notifications')){
      return Response.json({success:true,data:{items:[],next_page:null}});
    }
    return Response.json({success:true,data:[]});
  });
  const {deliveries}=await loadSupplierDashboard(options,'9');
  assert.equal(deliveries.status,'fulfilled');
  assert.deepEqual(deliveries.value.batches,[batch]);
  assert.equal(deliveries.value.latest.error.status,503);
  const screen=await readFile(new URL('../src/pages/Operations/SupplierOperations.jsx',import.meta.url),'utf8');
  assert.match(screen,/deliveries:\(\)=>\[row\.id,'DELIVERY'/);
  assert.match(screen,/go\(page,id,type\)/);
  assert.match(screen,/rows\.map\(row=>record\(key,row,page\)\)[\s\S]*?latest\?\.error/);
});
