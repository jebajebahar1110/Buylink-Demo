import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { prepareProfilePatch, readSupplierProfile, saveSupplierProfile, confirmSupplierProfileUpdate } from '../src/services/profileService.js';

const user = { full_name: 'Existing', email: 'fixture@example.invalid', phone: '+94 (123)' };
const options = { baseUrl: 'http://localhost:5000/api/v1', token: 'test-fixture' };

test('constructs only changed personal fields and preserves supported phone punctuation', () => {
  assert.deepEqual(prepareProfilePatch({ full_name: ' Existing ', phone: user.phone }, user), { body: {} });
  assert.deepEqual(prepareProfilePatch({ full_name: ' Updated ', phone: ' +94 (456) ' }, user),
    { body: { full_name: 'Updated', phone: '+94 (456)' } });
  assert.deepEqual(prepareProfilePatch({ full_name: user.full_name, phone: ' ' }, user), { body: { phone: null } });
});

test('validates blank and overlength personal fields', () => {
  assert.equal(prepareProfilePatch({ full_name: ' ', phone: '' }, user).error, 'invalidName');
  assert.equal(prepareProfilePatch({ full_name: 'x'.repeat(151), phone: '' }, user).error, 'invalidName');
  assert.equal(prepareProfilePatch({ full_name: 'Valid', phone: 'x'.repeat(21) }, user).error, 'invalidPhone');
});

test('uses the authenticated GET and PATCH and distinguishes failed responses', async t => {
  const projection = { user, organization: { id: '10', organization_name: 'Fixture' } };
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(url, options.baseUrl + '/supplier/profile');
    assert.equal(request.headers.Authorization, 'Bearer ' + options.token);
    if (request.method === 'GET') return Response.json({ success: true, data: projection });
    assert.equal(request.method, 'PATCH');
    const body = JSON.parse(request.body);
    if (body.full_name === 'Denied') return Response.json({ success: false }, { status: 403 });
    if (body.full_name === 'Expired') return Response.json({ success: false }, { status: 401 });
    return Response.json({ success: true, data: { ...projection, user: { ...user, ...body } } });
  });
  assert.deepEqual(await readSupplierProfile(options), projection);
  assert.equal((await saveSupplierProfile({ full_name: 'Saved' }, options)).user.full_name, 'Saved');
  await assert.rejects(saveSupplierProfile({ full_name: 'Denied' }, options), { status: 403 });
  await assert.rejects(saveSupplierProfile({ full_name: 'Expired' }, options), { status: 401 });
});

test('profile screen renders separate sections with only the two approved inputs', () => {
  const screen = readFileSync(new URL('../src/pages/SupplierProfile/SupplierProfile.jsx', import.meta.url), 'utf8');
  assert.match(screen, /Account details/);
  assert.match(screen, /Company details/);
  assert.match(screen, /Account Name/);
  assert.match(screen, /Personal Phone/);
  assert.deepEqual([...screen.matchAll(/<input name="([^"]+)"/g)].map(match => match[1]), ['full_name', 'phone']);
  assert.match(screen, /value\(t.loginEmail, user.email\)/);
  assert.match(screen, /value\(t.companyEmail, org.email\)/);
  assert.doesNotMatch(screen, /value\([^,]+,\s*(org|user)\.id\)/);
});

const baseline = {user:{...user,id:'2'},organization:{id:'10',status:'APPROVED'}};
const projection = data => Response.json({success:true,data});

test('uncertain profile save verifies persisted fields with a GET and never repeats PATCH', async t => {
  const latest={...baseline,user:{...baseline.user,phone:null}};
  const fetch=t.mock.method(globalThis,'fetch',async (_url,request)=>{
    if(request.method==='PATCH')throw new Error('Response lost');
    return projection(latest);
  });
  assert.deepEqual(await confirmSupplierProfileUpdate({phone:null},baseline,options),{profile:latest,confirmed:true});
  assert.deepEqual(fetch.mock.calls.map(call=>call.arguments[1].method),['PATCH','GET']);
});

test('profile save rejects mismatched identity and never confirms stale fields', async t => {
  const other={...baseline,user:{...baseline.user,id:'3',full_name:'New'}};
  const replies=[projection(other),projection(baseline),projection(other),projection(other)];
  const fetch=t.mock.method(globalThis,'fetch',async()=>replies.shift());
  const result=await confirmSupplierProfileUpdate({full_name:'New'},baseline,options);
  assert.deepEqual(result,{profile:baseline,confirmed:false});
  await assert.rejects(confirmSupplierProfileUpdate({full_name:'New'},baseline,options),{refreshRequired:true});
  assert.equal(fetch.mock.callCount(),4);
});

test('profile validation and authorization errors do not trigger reconciliation', async t => {
  const statuses=[400,401,403];
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:statuses.shift()}));
  for(const status of [400,401,403]){
    await assert.rejects(confirmSupplierProfileUpdate({full_name:'New'},baseline,options),{status});
  }
  assert.deepEqual(fetch.mock.calls.map(call=>call.arguments[1].method),['PATCH','PATCH','PATCH']);
});
test('session replacement aborts an old PATCH before read-back or publication', async t => {
  const controller=new AbortController();
  let finish;
  const response=new Promise(resolve=>{finish=resolve;});
  const fetch=t.mock.method(globalThis,'fetch',async (_url,request)=>{
    assert.equal(request.method,'PATCH');
    assert.equal(request.signal,controller.signal);
    return response;
  });
  const pending=confirmSupplierProfileUpdate({full_name:'New'},baseline,{...options,signal:controller.signal});
  assert.equal(fetch.mock.callCount(),1);
  controller.abort();
  finish(projection(baseline));
  await assert.rejects(pending,/cancelled/);
  assert.equal(fetch.mock.callCount(),1);
  const screen=readFileSync(new URL('../src/pages/SupplierProfile/SupplierProfile.jsx',import.meta.url),'utf8');
  assert.match(screen,/<SupplierProfilePanel key=\{props\.token\}/);
  assert.match(screen,/saveRequest\.current\?\.abort\(\)/);
  assert.match(screen,/await confirmSupplierProfileUpdate[^\n]*\n\s*if \(request\.signal\.aborted\) return;\s*setProfile\(result\);\s*onSaved\(token, result\.user\)/);
});
