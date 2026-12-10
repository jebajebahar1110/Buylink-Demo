'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const { apportionLine } = require('../src/services/poAllocationValues');
const { money } = require('../src/services/financeValues');
const poService = require('../src/services/purchaseOrder.service');
const { calculateShopLiabilitiesForOrder } = require('../src/services/shopLiability.service');

function line(quantity, price, total) {
  return { id: '201', ordered_quantity: quantity, unit_price: price, line_total: total };
}

function row(key, shop, quantity) {
  return { consolidation_allocation_id: key, shop_id: shop, allocated_quantity: quantity, status: 'ACTIVE' };
}

const alloc = (qty, price, total, quantities) =>
  apportionLine(line(qty, price, total), quantities.map((q, i) => row(String(i + 1), String(i + 1), q)));

for (const [name, qty, price, total, shares, expected, left] of [
  ['one shop', '1', '0.01', '0.01', ['1'], [1n], '0.00'],
  ['one-cent split', '1', '0.01', '0.01', ['0.500', '0.500'], [1n, 0n], '0.00'],
  ['eight equal allocations', '4', '0.01', '0.04', Array(8).fill('0.500'), [1n, 1n, 1n, 1n, 0n, 0n, 0n, 0n], '0.00'],
  ['unequal shares', '1', '0.03', '0.03', ['0.500', '0.300', '0.200'], [1n, 1n, 1n], '0.00'],
  ['sub-cent partial', '1', '0.01', '0.01', ['0.200', '0.200'], [0n, 0n], '0.01'],
  ['fractional shares', '1', '0.07', '0.07', ['0.125', '0.375', '0.500'], [1n, 3n, 3n], '0.00'],
  ['zero price', '1', '0.00', '0.00', ['0.500', '0.500'], [0n, 0n], '0.00'],
  ['large money', '1', '9999999999999.99', '9999999999999.99', ['1'], [999999999999999n], '0.00']
]) {
  test('FIN-01 exact ' + name, () => {
    const result = alloc(qty, price, total, shares);
    assert.deepEqual(result.amounts.map(a => money(a.amount)), expected);
    assert.equal(result.balance.unallocated_goods_value, left);
    assert.equal(expected.reduce((a, b) => a + b, 0n) + money(left), money(total));
  });
}

test('large numeric shop IDs and immutable source keys decide ties independently of row order', () => {
  const input = [
    row('9007199254740993', '9007199254740993', '0.250'),
    row('9007199254740993', '9007199254740992', '0.250'),
    row('9007199254740992', '9007199254740992', '0.250'),
    row('9007199254740994', '9007199254740994', '0.250')
  ];
  input[0].consolidation_allocation_id = '9007199254740995';
  for (const ordered of [input, input.slice().reverse()]) {
    const result = apportionLine(line('1', '0.01', '0.01'), ordered);
    assert.equal(result.amounts.find(a => a.amount === '0.01').row.consolidation_allocation_id, '9007199254740992');
  }
});

test('partial monetary and quantity balances are explicit and infeasible values fail closed', () => {
  assert.deepEqual(alloc('2', '0.01', '0.02', ['0.500', '0.500']).balance, {
    po_item_id: '201', allocated_quantity: '1.000', allocated_goods_value: '0.01',
    unallocated_quantity: '1.000', unallocated_goods_value: '0.01'
  });
  assert.throws(() => alloc('1', '0.01', '0.02', ['1']), /Manual review/);
  assert.throws(() => alloc('2', '9999999999999.99', '9999999999999.99', ['1']), /Manual review/);
  for (const invalid of ['0', '-0.500', '0.0001']) {
    assert.throws(() => alloc('1', '0.01', '0.01', [invalid]));
  }
});

