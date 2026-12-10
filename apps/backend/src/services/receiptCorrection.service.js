'use strict';

const db = require('../../models');
const { fail, recordId, quantity, format } = require('./financeValues');

async function scopedItem(req, transaction) {
  const itemId = recordId(req.params.receiptItemId);
  const { shopIds, associationId } = req.accessScope;
  const item = await db.ShopReceiptItems.findOne({
    where: { id: itemId }, transaction,
    include: [{ association: 'shopReceipt', required: true, where: { shop_id: shopIds },
      attributes: ['id', 'shop_id', 'delivery_batch_id'],
      include: [{ association: 'shop', required: true, attributes: ['id'],
        include: [{ association: 'area', required: true, attributes: [],
          where: { association_id: associationId } }] }] }]
  });
  if (!item) fail('Receipt item not found.', 404);
  return item;
}

async function requestCorrection(req) {
  const accepted = quantity(req.body?.corrected_accepted_quantity);
  const rejected = quantity(req.body?.corrected_rejected_quantity);
  const reason = req.body?.correction_reason;
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 4000) fail('Invalid correction reason.');
  return db.sequelize.transaction(async transaction => {
    const scoped = await scopedItem(req, transaction);
    const item = await db.ShopReceiptItems.findByPk(scoped.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!item) fail('Receipt item not found.', 404);
    const previousAccepted = quantity(String(item.quantity_accepted));
    const previousRejected = quantity(String(item.quantity_rejected));
    if (accepted === previousAccepted && rejected === previousRejected) fail('Correction must change a quantity.');
    if (accepted + rejected > quantity(String(item.quantity_expected))) fail('Correction exceeds the expected quantity.');
    if (rejected < quantity(String(item.quantity_damaged))) fail('Correction conflicts with recorded damage.');
    const prior = await db.ReceiptCorrections.findAll({
      where: { shop_receipt_item_id: item.id },
      order: [['correction_number', 'DESC']], transaction, lock: transaction.LOCK.UPDATE
    });
    if (prior.some(row => row.verified_by == null)) fail('An unverified correction already exists.', 409);
    const now = new Date();
    const correction = await db.ReceiptCorrections.create({
      shop_receipt_item_id: item.id, correction_number: Number(prior[0]?.correction_number ?? 0) + 1,
      previous_accepted_quantity: format(previousAccepted, 3), previous_rejected_quantity: format(previousRejected, 3),
      corrected_accepted_quantity: format(accepted, 3), corrected_rejected_quantity: format(rejected, 3),
      correction_reason: reason.trim(), corrected_by: req.user.id, corrected_at: now, verified_by: null
    }, { transaction });
    await db.AuditLogs.create({
      user_id: req.user.id, action: 'RECEIPT_CORRECTION_REQUESTED', entity_type: 'receipt_correction',
      entity_id: correction.id, new_values: JSON.stringify({
        receipt_id: String(scoped.shopReceipt.id), receipt_item_id: String(item.id),
        shop_id: String(scoped.shopReceipt.shop_id), batch_id: String(scoped.shopReceipt.delivery_batch_id),
        previous_accepted_quantity: format(previousAccepted, 3), previous_rejected_quantity: format(previousRejected, 3),
        corrected_accepted_quantity: format(accepted, 3), corrected_rejected_quantity: format(rejected, 3)
      })
    }, { transaction });
    return correction;
  });
}

async function history(req) {
  const item = await scopedItem(req);
  return db.ReceiptCorrections.findAll({
    where: { shop_receipt_item_id: item.id }, order: [['correction_number', 'ASC']]
  });
}

module.exports = { requestCorrection, history };

