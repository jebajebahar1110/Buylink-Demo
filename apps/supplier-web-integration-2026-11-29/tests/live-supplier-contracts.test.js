
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listPurchaseOrders, recordDispatch, getDispatchHistory, dispatchLimit } from '../src/services/purchaseOrderService.js';
import { saveQuotationRevision } from '../src/services/quotationRevision.js';
import { createQuotationDraft } from '../src/services/quotationDraft.js';

const options = { baseUrl: 'http://localhost:5000/api/v1' };
const row = {
  id: 1, supplier_organization_id: 7, status: 'ISSUED', po_number: 'PO-1',
  items: [{ id: 2, product_id: 4, allocations: [
    { id: 5, shop_id: 8, allocated_quantity: '2.000', status: 'ACTIVE' },
    { id: 6, shop_id: 9, allocated_quantity: '1.000', status: 'ACTIVE' },
  ] }],
};
const ok = data => new Response(JSON.stringify({ success: true, data }), { status: 200 });

test('purchase order reads reject foreign and non-issued responses', async t => {
  let result = row;
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, options.baseUrl + '/supplier/purchase-orders');
    return ok([result]);
  });
  assert.equal((await listPurchaseOrders(options, 7))[0].allocations.length, 2);
  result = { ...row, supplier_organization_id: 9 };
  await assert.rejects(listPurchaseOrders(options, 7), /scope or status/);
  result = { ...row, status: 'DRAFT' };
  await assert.rejects(listPurchaseOrders(options, 7), /scope or status/);
});

test('dispatch submits only selected PO allocations and checks the saved batch', async t => {
  const order = { id: '1', status: 'ISSUED', allocations: [{ id: '5', quantity: '2.000' }, { id: '6', quantity: '1.000' }] };
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, options.baseUrl + '/supplier/purchase-orders/1/delivery-batches');
    assert.equal(init.method, 'POST');
    const expected = [{ po_allocation_id: '5', quantity_dispatched: '1.500' }, { po_allocation_id: '6', quantity_dispatched: '1' }];
    assert.deepEqual(JSON.parse(init.body), { batch_number: 1, items: expected });
    return ok({ batch: { id: 10, batch_number: 1 }, items: expected });
  });
  await assert.rejects(recordDispatch(order, 1, { 5: '3' }, options), { status: 400 });
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await recordDispatch(order, 1, { 5: '1.500', 6: '1' }, options)).batch.id, 10);
});

const dispatchOrder = { id:'1', number:'PO-1', status:'ISSUED', allocations:[{id:'5', quantity:'2.000'},{id:'6', quantity:'1.000'}] };
const firstBatch = {
  batch:{ id:'10', purchase_order_id:'1', batch_number:1, status:'DISPATCHED' },
  items:[{ id:'20', po_allocation_id:'5', quantity_dispatched:'1.500' }],
  receipts:[{ delivery_batch_item_id:'20', quantity_accepted:'1.250' }]
};

test('delivery history follows cursors and reads only exact PO matches with bearer auth', async t => {
  const fetch=t.mock.method(globalThis,'fetch',async (url, init)=>{
    assert.equal(init.headers.Authorization,'Bearer fixture');
    const request = new URL(url);
    if(request.pathname.endsWith('/10')) return ok(firstBatch);
    assert.ok(request.pathname.endsWith('/supplier/deliveries'));
    assert.equal(request.searchParams.get('search'),'PO-1');
    return request.searchParams.get('before')==='11'
      ? ok({items:[firstBatch.batch],next_cursor:null})
      : ok({items:[{id:'11',purchase_order_id:'110'}],next_cursor:'11'});
  });
  assert.deepEqual(await getDispatchHistory(dispatchOrder,{...options,token:'fixture'}),[firstBatch]);
  assert.equal(fetch.mock.callCount(),3);
});

