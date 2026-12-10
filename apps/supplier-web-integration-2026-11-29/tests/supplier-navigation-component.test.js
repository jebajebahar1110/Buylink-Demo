import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { act } from 'react';
import { apiBase, loadSupplierComponent, mountComponent } from './support/component-harness.mjs';
import { refuse } from './support/offline-guard.mjs';

const App=await loadSupplierComponent('App.jsx');
const account={id:'4',supplier_organization_id:'7',organization_status:'APPROVED',organization_name:'Fixture supplier'};
const order={id:'12',po_number:'PO-12',supplier_organization_id:'7',status:'ISSUED',items:[]};
const batch={id:'21',purchase_order_id:'12',po_number:'PO-12',delivery_reference:'DEL-21',batch_number:1,status:'DISPATCHED'};
const invoice={id:'31',purchase_order_id:'12',po_number:'PO-12',invoice_number:'INV-31',invoice_status:'SUBMITTED'};
const receipt={id:'41',response_type:'ACKNOWLEDGEMENT',response_status:'ACKNOWLEDGED',responded_at:'2026-12-02T09:00:00Z'};
const event={event_type:'RFQ',entity_id:'51',reference:'RFQ-51',event_at:'2026-12-02T09:00:00Z',read_at:null};
const invitation={
  id:'61',rfq_id:'51',supplier_organization_id:'7',status:'SUBMITTED',response_deadline:'2099-12-02T10:00:00Z',
  rfq:{id:'51',rfq_number:'RFQ-51',title:'Fixture request',status:'OPEN',
    items:[{id:'71',product_id:'81',requested_quantity:'2.000',product:{product_name:'Fixture rice'}}]}
};
const quotation={
  id:'91',quotation_number:'Q-91',invitation_id:'61',invitation,status:'SUBMITTED',is_current:true,revision_number:1,
  items:[{id:'101',rfq_item_id:'71',offered_quantity:'1.500',unit_price:'4.00',currency_code:'LKR'}]
};
const deliveryDetail={batch,items:[],receipts:[],exceptions:[],approvals:[]};
const emptyPage={items:[],next_cursor:null};
const ok=data=>Response.json({success:true,data});

async function openApp(t, overrides={}, expiresAt=Math.floor(Date.now()/1000)+3600) {
  const payload=Buffer.from(JSON.stringify({accountType:'SUPPLIER',sub:'4',supplierOrganizationId:'7',exp:expiresAt})).toString('base64url');
  const token='fixture.'+payload+'.signature';
  const calls=[];
  const routes={
    'GET /supplier/auth/me':()=>ok({user:account}),
    'GET /supplier/dashboard':()=>ok({groups:{}}),
    'GET /supplier/rfqs':()=>ok([invitation]),
    'GET /supplier/rfqs/51':()=>ok(invitation),
    'GET /supplier/quotations':()=>ok([quotation]),
    'GET /supplier/quotations/91/versions':()=>ok([quotation]),
    'GET /supplier/purchase-orders':()=>ok([order]),
    'GET /supplier/purchase-orders/12':()=>ok({...order,acknowledgement:null}),
    'GET /supplier/deliveries':()=>ok({...emptyPage,items:[batch]}),
    'GET /supplier/deliveries/21':()=>ok(deliveryDetail),
    'GET /supplier/deliveries/21/proof':()=>ok({
      file_name:'delivery-21.png',mime_type:'image/png',file_size_bytes:'4',uploaded_at:'2026-12-02T09:00:00Z'
    }),
    'GET /supplier/invoices':()=>ok({...emptyPage,items:[invoice]}),
    'GET /supplier/invoices/31':()=>ok({invoice,items:[]}),
    'GET /supplier/notifications':()=>ok({items:[event],next_page:null}),
    ...overrides
  };
  const ui=await mountComponent(t,App,{},{
    session:{buylink_supplier_token:token},
    fetch:async (url,request)=>{
      if(!url.startsWith(apiBase+'/'))return refuse('unexpected integration URL');
      assert.equal(request.headers.Authorization,'Bearer '+token);
      const resource=url.slice(apiBase.length);
      const key=request.method+' '+resource.split('?')[0];
      const route=routes[key];
      if(!route)return refuse(key);
      calls.push([key,new URL(url).searchParams]);
      return route(request,new URL(url).searchParams);
    }
  });
  return {...ui,calls,token};
}

