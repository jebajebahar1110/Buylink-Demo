'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const { fail, recordId, format, money } = require('./financeValues');
const { shopScopeInclude, shopAssociationId } = require('./shopAssociationScope');

const ALLOWED_ADVANCE_METHODS = new Set(['BANK_TRANSFER', 'CASH']);
const SUBMIT_FIELDS = new Set([
  'shop_advance_id',
  'payment_reference_number',
  'payment_method',
  'evidence_reference',
  'evidence_notes',
  'payment_amount',
  'payment_date'
]);
const VERIFY_FIELDS = new Set(['decision', 'verification_remarks']);

async function writeAdvanceAudit(actorUserId, actionType, entityType, entityId, newValues, transaction, oldValues = null) {
  await db.AuditLogs.create({
    user_id: actorUserId,
    action: actionType,
    entity_type: entityType,
    entity_id: entityId,
    old_values: oldValues === null || oldValues === undefined ? null : JSON.stringify(oldValues),
    new_values: newValues === null || newValues === undefined ? null : JSON.stringify(newValues),
    created_at: new Date()
  }, { transaction });
}

function parseAdvancePaymentBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Invalid advance payment payload.');
  }
  if (Object.keys(body).some(key => !SUBMIT_FIELDS.has(key))) {
    fail('Unexpected advance payment fields.');
  }

  const {
    shop_advance_id: advanceIdRaw,
    payment_reference_number: paymentReferenceNumber,
    payment_method: method,
    evidence_reference: evidenceReference,
    evidence_notes: evidenceNotes,
    payment_amount: amountStr,
    payment_date: dateStr
  } = body;

  const shopAdvanceId = recordId(advanceIdRaw);

  if (typeof paymentReferenceNumber !== 'string' || !/^[A-Za-z0-9-]{1,60}$/.test(paymentReferenceNumber)) {
    fail('Invalid payment_reference_number.');
  }
  if (method === 'CHEQUE') {
    fail('CHEQUE is not accepted for shop advance payments.');
  }
  if (!ALLOWED_ADVANCE_METHODS.has(method)) {
    fail('Invalid payment_method. Supported methods: BANK_TRANSFER, CASH.');
  }
  if (typeof evidenceReference !== 'string' || !evidenceReference.trim() || evidenceReference.trim().length > 120) {
    fail(method === 'BANK_TRANSFER'
      ? 'Transaction proof reference is required for BANK_TRANSFER advance payments.'
      : 'Association cash receipt number is required for CASH advance payments.');
  }
  if (evidenceNotes !== undefined && evidenceNotes !== null && (typeof evidenceNotes !== 'string' || evidenceNotes.length > 2000)) {
    fail('Invalid evidence_notes.');
  }
  if (
    typeof dateStr !== 'string' ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(dateStr) ||
    !Number.isFinite(Date.parse(dateStr)) ||
    new Date(dateStr).toISOString().slice(0, 10) !== dateStr
  ) {
    fail('payment_date must be a valid YYYY-MM-DD date.');
  }

  const paymentAmount = money(amountStr);
  if (paymentAmount <= 0n) {
    fail('payment_amount must be greater than zero.');
  }

  return {
    shopAdvanceId,
    paymentReferenceNumber,
    method,
    evidenceReference: evidenceReference.trim(),
    evidenceNotes: evidenceNotes ?? null,
    paymentAmount,
    paymentDate: new Date(dateStr)
  };
}

function parseVerifyAdvanceBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Invalid verification payload.');
  }
  if (Object.keys(body).some(key => !VERIFY_FIELDS.has(key))) {
    fail('Unexpected verification fields.');
  }
  const { decision, verification_remarks: remarks } = body;
  if (!['VERIFIED', 'REJECTED'].includes(decision)) {
    fail('decision must be VERIFIED or REJECTED.');
  }
  if (remarks !== undefined && remarks !== null && typeof remarks !== 'string') {
    fail('Invalid verification_remarks.');
  }
  const trimmedRemarks = typeof remarks === 'string' ? remarks.trim() : null;
  if (trimmedRemarks && trimmedRemarks.length > 2000) {
    fail('verification_remarks cannot exceed 2000 characters.');
  }
  if (decision === 'REJECTED' && !trimmedRemarks) {
    fail('verification_remarks is required when rejecting an advance payment.');
  }
  return {
    decision,
    remarks: trimmedRemarks || null
  };
}

