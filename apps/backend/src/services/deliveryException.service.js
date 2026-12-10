'use strict';

const db = require('../../models');
const { fail, recordId } = require('./financeValues');

const outcomes = new Set(['REPLACEMENT_REQUIRED', 'SHORTAGE_ACCEPTED', 'SUPPLIER_DEDUCTION_RECOMMENDED']);
const purchasingType = 'DELIVERY_DISCREPANCY';
const financeType = 'SUPPLIER_DEDUCTION_RECOMMENDED';

async function notify(type, role, permission, source, actor, transaction) {
  const users = await db.Users.findAll({
    where: { association_id: source.association_id, status: 'ACTIVE' }, attributes: ['id'],
    include: [{ association: 'roles', required: true, attributes: [],
      where: { role_code: role, status: 'ACTIVE' }, through: { attributes: [] },
      include: [{ association: 'permissions', required: true, attributes: [],
        where: { permission_code: permission }, through: { attributes: [] } }] }],
    transaction
  });
  const notification = await db.Notifications.create({
    notification_type: type, title: type === purchasingType ? 'Delivery discrepancy reported' : 'Supplier deduction recommended',
    message: JSON.stringify(source), related_entity_type: 'delivery_discrepancy',
    related_entity_id: source.discrepancy_id, created_by: actor
  }, { transaction });
  const recipients = [...new Set(users.map(user => String(user.id)))];
  if (recipients.length) await db.NotificationRecipients.bulkCreate(recipients.map(userId => ({
    notification_id: notification.id, user_id: userId
  })), { transaction });
}

function notifyPurchasing(source, actor, transaction) {
  return notify(purchasingType, 'PURCHASING_OFFICER', 'discrepancies.review', source, actor, transaction);
}

function sourceJoin(associationId) {
  return [{ association: 'shopReceiptItem', required: true, include: [
    { association: 'shopReceipt', required: true },
    { association: 'deliveryBatchItem', required: true, include: [
      { association: 'deliveryBatch', required: true, include: [
        { association: 'deliverySchedule', required: true, include: [
          { association: 'purchaseOrder', required: true, attributes: ['id'], include: [
            { association: 'rfq', required: true, attributes: [], include: [
              { association: 'purchasingCycle', required: true, attributes: [], include: [
                { association: 'area', required: true, attributes: [], where: { association_id: associationId } }
              ] }
            ] }
          ] }
        ] }
      ] }
    ] }
  ] }];
}

function sourceFor(row, associationId) {
  const item = row.shopReceiptItem;
  const receipt = item.shopReceipt;
  const batch = item.deliveryBatchItem.deliveryBatch;
  return {
    association_id: associationId, discrepancy_id: row.id, discrepancy_type: row.discrepancy_type,
    purchase_order_id: batch.deliverySchedule.purchaseOrder.id, delivery_batch_id: batch.id,
    shop_id: receipt.shop_id, shop_receipt_id: receipt.id, shop_receipt_item_id: item.id, po_allocation_id: item.po_allocation_id,
    quantity_expected: item.quantity_expected, quantity_delivered: item.quantity_delivered,
    quantity_accepted: item.quantity_accepted, quantity_damaged: item.quantity_damaged,
    quantity_missing: item.quantity_missing
  };
}

async function list(req) {
  const associationId = req.accessScope.associationId;
  const rows = await db.DeliveryDiscrepancies.findAll({
    include: sourceJoin(associationId), order: [['id', 'DESC']], limit: 100
  });
  return rows.map(row => ({ ...sourceFor(row, associationId), status: row.status }));
}

async function resolve(req) {
  const id = recordId(req.params.discrepancyId);
  const associationId = req.accessScope.associationId;
  const outcome = req.body?.outcome;
  if (!outcomes.has(outcome)) fail('Invalid operational outcome.');
  const description = req.body?.description ?? outcome;
  if (typeof description !== 'string' || !description.trim() || description.length > 4000) fail('Invalid resolution description.');
  return db.sequelize.transaction(async transaction => {
    const scoped = await db.DeliveryDiscrepancies.findOne({ where: { id }, include: sourceJoin(associationId), transaction });
    if (!scoped) fail('Delivery discrepancy not found.', 404);
    const row = await db.DeliveryDiscrepancies.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row || row.status !== 'OPEN') fail('Delivery discrepancy is no longer open.', 409);
    const source = sourceFor(scoped, associationId);
    const now = new Date();
    const result = await db.DiscrepancyResolutions.create({
      discrepancy_id: id, resolution_type: outcome, resolution_description: description.trim(),
      operational_decision: outcome, resolved_by: req.user.id, resolved_at: now
    }, { transaction });
    await row.update({ status: 'RESOLVED', updated_at: now }, { transaction });
    if (source.discrepancy_type === 'INCOMPLETE_SECOND_BATCH') {
      await db.DeliveryExceptions.update({ status: 'RESOLVED', resolved_by: req.user.id, resolved_at: now, updated_at: now }, {
        where: { delivery_batch_id: source.delivery_batch_id, po_allocation_id: source.po_allocation_id,
          exception_type: 'INCOMPLETE_SECOND_BATCH', status: 'OPEN' }, transaction
      });
    }
    if (outcome === financeType) await notify(financeType, 'FINANCE_OFFICER', 'supplier_invoices.verify',
      { ...source, resolution_id: result.id, outcome }, req.user.id, transaction);
    await db.AuditLogs.create({
      user_id: req.user.id, action: 'DELIVERY_DISCREPANCY_RESOLVED',
      entity_type: 'delivery_discrepancy', entity_id: id,
      new_values: JSON.stringify({ ...source, resolution_id: result.id, outcome })
    }, { transaction });
    return result;
  });
}

async function inbox(req, type) {
  const rows = await db.NotificationRecipients.findAll({
    where: { user_id: req.user.id },
    include: [{ model: db.Notifications, required: true, where: { notification_type: type } }],
    order: [['id', 'DESC']]
  });
  const results = [];
  for (const row of rows) {
    const notice = row.Notification;
    let source;
    try { source = JSON.parse(notice.message); } catch { continue; }
    if (String(source?.association_id) === String(req.accessScope.associationId)) {
      results.push({ id: row.id, title: notice.title, created_at: notice.created_at, source });
    }
  }
  return results;
}

module.exports = { notifyPurchasing, list, resolve, purchasingInbox: req => inbox(req, purchasingType),
  financeInbox: req => inbox(req, financeType) };