test('restored Supplier opens the dashboard, targeted RFQ and its submitted quotation',async t=>{
  const ui=await openApp(t);
  assert.equal(ui.calls[0][0],'GET /supplier/auth/me');
  assert.match(ui.container.textContent,/Supplier Dashboard/);
  assert.match(ui.container.textContent,/Fixture supplier/);
  await ui.click(ui.button('RFQ-51'));
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/rfqs/51'));
  assert.match(ui.container.textContent,/Fixture rice/);
  await ui.click(ui.button('Quotations'));
  const quoteRow=[...ui.container.querySelectorAll('tr')].find(row=>row.textContent.includes('Q-91'));
  assert.ok(quoteRow);
  assert.match(quoteRow.textContent,/RFQ-51/);
  await ui.click(quoteRow.querySelector('button'));
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/quotations/91/versions'));
  assert.match(ui.container.textContent,/Quotation Details/);
  assert.match(ui.container.textContent,/Fixture rice/);
});

test('dashboard PO acknowledgement, dispatch history and proof preserve selected identifiers',async t=>{
  let acknowledged=false;
  const ui=await openApp(t,{
    'GET /supplier/purchase-orders/12':()=>ok({...order,acknowledgement:acknowledged?receipt:null}),
    'POST /supplier/purchase-orders/12/acknowledge':request=>{
      assert.equal(request.body,undefined);
      acknowledged=true;
      return ok(receipt);
    }
  });
  await ui.click(ui.button('PO-12'));
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/purchase-orders/12'));
  await ui.click(ui.button('Acknowledge receipt'));
  assert.match(ui.container.textContent,/Receipt acknowledged/);
  assert.deepEqual(ui.calls.slice(-2).map(([key])=>key),[
    'POST /supplier/purchase-orders/12/acknowledge','GET /supplier/purchase-orders/12'
  ]);
  await ui.click(ui.button('Delivery history'));
  const filtered=()=>ui.calls.filter(([key,query])=>key==='GET /supplier/deliveries'&&query.get('search')==='PO-12');
  assert.equal(filtered().length,1);
  await ui.click(ui.button('Record dispatch'));
  assert.match(ui.container.textContent,/Delivery progress/);
  assert.ok(filtered().length>=2);
  await ui.click(ui.button('Delivery history'));
  assert.ok(filtered().length>=3);
  await ui.click(ui.button('Open'));
  assert.match(ui.container.textContent,/delivery-21\.png/);
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/deliveries/21/proof'));
});