/**
 * PD-023: Calculate and freeze 30% shop advance records inside issuePurchaseOrder transaction
 * after PurchaseOrderAllocations.allocated_goods_value has been persisted.
 */
async function calculateShopAdvancesForIssuedOrder(po, allocations, actorUserId, transaction, now = new Date()) {
  const created = [];
  for (const allocation of allocations) {
    const existing = await db.ShopAdvances.findOne({
      where: { po_allocation_id: allocation.id },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (existing) {
      created.push(existing);
      continue;
    }

    const goodsCents = money(String(allocation.allocated_goods_value));
    const requiredCents = (goodsCents * 30n + 50n) / 100n;
    const requiredFormatted = format(requiredCents, 2);

    const advance = await db.ShopAdvances.create({
      po_allocation_id: allocation.id,
      shop_id: allocation.shop_id,
      purchase_order_id: po.id,
      eligible_goods_value: format(goodsCents, 2),
      advance_percentage: '30.00',
      required_advance_amount: requiredFormatted,
      verified_paid_amount: '0.00',
      outstanding_advance_amount: requiredFormatted,
      status: 'PENDING',
      calculated_at: now,
      created_at: now,
      updated_at: now
    }, { transaction });

    await db.ShopAdvanceHistory.create({
      shop_advance_id: advance.id,
      calculation_version: 1,
      previous_required_amount: '0.00',
      revised_required_amount: requiredFormatted,
      previous_percentage: null,
      revised_percentage: '30.00',
      change_reason: 'Initial 30% shop advance calculated on purchase order issue.',
      changed_by: actorUserId,
      changed_at: now,
      created_at: now,
      updated_at: now
    }, { transaction });

    await writeAdvanceAudit(
      actorUserId,
      'SHOP_ADVANCE_CALCULATED',
      'shop_advances',
      advance.id,
      {
        po_allocation_id: String(allocation.id),
        purchase_order_id: String(po.id),
        shop_id: String(allocation.shop_id),
        eligible_goods_value: format(goodsCents, 2),
        advance_percentage: '30.00',
        required_advance_amount: requiredFormatted
      },
      transaction
    );

    created.push(advance);
  }
  return created;
}

/**
 * PD-024: Submit a Shop Advance Payment (BANK_TRANSFER or CASH only; CHEQUE rejected).
 * Always starts as PENDING; never auto-transitions to PAID.
 */
async function submitShopAdvancePayment(req) {
  const input = parseAdvancePaymentBody(req.body);
  const actorShopId = recordId(req.shopId ?? req.accessScope?.shopIds?.[0]);
  const now = new Date();

  return db.sequelize.transaction(async transaction => {
    const advance = await db.ShopAdvances.findByPk(input.shopAdvanceId, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!advance) {
      fail('Shop advance record not found.', 404);
    }
    if (String(advance.shop_id) !== String(actorShopId)) {
      fail('Access denied for this shop advance record.', 403);
    }

    const duplicate = await db.ShopAdvancePayments.findOne({
      where: { payment_reference_number: input.paymentReferenceNumber },
      transaction
    });
    if (duplicate) {
      fail('Duplicate payment_reference_number.', 409);
    }

    const outstandingCents = money(String(advance.outstanding_advance_amount));
    if (outstandingCents <= 0n) {
      fail('Shop advance is already fully verified.', 409);
    }
    if (input.paymentAmount > outstandingCents) {
      fail('Payment amount exceeds outstanding advance balance.', 409);
    }

    const pendingRows = await db.ShopAdvancePayments.findAll({
      where: { shop_advance_id: advance.id, verification_status: 'PENDING' },
      attributes: ['payment_amount'],
      transaction
    });
    const pendingCents = pendingRows.reduce((sum, row) => sum + money(String(row.payment_amount)), 0n);
    if (pendingCents + input.paymentAmount > outstandingCents) {
      fail('Pending and submitted advance payments exceed outstanding advance balance.', 409);
    }

    const payment = await db.ShopAdvancePayments.create({
      shop_advance_id: advance.id,
      shop_id: advance.shop_id,
      payment_reference_number: input.paymentReferenceNumber,
      payment_method: input.method,
      evidence_reference: input.evidenceReference,
      evidence_notes: input.evidenceNotes,
      payment_amount: format(input.paymentAmount, 2),
      payment_date: input.paymentDate,
      verification_status: 'PENDING',
      escalation_notified_at: null,
      submitted_by: req.user.id,
      verified_by: null,
      verified_at: null,
      verification_remarks: null,
      created_at: now,
      updated_at: now
    }, { transaction });

    await writeAdvanceAudit(
      req.user.id,
      'SHOP_ADVANCE_PAYMENT_SUBMITTED',
      'shop_advance_payments',
      payment.id,
      {
        shop_advance_id: String(advance.id),
        shop_id: String(advance.shop_id),
        payment_reference_number: input.paymentReferenceNumber,
        payment_method: input.method,
        evidence_reference: input.evidenceReference,
        payment_amount: format(input.paymentAmount, 2),
        verification_status: 'PENDING'
      },
      transaction
    );

    return payment;
  });
}

/**
 * PD-024: FINANCE_OFFICER verifies or rejects a PENDING ShopAdvancePayments record.
 */
async function verifyShopAdvancePayment(req) {
  const paymentId = recordId(req.params.id);
  const actorAssociationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const { decision, remarks } = parseVerifyAdvanceBody(req.body);
  const now = new Date();

  return db.sequelize.transaction(async transaction => {
    const payment = await db.ShopAdvancePayments.findByPk(paymentId, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!payment) {
      fail('Shop advance payment not found.', 404);
    }
    const advance = await db.ShopAdvances.findByPk(payment.shop_advance_id, {
      include: [shopScopeInclude()],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!advance) {
      fail('Parent shop advance record not found.', 404);
    }
    if (shopAssociationId(advance.Shop) !== String(actorAssociationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (payment.verification_status !== 'PENDING') {
      fail('Shop advance payment has already been finalized.', 409);
    }

    const oldStatus = payment.verification_status;
    if (decision === 'VERIFIED') {
      const payCents = money(String(payment.payment_amount));
      const verifiedCents = money(String(advance.verified_paid_amount));
      const requiredCents = money(String(advance.required_advance_amount));
      const newVerifiedCents = verifiedCents + payCents;
      if (newVerifiedCents > requiredCents) {
        fail('Verified advance payments would exceed required advance amount.', 409);
      }
      const newOutstandingCents = requiredCents - newVerifiedCents;
      const newAdvanceStatus = newOutstandingCents === 0n ? 'VERIFIED' : 'PARTIALLY_PAID';

      await advance.update({
        verified_paid_amount: format(newVerifiedCents, 2),
        outstanding_advance_amount: format(newOutstandingCents, 2),
        status: newAdvanceStatus,
        updated_at: now
      }, { transaction });
    }

    await payment.update({
      verification_status: decision,
      verified_by: req.user.id,
      verified_at: now,
      verification_remarks: remarks,
      updated_at: now
    }, { transaction });

    await writeAdvanceAudit(
      req.user.id,
      decision === 'VERIFIED' ? 'SHOP_ADVANCE_PAYMENT_VERIFIED' : 'SHOP_ADVANCE_PAYMENT_REJECTED',
      'shop_advance_payments',
      payment.id,
      {
        verification_status: decision,
        verification_remarks: remarks,
        advance_status: advance.status,
        verified_paid_amount: advance.verified_paid_amount,
        outstanding_advance_amount: advance.outstanding_advance_amount
      },
      transaction,
      { verification_status: oldStatus }
    );

    return { payment, advance };
  });
}

/**
 * 24-hour SLA escalation sweep for unverified PENDING shop advance payments.
 * Uses UTC threshold (now - 24h), LOCK.UPDATE, and escalation_notified_at idempotency.
 */
async function escalateOverdueAdvanceVerifications({ actorUserId = null, associationId = null, now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  return db.sequelize.transaction(async transaction => {
    const overduePayments = await db.ShopAdvancePayments.findAll({
      where: {
        verification_status: 'PENDING',
        escalation_notified_at: null,
        created_at: { [Op.lte]: cutoff }
      },
      include: [shopScopeInclude({ attributes: ['shop_name'], associationId })],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!overduePayments.length) {
      return {
        checked_at: now.toISOString(),
        cutoff_utc: cutoff.toISOString(),
        escalated_count: 0,
        missing_recipient_count: 0,
        escalated_payment_ids: [],
        missing_recipient_payment_ids: []
      };
    }

    const recipientsByAssociation = new Map();
    const escalatedIds = [];
    const missingRecipientIds = [];

    for (const payment of overduePayments) {
      const assocId = shopAssociationId(payment.Shop);
      if (!recipientsByAssociation.has(assocId)) {
        const officers = await db.Users.findAll({
          where: { association_id: assocId, status: 'ACTIVE' },
          attributes: ['id'],
          include: [{
            association: 'roles',
            required: true,
            attributes: [],
            where: { role_code: 'FINANCE_OFFICER', status: 'ACTIVE' },
            through: { attributes: [] },
            include: [{
              association: 'permissions',
              required: true,
              attributes: [],
              where: { permission_code: 'shop_payments.verify' },
              through: { attributes: [] }
            }]
          }],
          transaction
        });
        recipientsByAssociation.set(assocId, [...new Set(officers.map(user => String(user.id)))]);
      }

      const recipientIds = recipientsByAssociation.get(assocId);
      if (!recipientIds.length) {
        await writeAdvanceAudit(
          actorUserId ?? payment.submitted_by,
          'SHOP_ADVANCE_ESCALATION_MISSING_RECIPIENT',
          'shop_advance_payments',
          payment.id,
          {
            association_id: assocId,
            shop_id: String(payment.shop_id),
            payment_reference_number: payment.payment_reference_number,
            cutoff_utc: cutoff.toISOString()
          },
          transaction
        );
        missingRecipientIds.push(String(payment.id));
        continue;
      }

      const notification = await db.Notifications.create({
        notification_type: 'SHOP_ADVANCE_VERIFICATION_OVERDUE',
        title: 'Shop advance payment verification overdue (>24h)',
        message: JSON.stringify({
          shop_advance_payment_id: String(payment.id),
          shop_advance_id: String(payment.shop_advance_id),
          shop_id: String(payment.shop_id),
          shop_name: payment.Shop.shop_name || null,
          payment_reference_number: payment.payment_reference_number,
          payment_amount: String(payment.payment_amount),
          created_at: payment.created_at
        }),
        related_entity_type: 'shop_advance_payment',
        related_entity_id: payment.id,
        priority: 'HIGH',
        created_by: actorUserId,
        created_at: now,
        updated_at: now
      }, { transaction });

      await db.NotificationRecipients.bulkCreate(
        recipientIds.map(userId => ({
          notification_id: notification.id,
          user_id: userId,
          created_at: now,
          updated_at: now
        })),
        { transaction }
      );

      await payment.update({
        escalation_notified_at: now,
        updated_at: now
      }, { transaction });

      await writeAdvanceAudit(
        actorUserId ?? payment.submitted_by,
        'SHOP_ADVANCE_VERIFICATION_ESCALATED',
        'shop_advance_payments',
        payment.id,
        {
          notification_id: String(notification.id),
          recipient_user_ids: recipientIds,
          escalation_notified_at: now.toISOString()
        },
        transaction
      );

      escalatedIds.push(String(payment.id));
    }

    return {
      checked_at: now.toISOString(),
      cutoff_utc: cutoff.toISOString(),
      escalated_count: escalatedIds.length,
      missing_recipient_count: missingRecipientIds.length,
      escalated_payment_ids: escalatedIds,
      missing_recipient_payment_ids: missingRecipientIds
    };
  });
}

module.exports = {
  calculateShopAdvancesForIssuedOrder,
  submitShopAdvancePayment,
  verifyShopAdvancePayment,
  escalateOverdueAdvanceVerifications
};
