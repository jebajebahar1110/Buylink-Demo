import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createQuotationDraft, previewQuotationItems, quotationLineTotal} from '../src/services/quotationDraft.js';
import {buildDraftPayload, saveQuotationDraft, submitQuotation, createQuotationWriter, restoreQuotationDraft} from '../src/services/quotationWrite.js';
import {listQuotations,listVersions} from '../src/services/rfqService.js';
const options={baseUrl:'https://example.invalid/api/v1',token:'test-only'};
const request={id:'RFQ-24',databaseId:'24',invitationId:'12',products:[{id:'35',quantity:'10',name:'Rice'},{id:'36',quantity:'20',name:'Sugar'}]};
const draft=()=>({...createQuotationDraft(request.products),prices:{35:'0',36:'2.50'},offeredQuantities:{35:'5',36:'10'},deliveryDays:{36:'3'},itemRemarks:{36:'Separate'}});
const version='a'.repeat(64);
const row=(status='DRAFT',extra={})=>({id:41,quotation_number:'Q-41',invitation_id:12,status,is_current:true,revision_number:1,draft_version:status==='DRAFT'?version:undefined,valid_until:null,items:[{id:61,rfq_item_id:35,offered_quantity:'5',unit_price:'0.00',currency_code:'LKR',estimated_delivery_days:null,remarks:null},{id:62,rfq_item_id:36,offered_quantity:'10.000',unit_price:'2.50',currency_code:'LKR',estimated_delivery_days:3,remarks:'Separate'}],...extra});
const scoped=(status='DRAFT',extra={})=>row(status,{invitation:{id:12,supplier_organization_id:7,rfq:{id:24,rfq_number:'RFQ-24'}},...extra});
function mock(t,steps){const calls=[];t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push({url,init});const next=steps.shift();assert.ok(next,'Unexpected network call');if(next instanceof Error)throw next;if(typeof next==='function')return next();const [status,data]=next;return new Response(JSON.stringify({success:status<300,data}),{status});});return calls;}
const args=()=>({request,draft:draft(),options,organizationId:7,submit:true});
test('zero unit price and total; reject empty, negative, NaN and infinite prices',()=>{const d=draft();assert.equal(previewQuotationItems(request.products,d)[0].unit_price,0);assert.equal(quotationLineTotal(d,'35'),0);assert.equal(request.products.reduce((n,p)=>n+quotationLineTotal(d,p.id),0),25);for(const invalid of ['',-1,'NaN','Infinity',null]){d.prices[35]=invalid;assert.throws(()=>buildDraftPayload(request,d),/price/);}});
test('payload uses invitation ID and complete lines; optional date omitted; no top-level remarks or delivery date',()=>{const d=draft();assert.deepEqual(buildDraftPayload(request,d),{invitation_id:'12',items:[{rfq_item_id:'35',offered_quantity:'5.000',unit_price:'0.00',estimated_delivery_days:null},{rfq_item_id:'36',offered_quantity:'10.000',unit_price:'2.50',estimated_delivery_days:3,remarks:'Separate'}]});d.validUntil='2026-12-05';assert.equal(buildDraftPayload(request,d).valid_until,'2026-12-05');d.validUntil='2026-02-30';assert.throws(()=>buildDraftPayload(request,d));});
test('reject duplicate item IDs and excess quantities before HTTP',async t=>{const calls=mock(t,[]);const d=draft();d.offeredQuantities[35]='11';await assert.rejects(saveQuotationDraft(request,d,options));await assert.rejects(saveQuotationDraft({...request,products:[request.products[0],request.products[0]]},draft(),options));assert.equal(calls.length,0);});
test('draft POST uses Bearer header and validates response ID and status',async t=>{const calls=mock(t,[[201,row()]]);const writer=createQuotationWriter();const q=await writer.run({...args(),submit:false});assert.equal(q.databaseId,'41');assert.equal(writer.saved.databaseId,'41');assert.equal(calls[0].url,options.baseUrl+'/supplier/quotations');assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.headers.Authorization,'Bearer test-only');assert.deepEqual(JSON.parse(calls[0].init.body),buildDraftPayload(request,draft()));});
test('separate submission POST uses saved ID and version, confirms submitted state',async t=>{const calls=mock(t,[[201,row()],[200,row('SUBMITTED')]]);const writer=createQuotationWriter();await writer.run({...args(),submit:false});const result=await writer.run(args());assert.equal(result.status,'SUBMITTED');assert.equal(calls.length,2);assert.equal(calls[1].url,options.baseUrl+'/supplier/quotations/41/submit');assert.equal(calls[1].init.method,'POST');assert.deepEqual(JSON.parse(calls[1].init.body),{draft_version:version});assert.equal(calls[1].init.headers['Content-Type'],'application/json');});
test('failed submit retains draft; retry checks current status and submits same ID without saving again',async t=>{const calls=mock(t,[[201,row()],[409,null],[200,[scoped()]],[200,row('SUBMITTED')]]);const writer=createQuotationWriter();await assert.rejects(writer.run(args()),{status:409});assert.equal(writer.saved.databaseId,'41');assert.equal(writer.saved.status,'DRAFT');assert.equal((await writer.run(args())).status,'SUBMITTED');assert.deepEqual(calls.map(c=>c.init.method),['POST','POST','GET','POST']);assert.equal(calls[3].url,calls[1].url);});
test('lost submit response reconciles already submitted status without duplicate POST',async t=>{const calls=mock(t,[[201,row()],new Error('network'),[200,[scoped('SUBMITTED')]]]);const writer=createQuotationWriter();await assert.rejects(writer.run(args()));assert.equal((await writer.run(args())).status,'SUBMITTED');assert.equal(calls.length,3);assert.equal(calls[2].init.method,'GET');});
test('duplicate click while save is pending is rejected before another request',async t=>{let resolve;const calls=mock(t,[()=>new Promise(r=>resolve=r),[200,row('SUBMITTED')]]);const writer=createQuotationWriter();const first=writer.run(args());await assert.rejects(writer.run(args()),/already in progress/);assert.equal(calls.length,1);resolve(new Response(JSON.stringify({success:true,data:row()}),{status:201}));await first;assert.equal(calls.length,2);});
test('malformed or mismatched save cannot trigger submit; failed write never reports success',async t=>{const calls=mock(t,[[201,row('DRAFT',{invitation_id:99})],[201,row('DRAFT',{id:null})],[201,row('DRAFT',{items:[]})],[201,row('DRAFT',{items:row().items.map(p=>({...p,unit_price:99}))})]]);for(let i=0;i<4;i++){const w=createQuotationWriter();await assert.rejects(w.run(args()));assert.equal(w.saved,null);}assert.equal(calls.length,4);assert.ok(calls.every(c=>!c.url.endsWith('/submit')));});
test('submit rejects wrong ID and wrong status; 401/403 preserved',async t=>{const calls=mock(t,[[200,row('SUBMITTED',{id:42})],[200,row('DRAFT')],[401,null],[403,null]]);const saved={databaseId:'41',invitationId:'12',status:'DRAFT',current:true,version};await assert.rejects(submitQuotation(request,saved,options));await assert.rejects(submitQuotation(request,saved,options));await assert.rejects(submitQuotation(request,saved,options),{status:401});await assert.rejects(submitQuotation(request,saved,options),{status:403});assert.equal(calls.length,4);});
test('retry refuses a changed draft or a different current quotation',async t=>{const changed=scoped('DRAFT',{items:row().items.map(p=>({...p,unit_price:99}))});const calls=mock(t,[[201,row()],[409,null],[200,[changed]],[200,[scoped('DRAFT',{id:42})]]]);const writer=createQuotationWriter();await assert.rejects(writer.run(args()));await assert.rejects(writer.run(args()),/changed/);await assert.rejects(writer.run(args()),/Cannot confirm/);assert.equal(calls.length,4);});
test('existing quotation list and version history read mapping unchanged; resume current draft',async t=>{const calls=mock(t,[[200,[scoped()]],[200,[row()]]]);const [q]=await listQuotations(options,[request],7);assert.deepEqual(q.totals,{LKR:25});assert.deepEqual(buildDraftPayload(request,restoreQuotationDraft(request,q)),buildDraftPayload(request,draft()));const [v]=await listVersions(q,options,[request]);assert.equal(v.databaseId,'41');assert.equal(calls[1].url,options.baseUrl+'/supplier/quotations/41/versions');});
test('existing review uses writer handlers, optional validity, zero-price input and no revision endpoint',()=>{const s=readFileSync(new URL('../src/pages/QuotationRequests/QuotationRequests.jsx',import.meta.url),'utf8');assert.match(s,/onClick=\{\(\) => writeQuotation\(false\)\}/);assert.match(s,/onClick=\{\(\) => writeQuotation\(true\)\}/);assert.match(s,/min="0"\s+step="0.01"/);assert.doesNotMatch(s,/type="date"\s+required|draft\.deliveryDate|draft\.remarks/);assert.doesNotMatch(readFileSync(new URL('../src/services/quotationWrite.js',import.meta.url),'utf8'),/\/revise/);});
test('completed submission cannot be repeated by stale form action',async t=>{const calls=mock(t,[[201,row()],[200,row('SUBMITTED')]]);const writer=createQuotationWriter();await writer.run(args());await assert.rejects(writer.run(args()),/already submitted/);assert.equal(calls.length,2);});
test('cancelled form does not issue submission after draft save',async t=>{const controller=new AbortController();const calls=mock(t,[[201,row()]]);const writer=createQuotationWriter();await assert.rejects(writer.run({...args(),options:{...options,signal:controller.signal},onSaved:()=>controller.abort()}),/cancelled/);assert.equal(writer.saved.databaseId,'41');assert.equal(calls.length,1);});
import {isQuotationWindowOpen} from '../src/services/rfqService.js';

