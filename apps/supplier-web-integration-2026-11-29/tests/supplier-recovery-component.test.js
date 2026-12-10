import assert from 'node:assert/strict';
import test from 'node:test';
import { act } from 'react';
import { apiBase, loadSupplierComponent, mountComponent } from './support/component-harness.mjs';
import { refuse } from './support/offline-guard.mjs';
import { catalogueLabels } from '../src/services/catalogueLabels.js';

const SupplierOperations = await loadSupplierComponent('pages/Operations/SupplierOperations.jsx');
const PurchaseOrders = await loadSupplierComponent('pages/PurchaseOrders/PurchaseOrders.jsx');
const AvailabilityManagement = await loadSupplierComponent('pages/AvailabilityManagement/AvailabilityManagement.jsx');
const SupplierProfile = await loadSupplierComponent('pages/SupplierProfile/SupplierProfile.jsx');
const AvailabilityHistory = await loadSupplierComponent('pages/AvailabilityManagement/AvailabilityHistory.jsx');
const token = 'synthetic-component-session';
const props = {
  token, organizationId:'7', language:'en',
  onUnauthorized:()=>assert.fail('Unexpected authorization failure'),
  go:()=>assert.fail('Unexpected navigation')
};
const ok = data => Response.json({success:true,data});

function mockRequests(routes, calls) {
  return async (url,request) => {
    if (!url.startsWith(apiBase+'/')) return refuse('unexpected API URL');
    assert.equal(request.headers.Authorization,'Bearer '+token);
    assert.equal(request.credentials,'omit');
    const resource=url.slice(apiBase.length);
    const key=request.method+' '+resource.split('?')[0];
    const route=routes[key];
    if (!route) return refuse(key);
    calls.push(key);
    return route(request,new URL(url).searchParams);
  };
}

test('invoice remains locked after an uncertain submission and an empty lookup', async t => {
  const calls=[];
  let loseResponse;
  const pending=new Promise((_resolve,reject)=>{loseResponse=reject;});
  const routes={
    'GET /supplier/invoices':(_request,query)=>{
      if(query.has('search'))assert.equal(query.get('search'),'INV-1');
      return ok({items:[],next_cursor:null});
    },
    'GET /supplier/purchase-orders':()=>ok([{id:'12',supplier_organization_id:'7',status:'ISSUED',items:[]}]),
    'GET /supplier/purchase-orders/12/invoice-eligibility':()=>ok([
      {purchase_order_item_id:'31',product_name:'Rice',remaining_quantity:'2.000',unit_price:'4.00',currency_code:'LKR'}
    ]),
    'POST /supplier/purchase-orders/12/invoices':request=>{
      assert.equal(JSON.parse(request.body).invoice_number,'INV-1');
      return pending;
    }
  };
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'finance',initialType:'INVOICE_FORM',initialId:'12'},
    {fetch:mockRequests(routes,calls),session:{buylink_supplier_token:token}});
  const form=ui.container.querySelector('form');
  assert.ok(form);
  await ui.enter(form.querySelector('input[maxlength]'),'INV-1');
  await ui.enter(form.querySelector('input[type=date]'),'2026-12-02');
  await ui.enter(form.querySelector('input[inputmode=decimal]'),'1');
  const submit=()=>ui.container.querySelector('button[type=submit]');
  await ui.click(submit());
  assert.equal(ui.button('Back').disabled,true);
  await ui.click(ui.button('Back'));
  assert.equal(ui.container.querySelector('form'),form);
  await act(async()=>loseResponse(new Error('Response lost')));
  assert.match(ui.container.querySelector('[role=alert]').textContent,/could not be confirmed/i);
  assert.equal(submit().disabled,true);
  await ui.click(ui.button('Check invoice status'));
  assert.match(ui.container.querySelector('[role=alert]').textContent,/No matching invoice/i);
  assert.equal(submit().disabled,true);
  await ui.click(submit());
  assert.equal(calls.filter(key=>key.startsWith('POST ')).length,1);
  assert.equal(calls.filter(key=>key==='GET /supplier/invoices').length,2);
  assert.doesNotMatch(ui.container.textContent,/invoice saved|submitted successfully/i);
});

test('availability history can return to the preceding page after a cursor request fails',async t=>{
  const calls=[];
  const cursors=[];
  const path='GET /supplier/catalogue/products/42/availability/history';
  const routes={
    [path]:(_request,query)=>{
      const before=query.get('before');
      cursors.push(before);
      if(before)return new Response(null,{status:503});
      return ok({items:[{id:'11',changed_at:'2026-12-02',new_available:true}],next_cursor:'11'});
    }
  };
  const ui=await mountComponent(t,AvailabilityHistory,{
    ...props,productId:'42',labels:catalogueLabels.en,formatDate:value=>value
  },{fetch:mockRequests(routes,calls)});
  await ui.click(ui.button('Next'));
  assert.ok(ui.container.querySelector('[role=alert]'));
  await ui.click(ui.button('Previous'));
  assert.equal(ui.container.querySelector('[role=alert]'),null);
  assert.match(ui.container.textContent,/2026-12-02/);
  assert.deepEqual(cursors,[null,'11',null]);
});