test('draft append rebalances cents, exact retries are read-only, and issue freezes cents for liability', async t => {
  const item = { ...line('2', '0.01', '0.02'), product_id: '10', rfqItem: { consolidation_item_id: '9' }, allocations: [] };
  const po = { id: '9007199254740993', status: 'DRAFT', items: [item], rfq: { purchasing_cycle_id: '2' },
    async update(values) { Object.assign(this, values); } };
  const tx = { LOCK: { UPDATE: 'fixture' } };
  const req = { accessScope: { associationId: '3' }, user: { id: '1' } };
  const audit = [];
  const sources = [
    { id: '20', shop_id: '9', eligible_quantity: '0.500', consolidationItem: { id: '9' } },
    { id: '21', shop_id: '8', eligible_quantity: '0.500', consolidationItem: { id: '9' } },
    { id: '22', shop_id: '8', eligible_quantity: '0.500', consolidationItem: { id: '9' } }
  ];
  t.mock.method(db.sequelize, 'transaction', async cb => cb(tx));
  t.mock.method(db.Areas, 'findAll', async ({ where }) => where.association_id === '3' ? [{ id: '1' }] : []);
  t.mock.method(db.PurchasingCycles, 'findAll', async () => [{ id: '2' }]);
  t.mock.method(db.PurchaseOrders, 'findOne', async ({ where }) => {
    assert.equal(where.id, po.id);
    return po;
  });
  t.mock.method(db.ConsolidationAllocations, 'findAll', async ({ where }) =>
    sources.filter(source => where.id[db.Sequelize.Op.in].includes(source.id)).map(source => ({
      ...source, allocation_status: 'ELIGIBLE', consolidationItem: { ...source.consolidationItem, product_id: '10' },
      purchaseRequestItem: { product_id: '10', purchaseRequest: { shop_id: source.shop_id } }
    })));
  t.mock.method(db.PurchaseOrderAllocations, 'findAll', async ({ where }) => where.status
    ? item.allocations
    : item.allocations.filter(a => where.consolidation_allocation_id[db.Sequelize.Op.in].includes(a.consolidation_allocation_id)));
  const create = t.mock.method(db.PurchaseOrderAllocations, 'bulkCreate', async rows => {
    for (const entry of rows) {
      item.allocations.push({ ...entry, id: entry.consolidation_allocation_id, async update(values) { Object.assign(this, values); } });
    }
  });
  t.mock.method(db.AuditLogs, 'create', async values => { audit.push(values); });
  t.mock.method(db.ShopAdvances, 'findOne', async () => null);
  t.mock.method(db.ShopAdvances, 'create', async data => ({ id: data.po_allocation_id, ...data }));
  t.mock.method(db.ShopAdvanceHistory, 'create', async data => data);
  const add = (key, qty = '0.500', scope = req.accessScope) => poService.addAllocations({
    ...req, accessScope: scope, body: { allocations: [{ po_item_id: item.id, consolidation_allocation_id: key, allocated_quantity: qty }] }
  }, po.id);

  await assert.rejects(add('20', '0.500', { associationId: '4' }), { statusCode: 404 });
  await add('20');
  assert.equal(item.allocations[0].allocated_goods_value, '0.01');
  await add('21');
  assert.deepEqual(item.allocations.map(a => money(a.allocated_goods_value)), [0n, 1n]);
  await add('21', '0.5');
  await assert.rejects(add('21', '0.400'), { statusCode: 409 });
  assert.equal(create.mock.callCount(), 2);
  assert.equal(audit.length, 2);

  const issued = await poService.issuePurchaseOrder(req, po.id);
  assert.equal(issued.allocation_balances[0].unallocated_quantity, '1.000');
  assert.equal(issued.allocation_balances[0].unallocated_goods_value, '0.01');
  await add('21');
  await assert.rejects(add('22'), { statusCode: 409 });
  await assert.rejects(poService.issuePurchaseOrder(req, po.id), { statusCode: 409 });
  assert.deepEqual(item.allocations.map(a => money(a.allocated_goods_value)), [0n, 1n]);
  assert.equal(audit.filter(a => a.action !== 'SHOP_ADVANCE_CALCULATED').length, 3);
  assert.equal(audit.filter(a => a.action === 'SHOP_ADVANCE_CALCULATED').length, 2);

  t.mock.method(db.PurchaseOrderItems, 'findAll', async () => [{ id: item.id }]);
  t.mock.method(db.TransportChargeAllocations, 'findAll', async () => []);
  t.mock.method(db.ShopAdvances, 'findAll', async () => []);
  t.mock.method(db.ShopPOLiabilities, 'findOne', async () => null);
  const liabilities = [];
  t.mock.method(db.ShopPOLiabilities, 'create', async data => {
    liabilities.push(data);
    return { id: data.shop_id, ...data };
  });
  await calculateShopLiabilitiesForOrder({ ...req, params: { purchaseOrderId: po.id } });
  assert.deepEqual(liabilities.map(l => [l.shop_id, money(l.total_liability)]), [['8', 1n], ['9', 0n]]);
});