test('partial batch limits follow accepted quantities and reject ineligible or closed allocations', async t => {
  const [first, second] = dispatchOrder.allocations;
  assert.equal(dispatchLimit(first,1,[firstBatch]),'0.000');
  assert.equal(dispatchLimit(first,2,[firstBatch]),'0.750');
  assert.equal(dispatchLimit(first,2,[{...firstBatch,receipts:[]}]),'0.500');
  assert.equal(dispatchLimit(second,1,[firstBatch]),'1.000');
  assert.equal(dispatchLimit(second,2,[firstBatch]),'0.000');
  assert.equal(dispatchLimit(first,2,[firstBatch,{batch:{batch_number:2,status:'CLOSED'},items:[],receipts:[]}]),'0.000');
  const fetch=t.mock.method(globalThis,'fetch',async (_url, init)=>{
    const payload=JSON.parse(init.body);
    assert.deepEqual(payload,{batch_number:2,items:[{po_allocation_id:'5',quantity_dispatched:'0.750'}]});
    return ok({batch:{id:'11',batch_number:2},items:payload.items});
  });
  await assert.rejects(recordDispatch(dispatchOrder,2,{5:'0.751'},options,[firstBatch]),{status:400});
  assert.equal(fetch.mock.callCount(),0);
  await recordDispatch(dispatchOrder,2,{5:'0.750'},options,[firstBatch]);
});

test('delivery history preserves denial and rejects foreign detail responses', async t => {
  const replies=[new Response(null,{status:403}),ok({items:[firstBatch.batch]}),ok({
    ...firstBatch,batch:{...firstBatch.batch,purchase_order_id:'2'}
  })];
  t.mock.method(globalThis,'fetch',async()=>replies.shift());
  await assert.rejects(getDispatchHistory(dispatchOrder,options),{status:403});
  await assert.rejects(getDispatchHistory(dispatchOrder,options),/Invalid delivery details/);
});

test('quotation revision uses its own endpoint and returns the new draft ID', async t => {
  const request = { invitationId: '12', products: [{ id: '35', quantity: '10' }] };
  const original = { databaseId: '41', invitationId: '12', current: true, status: 'SUBMITTED', revision: 1 };
  const draft = createQuotationDraft(request.products);
  draft.prices['35'] = '10.50';
  draft.offeredQuantities['35'] = '5';
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, options.baseUrl + '/supplier/quotations/41/revise');
    assert.equal(init.method, 'POST');
    const payload = JSON.parse(init.body);
    assert.deepEqual(payload, { revision_reason: 'Updated offer', items: [
      { rfq_item_id: '35', offered_quantity: '5.000', unit_price: '10.50', estimated_delivery_days: null }
    ] });
    return ok({ id: 42, invitation_id: 12, status: 'DRAFT', is_current: false, revision_number: 2, draft_version: 'a'.repeat(64),
      revision_reason: 'Updated offer', items: [{ id: 50, ...payload.items[0], currency_code: 'LKR' }] });
  });
  assert.equal((await saveQuotationRevision(request, draft, original, 'Updated offer', options)).databaseId, '42');
});


test('supplier PO detail validates ownership and acknowledgement requires an explicit server response', async t => {
  const { getPurchaseOrder, acknowledgePurchaseOrder } = await import('../src/services/purchaseOrderService.js');
  const rows = { id: 42, status: 'ISSUED', supplier_organization_id: 7, items: [] };
  const receipt = { id: 13, response_type: 'ACKNOWLEDGEMENT', response_status: 'ACKNOWLEDGED',
    responded_at: '2026-11-29T12:00:00.000Z' };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([url, init]);
    if (url.endsWith('/acknowledge')) return ok(receipt);
    return ok({ ...rows, acknowledgement: receipt });
  });
  const detail = await getPurchaseOrder(42, options, 7);
  assert.deepEqual(detail.acknowledgement, receipt);
  await assert.rejects(getPurchaseOrder(42, options, 8), /scope/);
  assert.deepEqual(await acknowledgePurchaseOrder(42, options), receipt);
  assert.equal(calls[0][0], options.baseUrl + '/supplier/purchase-orders/42');
  assert.equal(calls[2][0], options.baseUrl + '/supplier/purchase-orders/42/acknowledge');
  assert.equal(calls[2][1].method, 'POST');
  assert.equal(calls[2][1].body, undefined);
});
test('PO acknowledgement reads back authoritative detail after a lost response without repeating the POST', async t => {
  const {acknowledgeAndRefreshPurchaseOrder}=await import('../src/services/purchaseOrderService.js');
  const receipt={id:'51',response_type:'ACKNOWLEDGEMENT',response_status:'ACKNOWLEDGED',responded_at:'2026-11-29T12:00:00Z'};
  const fetch=t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.headers.Authorization,'Bearer fixture');
    if(init.method==='POST')throw new Error('Response lost');
    assert.ok(url.endsWith('/supplier/purchase-orders/1'));
    return ok({...row,acknowledgement:receipt});
  });
  const result=await acknowledgeAndRefreshPurchaseOrder('1',{...options,token:'fixture'},7);
  assert.deepEqual(result.order.acknowledgement,receipt);
  assert.equal(result.receipt,null);
  assert.deepEqual(result.order.allocations.map(({shopId,quantity})=>[shopId,quantity]),[['8','2.000'],['9','1.000']]);
  assert.deepEqual(fetch.mock.calls.map(call=>call.arguments[1].method),['POST','GET']);
});