test('notifications remain locked through failed refresh and recover from authoritative read state', async t => {
  const calls=[];
  const event={event_type:'RFQ',entity_id:'42',reference:'RFQ-42',event_at:'2026-12-02T09:00:00Z',read_at:null};
  let reads=0;
  const routes={
    'GET /supplier/notifications':()=>{
      reads++;
      if(reads===2)return new Response(null,{status:503});
      return ok({items:[reads===1?event:{...event,read_at:'2026-12-02T09:30:00Z'}],next_page:null});
    },
    'PATCH /supplier/notifications/RFQ/42':request=>{
      assert.deepEqual(JSON.parse(request.body),{read:true});
      throw new Error('Response lost');
    }
  };
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'notifications'},{fetch:mockRequests(routes,calls)});
  const select=ui.container.querySelector('select');
  await ui.click(ui.button('Mark as read'));
  assert.equal(ui.button('Mark as read').disabled,true);
  assert.match(ui.container.querySelector('[role=alert]').textContent,/could not be confirmed/i);
  await ui.click(ui.button('Refresh notifications'));
  assert.ok(ui.container.querySelector('[role=alert]'));
  assert.equal(select.disabled,true);
  assert.equal(ui.container.querySelector('table'),null);
  await ui.click(ui.button('Refresh notifications'));
  assert.equal(select.disabled,false);
  assert.equal(ui.button('Mark as unread').disabled,false);
  assert.deepEqual(calls,[
    'GET /supplier/notifications','PATCH /supplier/notifications/RFQ/42',
    'GET /supplier/notifications','GET /supplier/notifications'
  ]);
});
test('cancelling a pending proof upload rechecks metadata without uploading again', async t => {
  const calls=[];
  let persisted=false;
  const batch={id:'21',purchase_order_id:'12',po_number:'PO-12',batch_number:1,status:'DISPATCHED'};
  const metadata={file_name:'saved-proof.png',mime_type:'image/png',file_size_bytes:'4',uploaded_at:'2026-12-02T09:00:00Z'};
  const routes={
    'GET /supplier/deliveries':()=>ok({items:[],next_cursor:null}),
    'GET /supplier/deliveries/21':()=>ok({batch,items:[],receipts:[],exceptions:[],approvals:[]}),
    'GET /supplier/deliveries/21/proof':()=>persisted?ok(metadata):new Response(null,{status:404})
  };
  class UploadRequest {
    upload={};
    open(method,url) {
      if(method!=='POST'||url!==apiBase+'/supplier/deliveries/21/proof')refuse('unexpected proof upload');
    }
    setRequestHeader(name,value) {
      if(name==='Authorization')assert.equal(value,'Bearer '+token);
    }
    send(file) {
      calls.push('POST proof');
      assert.equal(file.name,'local.png');
      persisted=true;
      this.upload.onprogress({lengthComputable:true,loaded:2,total:4});
    }
    abort() {
      calls.push('abort proof');
      this.onabort();
      this.onloadend();
    }
  }
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'deliveries',initialId:'21',initialType:'DELIVERY'},
    {fetch:mockRequests(routes,calls),XMLHttpRequest:UploadRequest});
  const input=ui.container.querySelector('input[type=file]');
  assert.ok(input);
  const {File,Event}=input.ownerDocument.defaultView;
  await act(async()=>{
    Object.defineProperty(input,'files',{value:[new File(['data'],'local.png',{type:'image/png'})]});
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  const upload=ui.button('Upload proof');
  assert.equal(upload.disabled,false);
  // jsdom cannot populate the native file picker from the synthetic files property.
  input.form.noValidate=true;
  await ui.click(upload);
  assert.equal(ui.container.querySelector('progress').value,50);
  await ui.click(ui.button('Cancel transfer'));
  assert.match(ui.container.textContent,/saved-proof\.png/);
  assert.equal(ui.button('Download proof').disabled,false);
  assert.equal(ui.container.querySelector('input[type=file]'),null);
  assert.deepEqual(calls.filter(call=>call.endsWith('proof')),[
    'GET /supplier/deliveries/21/proof','POST proof','abort proof','GET /supplier/deliveries/21/proof'
  ]);
});