test('invoice and notifications use the restored session until the application expiry timer clears it',async t=>{
  const now=new Date('2026-12-02T09:00:00Z');
  t.mock.timers.enable({apis:['Date','setTimeout'],now});
  const ui=await openApp(t,{},Math.floor(now.getTime()/1000)+30);
  await ui.click(ui.button('INV-31'));
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/invoices/31'));
  assert.match(ui.container.textContent,/INV-31/);
  await ui.click(ui.button('Notifications'));
  assert.match(ui.container.textContent,/RFQ-51/);
  assert.equal(sessionStorage.getItem('buylink_supplier_token'),ui.token);
  await act(async()=>t.mock.timers.tick(30000));
  assert.match(ui.container.textContent,/Session expired\. Please sign in again/);
  assert.ok(ui.container.querySelector('input[type=password]'));
  assert.doesNotMatch(ui.container.textContent,/RFQ-51|INV-31|Supplier Dashboard/);
  assert.equal(sessionStorage.getItem('buylink_supplier_token'),null);
});
test('browser Back, Forward and reload preserve a selected Supplier record',async t=>{
  const ui=await openApp(t);
  const {history}=ui.container.ownerDocument.defaultView;
  const move=direction=>act(async()=>{
    const window=ui.container.ownerDocument.defaultView;
    const changed=new Promise(resolve=>window.addEventListener('popstate',resolve,{once:true}));
    history[direction]();
    await changed;
  });
  await ui.click(ui.button('INV-31'));
  assert.match(ui.container.textContent,/Back/);
  await move('back');
  assert.match(ui.container.textContent,/Supplier Dashboard/);
  await move('forward');
  assert.doesNotMatch(ui.container.textContent,/Supplier Dashboard/);
  assert.match(ui.container.textContent,/INV-31/);
  await ui.remount();
  assert.doesNotMatch(ui.container.textContent,/Supplier Dashboard/);
  assert.match(ui.container.textContent,/INV-31/);
  assert.equal(ui.calls.filter(([key])=>key==='GET /supplier/auth/me').length,2);
  assert.equal(ui.calls.filter(([key])=>key==='GET /supplier/invoices/31').length,3);
});

test('RFQ dashboard link resolves its ID even when the destination list no longer contains it',async t=>{
  let lists=0;
  const ui=await openApp(t,{'GET /supplier/rfqs':()=>ok(++lists===1?[invitation]:[])});
  await ui.click(ui.button('RFQ-51'));
  assert.ok(ui.calls.some(([key])=>key==='GET /supplier/rfqs/51'));
  assert.match(ui.container.textContent,/Fixture rice/);
});

test('applied delivery filters and cursor survive a reload of the list',async t=>{
  const ui=await openApp(t,{'GET /supplier/deliveries':(_request,query)=>ok({
    items:[batch],next_cursor:query.has('before')?null:'21'
  })});
  await ui.click(ui.button('Delivery Management'));
  await ui.enter(ui.container.querySelector('input[type=search]'),'PO-12');
  await ui.click(ui.button('Apply filters'));
  await ui.click(ui.button('Next'));
  await ui.remount();
  const [,query]=ui.calls.findLast(([key])=>key==='GET /supplier/deliveries');
  assert.equal(query.get('search'),'PO-12');
  assert.equal(query.get('before'),'21');
  assert.equal(ui.container.querySelector('input[type=search]').value,'PO-12');
  assert.equal(ui.button('Previous').disabled,false);
});
test('an RFQ shortcut remains readable after quotation list failure and cannot start a write',async t=>{
  const ui=await openApp(t,{'GET /supplier/quotations':()=>new Response(null,{status:503})});
  await ui.click(ui.button('RFQ-51'));
  assert.match(ui.container.textContent,/Fixture rice/);
  assert.match(ui.container.querySelector('[role=alert]').textContent,/Unable to load Supplier API data/);
  assert.ok(![...ui.container.querySelectorAll('button')].some(button=>button.textContent.trim()==='Create Quotation'));
});
test('dashboard 401 clears protected content while an unrelated section request is pending',async t=>{
  let finish;
  let slowSignal;
  const slow=new Promise(resolve=>{finish=resolve;});
  const ui=await openApp(t,{
    'GET /supplier/rfqs':()=>new Response(null,{status:401}),
    'GET /supplier/invoices':request=>{slowSignal=request.signal;return slow;}
  });
  assert.ok(slowSignal?.aborted);
  assert.ok(ui.container.querySelector('input[type=password]'));
  assert.doesNotMatch(ui.container.textContent,/Supplier Dashboard|INV-31/);
  assert.equal(sessionStorage.getItem('buylink_supplier_token'),null);
  await act(async()=>finish(ok({items:[invoice],next_cursor:null})));
  assert.doesNotMatch(ui.container.textContent,/INV-31/);
});
