'use strict';

const db = require('../../models');
const { fail, recordId } = require('./financeValues');

const paymentFields = [
  'id', 'shop_id', 'transaction_number', 'payment_amount', 'payment_method',
  'payment_reference', 'payment_date', 'verification_status', 'verified_at', 'remarks'
];

function setPaymentField(row, key, value) {
  if (typeof row.setDataValue === 'function') row.setDataValue(key, value);
  else row[key] = value;
}

async function enrichShopPayments(payments, shopIds) {
  const list = Array.isArray(payments) ? payments : [payments];
  const txIds = [...new Set(list.map(row => row?.id).filter(Boolean).map(String))];
  if (!txIds.length) return payments;

  const allocRows = await db.ShopPaymentAllocations.findAll({
    where: { shop_payment_transaction_id: txIds },
    include: [{
      model: db.ShopPOLiabilities,
      required: true,
      where: { shop_id: shopIds },
      attributes: ['id', 'shop_id', 'purchase_order_id']
    }],
    attributes: ['id', 'shop_payment_transaction_id', 'shop_po_liability_id', 'allocation_purpose', 'allocated_amount', 'allocation_date'],
    order: [['id', 'ASC']]
  });

  const allocsByTx = new Map();
  for (const alloc of allocRows || []) {
    const key = String(alloc.shop_payment_transaction_id);
    if (!allocsByTx.has(key)) allocsByTx.set(key, []);
    const poId = alloc.ShopPOLiability?.purchase_order_id ?? alloc.shopPOLiability?.purchase_order_id ?? null;
    allocsByTx.get(key).push({
      id: alloc.id,
      shop_po_liability_id: alloc.shop_po_liability_id,
      purchase_order_id: poId != null ? String(poId) : null,
      allocation_purpose: alloc.allocation_purpose,
      allocated_amount: alloc.allocated_amount,
      allocation_date: alloc.allocation_date ?? null
    });
  }

  for (const row of list) {
    if (!row?.id) continue;
    const allocs = allocsByTx.get(String(row.id)) ?? [];
    const poIds = [...new Set(allocs.map(a => a.purchase_order_id).filter(Boolean))];
    setPaymentField(row, 'allocations', allocs);
    setPaymentField(row, 'purchase_order_ids', poIds);
    setPaymentField(row, 'purchase_order_id', poIds[0] ?? null);
  }
  return payments;
}

function shops(req) {
  return (req.accessScope?.shopIds || []).map(recordId);
}

function paging(req) {
  const { limit = '50', offset = '0' } = req.query || {};
  if (typeof limit !== 'string' || typeof offset !== 'string' ||
      !/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > 100 || !/^\d{1,9}$/.test(offset)) {
    fail('Invalid limit or offset.');
  }
  return { limit: Number(limit), offset: Number(offset) };
}

async function listObligations(req) {
  const shopIds = shops(req);
  return db.ShopPOLiabilities.findAll({
    where: { shop_id: shopIds }, ...paging(req), order: [['id', 'DESC']],
    attributes: ['id', 'shop_id', 'purchase_order_id', 'allocated_goods_value', 'allocated_transport_amount',
      'other_charges', 'total_liability', 'verified_advance_amount', 'total_paid_amount',
      'outstanding_amount', 'status', 'last_calculated_at']
  });
}

async function listPayments(req) {
  const shopIds = shops(req);
  const rows = await db.ShopPaymentTransactions.findAll({
    where: { shop_id: shopIds }, ...paging(req), attributes: paymentFields, order: [['id', 'DESC']]
  });
  return enrichShopPayments(rows, shopIds);
}

async function listAdvances(req) {
  return db.ShopAdvances.findAll({
    where: { shop_id: shops(req) },
    ...paging(req),
    attributes: [
      'id', 'purchase_order_id', 'required_advance_amount', 'verified_paid_amount',
      'outstanding_advance_amount', 'status'
    ],
    order: [['id', 'DESC']]
  });
}

async function paymentDetail(req) {
  const shopIds = shops(req);
  const payment = await db.ShopPaymentTransactions.findOne({
    where: { id: recordId(req.params.paymentId), shop_id: shopIds }, attributes: paymentFields
  });
  if (!payment) fail('Shop payment not found.', 404);
  return enrichShopPayments(payment, shopIds);
}

module.exports = { listObligations, listPayments, listAdvances, paymentDetail };