test('confirmed PO acknowledgement survives stale detail and cannot be submitted again', async t => {
  const calls=[];
  const order={id:'12',po_number:'PO-12',supplier_organization_id:'7',status:'ISSUED',items:[]};
  const receipt={id:'31',response_type:'ACKNOWLEDGEMENT',response_status:'ACKNOWLEDGED',responded_at:'2026-12-02T09:00:00Z'};
  const routes={
    'GET /supplier/purchase-orders':()=>ok([order]),
    'GET /supplier/purchase-orders/12':()=>ok({...order,acknowledgement:null}),
    'POST /supplier/purchase-orders/12/acknowledge':request=>{
      assert.equal(request.body,undefined);
      return ok(receipt);
    }
  };
  const ui=await mountComponent(t,PurchaseOrders,{...props,initialOrderId:'12'},{fetch:mockRequests(routes,calls)});
  const acknowledge=ui.button('Acknowledge receipt');
  await ui.click(acknowledge);
  const verifyConfirmed=()=>{
    assert.match(ui.container.textContent,/Receipt acknowledged/);
    assert.match(ui.container.querySelector('[role=alert]').textContent,/Could not verify the latest acknowledgement state/);
    assert.ok(![...ui.container.querySelectorAll('button')].some(button=>button.textContent.trim()==='Acknowledge receipt'));
  };
  verifyConfirmed();
  await ui.click(ui.button('Refresh order'));
  verifyConfirmed();
  assert.deepEqual(calls,[
    'GET /supplier/purchase-orders','GET /supplier/purchase-orders/12',
    'POST /supplier/purchase-orders/12/acknowledge','GET /supplier/purchase-orders/12',
    'GET /supplier/purchase-orders/12'
  ]);
});
test('invalid MOQ input does not clear an existing value or send an availability write',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const calls=[];
  const product={id:'42',product_code:'PRD-42',product_name:'Rice',status:'ACTIVE',unit:{abbreviation:'kg'}};
  const record={id:'5',product_id:'42',status:'ACTIVE',is_available:true,minimum_order_quantity:'2.000',
    indicative_unit_price:'3.00',version:'a'.repeat(64)};
  const routes={
    'GET /supplier/catalogue/products':()=>ok([product]),
    'GET /supplier/catalogue/categories':()=>ok([]),
    'GET /supplier/catalogue/availability':()=>ok([record])
  };
  const ui=await mountComponent(t,AvailabilityManagement,props,{fetch:mockRequests(routes,calls)});
  await act(async()=>t.mock.timers.tick(250));
  await ui.click(ui.button('Update availability'));
  const input=ui.container.querySelector('#newMinimumOrderQuantity');
  assert.equal(input.value,'2.000');
  await ui.enter(input,'not a quantity');
  await ui.click(ui.container.querySelector('button[type=submit]'));
  assert.match(ui.container.querySelector('[role=alert]').textContent,/positive MOQ/);
  assert.equal(input.value,'not a quantity');
  assert.equal(calls.filter(call=>call.startsWith('PUT ')).length,0);
});

test('a lost proof upload response locks further uploads until metadata is checked',async t=>{
  const calls=[];
  let metadataReads=0;
  const batch={id:'21',purchase_order_id:'12',po_number:'PO-12',batch_number:1,status:'DISPATCHED'};
  const stored={file_name:'saved-proof.png',mime_type:'image/png',file_size_bytes:'4',uploaded_at:'2026-12-02T09:00:00Z'};
  const routes={
    'GET /supplier/deliveries':()=>ok({items:[],next_cursor:null}),
    'GET /supplier/deliveries/21':()=>ok({batch,items:[],receipts:[],exceptions:[],approvals:[]}),
    'GET /supplier/deliveries/21/proof':()=>++metadataReads===1?new Response(null,{status:404}):ok(stored)
  };
  class LostUpload {
    upload={};
    open(method,url) {
      if(method!=='POST'||url!==apiBase+'/supplier/deliveries/21/proof')refuse('unexpected proof upload');
    }
    setRequestHeader() {}
    send() { calls.push('POST proof');this.onerror();this.onloadend(); }
  }
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'deliveries',initialId:'21',initialType:'DELIVERY'},
    {fetch:mockRequests(routes,calls),XMLHttpRequest:LostUpload});
  const input=ui.container.querySelector('input[type=file]');
  const {File,Event}=input.ownerDocument.defaultView;
  await act(async()=>{
    Object.defineProperty(input,'files',{value:[new File(['data'],'local.png',{type:'image/png'})]});
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  input.form.noValidate=true;
  await ui.click(ui.button('Upload proof'));
  assert.equal(ui.button('Upload proof').disabled,true);
  await ui.click(ui.button('Upload proof'));
  assert.equal(calls.filter(call=>call==='POST proof').length,1);
  await ui.click(ui.button('Check proof status'));
  assert.match(ui.container.textContent,/saved-proof\.png/);
  assert.deepEqual(calls.filter(call=>call.endsWith('proof')),[
    'GET /supplier/deliveries/21/proof','POST proof','GET /supplier/deliveries/21/proof'
  ]);
});
test('dashboard refresh replaces summary totals and recovers an unavailable operational section',async t=>{
  const calls=[];
  let summaries=0;
  let invoices=0;
  const routes={
    'GET /supplier/dashboard':()=>ok({groups:{rfqs:{available:true,rows:[{status:'OPEN',total:String(++summaries*37)}]}}}),
    'GET /supplier/rfqs':()=>ok([]),
    'GET /supplier/purchase-orders':()=>ok([]),
    'GET /supplier/deliveries':()=>ok({items:[],next_cursor:null}),
    'GET /supplier/invoices':()=>++invoices===1?new Response(null,{status:503}):ok({
      items:[{id:'31',invoice_number:'INV-31',invoice_status:'SUBMITTED'}],next_cursor:null
    }),
    'GET /supplier/notifications':()=>ok({items:[],next_page:null})
  };
  const links=[];
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'dashboard',go:(...args)=>links.push(args)},
    {fetch:mockRequests(routes,calls)});
  assert.match(ui.container.textContent,/37/);
  assert.ok(ui.container.querySelector('[role=alert]'));
  await ui.click(ui.button('Refresh operational overview'));
  assert.doesNotMatch(ui.container.textContent,/37/);
  assert.match(ui.container.textContent,/74/);
  assert.equal(ui.container.querySelector('[role=alert]'),null);
  await ui.click(ui.button('INV-31'));
  assert.deepEqual(links,[['Payment Status','31','INVOICE']]);
});

