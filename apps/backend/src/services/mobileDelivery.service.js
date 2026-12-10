'use strict';

const db = require('../../models');
const { fail, recordId } = require('./financeValues');

async function ownDeliveryItems(req, batchId) {
  const shopIds = req.accessScope.shopIds;
  if (!shopIds.length) return [];
  return db.DeliveryBatchItems.findAll({
    ...(batchId && { where: { delivery_batch_id: batchId } }),
    include: [
      { association: 'purchaseOrderAllocation', required: true, attributes: ['id', 'shop_id'],
        where: { shop_id: shopIds } },
      { association: 'deliveryBatch', required: true, attributes: ['id', 'batch_number', 'status', 'dispatched_at'],
        include: [{ association: 'deliverySchedule', required: true, attributes: ['id', 'purchase_order_id'],
          include: [{ association: 'purchaseOrder', required: true, attributes: [],
            include: [{ association: 'rfq', required: true, attributes: [],
              include: [{ association: 'purchasingCycle', required: true, attributes: [],
                include: [{ association: 'area', required: true, attributes: [],
                  where: { association_id: req.accessScope.associationId } }] }] }] }] }] }
    ],
    order: [['delivery_batch_id', 'DESC'], ['id', 'ASC']]
  });
}

async function list(req) {
  return ownDeliveryItems(req);
}

async function detail(req) {
  const items = await ownDeliveryItems(req, recordId(req.params.deliveryId));
  if (!items.length) fail('Delivery not found.', 404);
  return { batch: items[0].deliveryBatch, items };
}

async function history(req) {
  const { batch, items } = await detail(req);
  return db.ShopReceipts.findAll({
    where: { delivery_batch_id: batch.id, shop_id: req.accessScope.shopIds },
    include: [{ association: 'items', required: true,
      where: { delivery_batch_item_id: items.map(item => item.id) } }],
    order: [['id', 'ASC']]
  });
}

async function submit(req) {
  const shopId = recordId(req.body?.shop_id);
  return require('./deliveryReceipt.service').submitReceipt({
    params: { shopId, batchId: req.params.deliveryId }, body: req.body,
    user: req.user, accessScope: req.accessScope
  });
}

module.exports = { list, detail, history, submit };
