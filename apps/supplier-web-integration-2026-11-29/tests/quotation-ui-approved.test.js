import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createQuotationDraft, previewQuotationItems, quotationLineTotal } from '../src/services/quotationDraft.js';
const products = [{ id:'35', quantity:'10.500' }, { id:'36', quantity:'20' }];
function draft() {
  return { ...createQuotationDraft(products), prices:{35:'25.50',36:'100'}, offeredQuantities:{35:'4.5',36:'20'}, deliveryDays:{35:'3'}, itemRemarks:{35:'Deliver separately',36:'Second item'} };
}
test('defaults to requested quantities, with independent optional item fields', () => {
  const d = createQuotationDraft(products);
  assert.deepEqual(d.offeredQuantities, {35:'10.500',36:'20'});
  assert.deepEqual(d.deliveryDays, {}); assert.deepEqual(d.itemRemarks, {});
  assert.equal('deliveryDate' in d, false); assert.equal('remarks' in d, false);
});
test('review maps real RFQ item IDs, offered quantities, days and remarks independently', () => {
  assert.deepEqual(previewQuotationItems(products,draft()), [
    {rfq_item_id:'35',offered_quantity:4.5,unit_price:25.5,estimated_delivery_days:3,remarks:'Deliver separately'},
    {rfq_item_id:'36',offered_quantity:20,unit_price:100,estimated_delivery_days:null,remarks:'Second item'}
  ]);
});
test('blank optional delivery days map to null; blank remarks omitted without dropping other items', () => {
  const d=draft(); d.deliveryDays[35]=''; d.itemRemarks[35]='';
  const items=previewQuotationItems(products,d);
  assert.equal(items[0].estimated_delivery_days,null); assert.equal('remarks' in items[0],false); assert.equal(items[1].remarks,'Second item');
});
test('offered quantity accepts positive fractional and exact requested values; rejects invalid or excess quantities', () => {
  for(const invalid of ['',0,-1,'10.501','NaN','Infinity',null]) {
    const d=draft(); d.offeredQuantities[35]=invalid; assert.throws(()=>previewQuotationItems(products,d),/Offered quantity/);
  }
  const d=draft();d.offeredQuantities[35]='10.500'; assert.equal(previewQuotationItems(products,d)[0].offered_quantity,10.5);
});
test('delivery days rejects dates, zero, negatives, fractions and non-finite numbers', () => {
  for(const invalid of ['2026-12-10','0','-1','1.5','Infinity','NaN',' ']) {
    const d=draft();d.deliveryDays[35]=invalid;assert.throws(()=>previewQuotationItems(products,d),/delivery days/);
  }
});
test('line and total amounts use offered instead of requested quantity', () => {
  const d=draft();assert.equal(quotationLineTotal(d,'35'),114.75);assert.equal(quotationLineTotal(d,'36'),2000);
  assert.equal(products.reduce((sum,p)=>sum+quotationLineTotal(d,p.id),0),2114.75);
});
test('price validation allows zero after approved write alignment',()=>{
  for(const invalid of ['',-1,'Infinity']){const d=draft();d.prices[35]=invalid;assert.throws(()=>previewQuotationItems(products,d),/price/);}
  const d=draft(); d.prices[35]='0'; assert.equal(previewQuotationItems(products,d)[0].unit_price,0);
});
test('existing create and review screens use validated item data; submission uses write handler',()=>{
  const s=readFileSync(new URL('../src/pages/QuotationRequests/QuotationRequests.jsx',import.meta.url),'utf8');
  assert.match(s,/setReviewItems\(items\)/);assert.match(s,/reviewItems\.map\(line/);assert.match(s,/line\.estimated_delivery_days/);assert.match(s,/line\.remarks/);
  assert.match(s,/onClick=\{\(\) => writeQuotation\(true\)\}/);assert.doesNotMatch(s,/draft\.deliveryDate|draft\.remarks/);
});