test('quotation eligibility uses the invitation deadline and fails closed at the boundary',()=>{
  const time=Date.parse('2026-12-02T10:00:00Z');
  const invitation={status:'OPEN',responseDeadline:'2026-12-02T10:00:00Z'};
  assert.equal(isQuotationWindowOpen(invitation,time-1),true);
  assert.equal(isQuotationWindowOpen(invitation,time),false);
  assert.equal(isQuotationWindowOpen({...invitation,status:'CLOSED'},time-1),false);
  assert.equal(isQuotationWindowOpen({...invitation,responseDeadline:null},time-1),false);
});

test('stale eligibility blocks writes but does not block reconciliation of an already submitted quote',async t=>{
  const calls=mock(t,[[201,row()],new Error('connection lost'),[200,[scoped('SUBMITTED')]]]);
  const writer=createQuotationWriter();
  const closed=()=>{ throw new Error('RFQ closed'); };
  await assert.rejects(writer.run({...args(),beforeWrite:closed}),/RFQ closed/);
  assert.equal(calls.length,0);
  await assert.rejects(writer.run(args()));
  assert.equal((await writer.run({...args(),beforeWrite:closed})).status,'SUBMITTED');
  assert.deepEqual(calls.map(x=>x.init.method),['POST','POST','GET']);
});