test('PO acknowledgement distinguishes access denial and refresh failure from confirmed read-back', async t => {
  const {acknowledgeAndRefreshPurchaseOrder}=await import('../src/services/purchaseOrderService.js');
  const receipt={id:'51',response_type:'ACKNOWLEDGEMENT',response_status:'ACKNOWLEDGED',responded_at:'2026-11-29T12:00:00Z'};
  const replies=[new Response(null,{status:403}),ok(receipt),new Response(null,{status:503}),
    ok({...receipt,responded_at:'invalid'}),ok({...row,acknowledgement:null})];
  const fetch=t.mock.method(globalThis,'fetch',async()=>replies.shift());
  await assert.rejects(acknowledgeAndRefreshPurchaseOrder('1',options,7),{status:403});
  assert.equal(fetch.mock.callCount(),1);
  const stale=await acknowledgeAndRefreshPurchaseOrder('1',options,7);
  assert.deepEqual(stale.receipt,receipt);
  assert.equal(stale.order,null);
  assert.equal(stale.refreshError.status,503);
  const unconfirmed=await acknowledgeAndRefreshPurchaseOrder('1',options,7);
  assert.equal(unconfirmed.receipt,null);
  assert.equal(unconfirmed.order.acknowledgement,null);
});
test('an issued PO deep link has a scoped detail fallback when the list does not contain it', async t => {
  const {readFile}=await import('node:fs/promises');
  const {getPurchaseOrder}=await import('../src/services/purchaseOrderService.js');
  const screen=await readFile(new URL('../src/pages/PurchaseOrders/PurchaseOrders.jsx',import.meta.url),'utf8');
  assert.match(screen,/orders\.find\(row=>row\.id===String\(initialOrderId\)\)\?\?\{id:String\(initialOrderId\)\}/);
  assert.match(screen,/rows\.some\(row => row\.id === detail\.id\)[\s\S]*?\[\.\.\.rows,latest\]/);
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    assert.ok(url.endsWith('/supplier/purchase-orders/1'));
    assert.equal(request.headers.Authorization,'Bearer fixture');
    return ok(row);
  });
  assert.equal((await getPurchaseOrder('1',{...options,token:'fixture'},7)).id,'1');
});
test('dispatch history after a lost POST response prevents dispatching the saved allocation again', async t => {
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,request)=>{
    const path=new URL(url).pathname;
    calls.push([request.method,path]);
    if(request.method==='POST')throw new Error('Response lost after recording');
    if(path.endsWith('/deliveries/10'))return ok(firstBatch);
    assert.ok(path.endsWith('/deliveries'));
    return ok({items:[firstBatch.batch],next_cursor:null});
  });
  const quantities={5:'1.500'};
  await assert.rejects(recordDispatch(dispatchOrder,1,quantities,options,[]),/Unable to reach/);
  const history=await getDispatchHistory(dispatchOrder,options);
  assert.equal(dispatchLimit(dispatchOrder.allocations[0],1,history),'0.000');
  await assert.rejects(recordDispatch(dispatchOrder,1,quantities,options,history),{status:400});
  assert.deepEqual(calls,[
    ['POST','/api/v1/supplier/purchase-orders/1/delivery-batches'],
    ['GET','/api/v1/supplier/deliveries'],
    ['GET','/api/v1/supplier/deliveries/10']
  ]);
});