test('uncertain profile refresh preserves the intended draft without overwriting another fresh field',async t=>{
  const calls=[];
  const body={user:{id:'4',full_name:'Original name',phone:'111'},organization:{id:'7',status:'APPROVED'}};
  let reads=0;
  const writes=[];
  const routes={
    'GET /supplier/profile':()=>{
      reads++;
      if(reads===2)return new Response(null,{status:503});
      return ok({...body,user:{...body.user,phone:reads>2?'222':'111'}});
    },
    'PATCH /supplier/profile':request=>{
      const changes=JSON.parse(request.body);
      writes.push(changes);
      if(writes.length===1)throw new Error('Response lost');
      return ok({...body,user:{...body.user,phone:'222',...changes}});
    }
  };
  const ui=await mountComponent(t,SupplierProfile,{...props,onSaved:()=>{}},{fetch:mockRequests(routes,calls)});
  await ui.click(ui.button('Edit Profile'));
  await ui.enter(ui.container.querySelector('input[name=full_name]'),'Changed name');
  await ui.click(ui.button('Save Changes'));
  assert.equal(ui.button('Save Changes').disabled,true);
  await ui.click(ui.button('Retry'));
  assert.equal(ui.container.querySelector('input[name=full_name]').value,'Changed name');
  assert.equal(ui.container.querySelector('input[name=phone]').value,'222');
  assert.equal(writes.length,1);
  await ui.click(ui.button('Save Changes'));
  assert.deepEqual(writes,[{full_name:'Changed name'},{full_name:'Changed name'}]);
  assert.match(ui.container.textContent,/Profile saved/);
});

test('uncertain notification write on a filtered later page rechecks page one without replay',async t=>{
  const calls=[];
  const event={event_type:'RFQ',entity_id:'42',reference:'RFQ-42',event_at:'2026-12-02T09:00:00Z',read_at:null};
  const queries=[];
  let uncertain=false;
  const routes={
    'GET /supplier/notifications':(_request,query)=>{
      const page=Number(query.get('page'));
      queries.push([page,query.get('unread')]);
      return ok({items:uncertain?[]:[event],next_page:page===1&&!uncertain?2:null});
    },
    'PATCH /supplier/notifications/RFQ/42':request=>{
      assert.deepEqual(JSON.parse(request.body),{read:true});
      uncertain=true;
      throw new Error('Response lost');
    }
  };
  const ui=await mountComponent(t,SupplierOperations,{...props,mode:'notifications'},{fetch:mockRequests(routes,calls)});
  const select=ui.container.querySelector('select');
  await act(async()=>{
    select.value='true';
    select.dispatchEvent(new select.ownerDocument.defaultView.Event('change',{bubbles:true}));
  });
  await ui.click(ui.button('Next'));
  await ui.click(ui.button('Mark as read'));
  await ui.click(ui.button('Refresh notifications'));
  assert.deepEqual(queries,[[1,null],[1,'true'],[2,'true'],[1,'true']]);
  assert.equal(calls.filter(key=>key.startsWith('PATCH ')).length,1);
  assert.equal(select.disabled,false);
  assert.match(ui.container.textContent,/No records found/);
});