test('uncertain draft creation cannot issue a second write before reload',async t=>{
  const calls=mock(t,[new Error('connection lost')]);
  const writer=createQuotationWriter();
  await assert.rejects(writer.run(args()));
  assert.equal(writer.reloadRequired,true);
  await assert.rejects(writer.run(args()),/Reload quotations/);
  assert.equal(calls.length,1);
});
test('expiry between draft save and submit preserves the saved draft and suppresses the POST', async t => {
  const calls = mock(t, [[201,row()]]);
  const writer = createQuotationWriter();
  const deadline = Date.parse('2026-12-02T10:00:00Z');
  const invitation = { ...request,status:'OPEN',responseDeadline:new Date(deadline).toISOString() };
  let now = deadline - 1;
  let saved;
  await assert.rejects(writer.run({
    ...args(), request:invitation,
    beforeWrite:() => {
      if (!isQuotationWindowOpen(invitation,now)) throw new Error('Invitation expired');
    },
    onSaved:quote => { saved=quote; now=deadline; }
  }), /Invitation expired/);
  assert.equal(writer.saved,saved);
  assert.equal(writer.saved.databaseId,'41');
  assert.equal(writer.saved.status,'DRAFT');
  assert.equal(writer.attempted,false);
  assert.deepEqual(calls.map(call=>[call.init.method,call.url]),[['POST',options.baseUrl+'/supplier/quotations']]);
});
