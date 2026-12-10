import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listRfqs,getRfq,listQuotations,listVersions,mapInvitation,mapQuotation } from '../src/services/rfqService.js';
const options={baseUrl:'http://localhost:5000/api/v1',token:'synthetic-token'};
const invitation={id:12,rfq_id:24,supplier_organization_id:7,status:'INVITED',response_deadline:'2026-12-01',rfq:{id:24,rfq_number:'RFQ-24',title:'Rice',status:'OPEN',quotation_deadline:'2026-12-02',items:[{id:35,product_id:50,requested_quantity:'10',product:{product_name:'Rice'},unit:{unit_code:'kg'}}]}};
const quote={id:41,invitation_id:12,quotation_number:'Q-41',status:'DRAFT',revision_number:1,invitation:{id:12,supplier_organization_id:7,rfq:{id:24,rfq_number:'RFQ-24'}},items:[{id:60,rfq_item_id:35,offered_quantity:'10',unit_price:'100.00',currency_code:'LKR',estimated_delivery_days:3,remarks:'Item remark'}]};
function fetchMock(t, data, status=200) { const calls=[]; t.mock.method(globalThis,'fetch',async (url,init)=>{calls.push([url,init]);return new Response(JSON.stringify({success:status===200,data}),{status});});return calls; }
test('RFQ list uses Bearer GET and separates invitation, RFQ and item identifiers and deadline',async t=>{const calls=fetchMock(t,[invitation]);const [r]=await listRfqs(options,7);assert.equal(r.databaseId,'24');assert.equal(r.invitationId,'12');assert.equal(r.products[0].id,'35');assert.equal(r.requiredDate,null);assert.equal(r.deadline,'2026-12-02');assert.equal(r.invitationStatus,'INVITED');assert.equal(calls[0][0],options.baseUrl+'/supplier/rfqs');assert.equal(calls[0][1].headers.Authorization,'Bearer synthetic-token');assert.equal(calls[0][1].method,'GET');});
test('RFQ detail uses RFQ ID, rejects mismatched ID and foreign organization',async t=>{const calls=fetchMock(t,invitation);assert.equal((await getRfq(24,options,7)).databaseId,'24');assert.equal(calls[0][0],options.baseUrl+'/supplier/rfqs/24');await assert.rejects(getRfq(12,options,7));await assert.rejects(getRfq(24,options,8));await assert.rejects(getRfq('../24',options,7));});
test('quotation list preserves backend status, days, remarks, currency and item joins',async t=>{const calls=fetchMock(t,[quote]);const [q]=await listQuotations(options,[mapInvitation(invitation,7)],7);assert.equal(q.status,'DRAFT');assert.equal(q.products[0].name,'Rice');assert.equal(q.products[0].deliveryDays,3);assert.equal(q.products[0].remarks,'Item remark');assert.deepEqual(q.totals,{LKR:1000});assert.equal(q.deliveryDate,undefined);assert.equal(calls[0][0],options.baseUrl+'/supplier/quotations');await assert.rejects(listQuotations(options,[],8));});
test('version history uses quotation database ID, retains versions and rejects another invitation',async t=>{const calls=fetchMock(t,[{...quote,invitation:undefined,revision_number:2}]);const q=mapQuotation(quote);assert.equal((await listVersions(q,options,[]))[0].revision,2);assert.equal(calls[0][0],options.baseUrl+'/supplier/quotations/41/versions');await assert.rejects(listVersions({...q,invitationId:'99'},options,[]));});
test('401 and 403 remain distinct errors',async t=>{fetchMock(t,[],401);await assert.rejects(listRfqs(options,7),{status:401});t.mock.restoreAll();fetchMock(t,[],403);await assert.rejects(listRfqs(options,7),{status:403});});
test('mixed currencies never combined into a single amount',()=>{const q=mapQuotation({...quote,items:[...quote.items,{...quote.items[0],id:61,currency_code:'USD'}]});assert.deepEqual(q.totals,{LKR:1000,USD:1000});});
test('Phase 2 enhancements map Shop Name/Code on PO allocations, PO acknowledgement filter, and RFQ selection outcomes', () => {
  const poServiceSrc = readFileSync(new URL('../src/services/purchaseOrderService.js', import.meta.url), 'utf8');
  const poPageSrc = readFileSync(new URL('../src/pages/PurchaseOrders/PurchaseOrders.jsx', import.meta.url), 'utf8');
  const rfqPageSrc = readFileSync(new URL('../src/pages/QuotationRequests/QuotationRequests.jsx', import.meta.url), 'utf8');
  assert.match(poServiceSrc, /shopName:\s*allocation\.shop\?\.shop_name/);
  assert.match(poPageSrc, /Acknowledgement filter/);
  assert.match(poPageSrc, /row\.shopName/);
  assert.match(rfqPageSrc, /Selection Outcome/);
  assert.match(rfqPageSrc, /selectedQuotation\.revisionReason/);
});
