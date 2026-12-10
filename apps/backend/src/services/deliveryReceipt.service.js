'use strict';

const { randomUUID } = require('node:crypto');
const db = require('../../models');
const { notifyPurchasing } = require('./deliveryException.service');

function reject(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function id(value) {
  if (!['string', 'number'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isSafeInteger(value)) ||
      !/^[1-9]\d{0,19}$/.test(String(value)) || BigInt(value) > 18446744073709551615n) {
    reject('Invalid record ID.');
  }
  return String(value);
}

function quantity(value) {
  const match = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(String(value));
  if (!['number', 'string'].includes(typeof value) || !match) reject('Invalid quantity.');
  return Number(match[1]) * 1000 + Number((match[2] || '').padEnd(3, '0'));
}

const decimal = value => (value / 1000).toFixed(3);
const index = rows => new Map(rows.map(row => [String(row.id), row]));

function inputItems(req, key) {
  if (!Array.isArray(req.body?.items) || !req.body.items.length) reject('At least one item is required.');
  const rows = req.body.items.map(row => ({ ...row, id: id(row?.[key]) }));
  if (new Set(rows.map(row => row.id)).size !== rows.length) reject('Duplicate item.');
  return rows;
}

async function audit(action, entityType, entityId, userId, values, transaction) {
  await db.AuditLogs.create({
    action, entity_type: entityType, entity_id: entityId,
    user_id: userId, new_values: JSON.stringify(values)
  }, { transaction });
}

async function issuedOrder(where, transaction) {
  const order = await db.PurchaseOrders.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
  if (!order) reject('Purchase order not found.', 404);
  if (order.status !== 'ISSUED') reject('An issued purchase order is required.', 409);
  return order;
}

async function allocations(order, where, transaction) {
  const lines = await db.PurchaseOrderItems.findAll({
    where: { purchase_order_id: order.id }, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE
  });
  return index(await db.PurchaseOrderAllocations.findAll({
    where: { ...where, po_item_id: lines.map(line => line.id), status: 'ACTIVE' },
    transaction, lock: transaction.LOCK.UPDATE
  }));
}

async function recordDelivery(req) {
  const orderId = id(req.params.purchaseOrderId);
  const supplierId = id(req.supplierUser?.supplier_organization_id);
  const supplierUserId = id(req.supplierUser?.id);
  const number = req.body?.batch_number;
  if (![1, 2].includes(number)) reject('Batch number must be 1 or 2.');
  const input = inputItems(req, 'po_allocation_id');
  const ids = input.map(row => row.id);
  return db.sequelize.transaction(async transaction => {
    const order = await issuedOrder({ id: orderId, supplier_organization_id: supplierId }, transaction);
    const eligible = await allocations(order, { id: ids }, transaction);
    const previous = await db.DeliveryBatchItems.findAll({
      where: { po_allocation_id: ids }, transaction, lock: transaction.LOCK.UPDATE
    });
    const previousReceipts = previous.length ? await db.ShopReceiptItems.findAll({
      where: { delivery_batch_item_id: previous.map(row => row.id) }, transaction, lock: transaction.LOCK.UPDATE
    }) : [];
    const receiptsByItem = new Map(previousReceipts.map(row => [String(row.delivery_batch_item_id), row]));
    const rows = input.map(row => {
      const allocation = eligible.get(row.id);
      if (!allocation) reject('Active allocation not found on this purchase order.', 404);
      const prior = previous.filter(item => String(item.po_allocation_id) === row.id);
      if (prior.length !== number - 1 || (number === 2 && Number(prior[0].batch_number) !== 1)) {
        reject('This allocation cannot be recorded in the requested batch.', 409);
      }
      const outstanding = quantity(allocation.allocated_quantity) -
        prior.reduce((sum, item) => sum + quantity(receiptsByItem.get(String(item.id))?.quantity_accepted ?? item.quantity_dispatched), 0);
      const dispatched = quantity(row.quantity_dispatched);
      if (!dispatched || dispatched > outstanding) reject('Invalid dispatch quantity for the outstanding allocation.', 409);
      return { po_allocation_id: row.id, quantity_dispatched: decimal(dispatched), batch_number: number };
    });
    const [schedule] = await db.DeliverySchedules.findOrCreate({
      where: { purchase_order_id: order.id, supplier_organization_id: supplierId },
      defaults: { schedule_number: randomUUID(), submitted_by_supplier_user_id: supplierUserId }, transaction
    });
    const [batch] = await db.DeliveryBatches.findOrCreate({
      where: { delivery_schedule_id: schedule.id, batch_number: number },
      defaults: { recorded_by_supplier_user_id: supplierUserId, status: 'DISPATCHED', dispatched_at: new Date() },
      transaction
    });
    if (!['PLANNED', 'DISPATCHED'].includes(batch.status)) reject('This delivery batch is closed to dispatches.', 409);
    if (batch.status === 'PLANNED') {
      await batch.update({ status: 'DISPATCHED', dispatched_at: new Date(), updated_at: new Date() }, { transaction });
    }
    const items = await db.DeliveryBatchItems.bulkCreate(
      rows.map(row => ({ ...row, delivery_batch_id: batch.id })), { transaction }
    );
    await audit('DELIVERY_RECORDED', 'delivery_batch', batch.id, null, { supplierUserId, orderId, rows }, transaction);
    return { batch, items };
  });
}

async function verifyAssociation(order, associationId, transaction) {
  const rfq = await db.RFQs.findByPk(order.rfq_id, { transaction });
  const cycle = rfq && await db.PurchasingCycles.findByPk(rfq.purchasing_cycle_id, { transaction });
  const area = cycle && await db.Areas.findOne({ where: { id: cycle.area_id, association_id: associationId }, transaction });
  if (!area) reject('Purchase order not found.', 404);
}

async function listShopDeliveryItems(req) {
  const shopId = id(req.params.shopId);
  const orderId = id(req.params.purchaseOrderId);
  const associationId = id(req.accessScope?.associationId);
  if (!req.accessScope.shopIds?.some(value => String(value) === shopId)) reject('Shop assignment required.', 403);
  const order = await db.PurchaseOrders.findOne({ where: { id: orderId, status: 'ISSUED' } });
  if (!order) reject('Purchase order not found.', 404);
  await verifyAssociation(order, associationId);
  const lines = await db.PurchaseOrderItems.findAll({ where: { purchase_order_id: order.id }, attributes: ['id'] });
  const owned = await db.PurchaseOrderAllocations.findAll({
    where: { shop_id: shopId, po_item_id: lines.map(line => line.id), status: 'ACTIVE' },
    attributes: ['id', 'po_item_id', 'allocated_quantity']
  });
  const items = await db.DeliveryBatchItems.findAll({
    where: { po_allocation_id: owned.map(row => row.id) },
    order: [['batch_number', 'ASC'], ['id', 'ASC']]
  });
  return { allocations: owned, items };
}

async function submitReceipt(req) {
  const batchId = id(req.params.batchId);
  const shopId = id(req.params.shopId);
  const userId = id(req.user?.id);
  const associationId = id(req.accessScope?.associationId);
  if (!req.accessScope.shopIds?.some(value => String(value) === shopId)) reject('Shop assignment required.', 403);
  const input = inputItems(req, 'delivery_batch_item_id');
  return db.sequelize.transaction(async transaction => {
    const batch = await db.DeliveryBatches.findByPk(batchId, { transaction, lock: transaction.LOCK.UPDATE });
    const schedule = batch && await db.DeliverySchedules.findByPk(batch.delivery_schedule_id, { transaction });
    if (!schedule) reject('Delivery batch not found.', 404);
    const order = await issuedOrder({
      id: schedule.purchase_order_id, supplier_organization_id: schedule.supplier_organization_id
    }, transaction);
    await verifyAssociation(order, associationId, transaction);
    if (batch.status !== 'DISPATCHED') reject('This batch is unavailable for receipt.', 409);
    const owned = await allocations(order, { shop_id: shopId }, transaction);
    const locked = { transaction, lock: transaction.LOCK.UPDATE };
    const delivered = index(await db.DeliveryBatchItems.findAll({
      where: { delivery_batch_id: batchId, id: input.map(row => row.id), po_allocation_id: [...owned.keys()] }, ...locked
    }));
    if (delivered.size !== input.length) reject('Delivery item not found for this shop.', 404);
    const previous = await db.ShopReceiptItems.findAll({
      where: { po_allocation_id: [...delivered.values()].map(row => row.po_allocation_id) }, ...locked
    });
    const rows = input.map(row => {
      const item = delivered.get(row.id);
      const allocationId = String(item.po_allocation_id);
      const prior = previous.filter(entry => String(entry.po_allocation_id) === allocationId);
      if (prior.some(entry => String(entry.delivery_batch_item_id) === row.id)) reject('Delivery item already confirmed.', 409);
      const second = Number(item.batch_number) === 2;
      if (second && prior.length !== 1) reject('Confirm the first batch before the second.', 409);
      const expected = quantity(item.quantity_dispatched);
      const accepted = quantity(row.quantity_accepted);
      const rejected = quantity(row.quantity_rejected ?? 0);
      const damaged = quantity(row.quantity_damaged ?? 0);
      const received = accepted + rejected;
      const outstanding = quantity(owned.get(allocationId).allocated_quantity) -
        prior.reduce((sum, entry) => sum + quantity(entry.quantity_accepted), 0);
      if (damaged > rejected || received > expected || accepted > outstanding) reject('Receipt quantities exceed valid limits.', 409);
      return {
        item, outstanding, accepted, shortSecond: second && accepted < outstanding,
        discrepancy: received < expected || rejected > 0,
        values: {
          delivery_batch_item_id: row.id, po_allocation_id: allocationId,
          quantity_expected: decimal(expected), quantity_delivered: decimal(received),
          quantity_accepted: decimal(accepted), quantity_rejected: decimal(rejected),
          quantity_damaged: decimal(damaged), quantity_missing: decimal(expected - received)
        }
      };
    });
    const receipt = await db.ShopReceipts.create({
      delivery_batch_id: batchId, shop_id: shopId, received_by: userId,
      receipt_number: randomUUID(), received_at: new Date(),
      receipt_status: rows.some(row => row.discrepancy || row.shortSecond) ? 'DISCREPANCY_REPORTED' : 'CONFIRMED'
    }, { transaction });
    for (const row of rows) {
      const entry = await db.ShopReceiptItems.create({ ...row.values, shop_receipt_id: receipt.id }, { transaction });
      if (row.discrepancy || row.shortSecond) {
        const discrepancy = await db.DeliveryDiscrepancies.create({
        shop_receipt_item_id: entry.id, reported_by: userId,
          discrepancy_type: row.shortSecond ? 'INCOMPLETE_SECOND_BATCH' : 'QUANTITY_MISMATCH',
        description: 'Shop receipt recorded missing or rejected goods.'
      }, { transaction });
        await notifyPurchasing({
          association_id: req.accessScope.associationId, discrepancy_id: discrepancy.id,
          discrepancy_type: row.shortSecond ? 'INCOMPLETE_SECOND_BATCH' : 'QUANTITY_MISMATCH',
          purchase_order_id: order.id, delivery_batch_id: batchId, shop_id: shopId,
          shop_receipt_id: receipt.id, shop_receipt_item_id: entry.id, ...row.values,
          outstanding_quantity: decimal(row.outstanding - row.accepted)
        }, userId, transaction);
      }
      if (row.shortSecond) await db.DeliveryExceptions.create({
        delivery_batch_id: batchId, po_allocation_id: row.values.po_allocation_id, reported_by: userId,
        exception_type: 'INCOMPLETE_SECOND_BATCH', description: 'Second batch did not complete the allocation.',
        expected_quantity: decimal(row.outstanding), actual_quantity: decimal(row.accepted)
      }, { transaction });
      await row.item.update({
        quantity_delivered: row.values.quantity_delivered, updated_at: new Date(),
        batch_item_status: row.discrepancy || row.shortSecond ? 'DISCREPANCY_REPORTED' : 'RECEIPT_CONFIRMED'
      }, { transaction });
    }
    if (typeof batch.update === 'function') {
      const batchItems = await db.DeliveryBatchItems.findAll({
        where: { delivery_batch_id: batchId },
        attributes: ['id', 'batch_item_status'],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const now = new Date();
      const arrivedAt = batch.arrived_at ?? now;
      const remainingDispatched = batchItems.some(item => item.batch_item_status === 'DISPATCHED');
      let nextStatus = batch.status;
      if (!remainingDispatched && batchItems.length > 0) {
        const anyDiscrepancy = batchItems.some(item => item.batch_item_status === 'DISCREPANCY_REPORTED');
        nextStatus = anyDiscrepancy ? 'DISCREPANCY_REPORTED' : 'RECEIPT_CONFIRMED';
      }
      await batch.update({
        arrived_at: arrivedAt,
        status: nextStatus,
        updated_at: now
      }, { transaction });
    }
    const items = rows.map(row => ({ ...row.values, outstanding_quantity: decimal(row.outstanding - row.accepted) }));
    await audit('SHOP_RECEIPT_SUBMITTED', 'shop_receipt', receipt.id, userId, { batchId, shopId, items }, transaction);
    return { receipt, items };
  });
}

module.exports = { recordDelivery, submitReceipt, listShopDeliveryItems };
