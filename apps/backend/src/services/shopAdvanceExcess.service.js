'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const { fail, recordId, format, money } = require('./financeValues');
const { shopScopeInclude, shopAssociationId } = require('./shopAssociationScope');

const RESOLUTION_TYPES = new Set(['NEXT_PO_ADJUSTMENT', 'REFUND']);
const REFUND_METHODS = new Set(['CASH', 'BANK_TRANSFER']);
const COMMITTEE_RECOMMENDATIONS = new Set(['RECOMMEND_APPROVE', 'RECOMMEND_REJECT', 'COMMENT']);
const ACTIVE_EXCESS_STATUSES = [
  'REQUESTED',
  'APPROVED',
  'ADJUSTMENT_AVAILABLE',
  'ADJUSTMENT_APPLIED',
  'REFUND_EXECUTED',
  'REFUNDED'
];

async function writePhaseBAudit(actorUserId, actionType, entityType, entityId, newValues, transaction, oldValues = null) {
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

function parseDateYmd(value, label) {
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    fail(`${label} must be a valid YYYY-MM-DD date.`);
  }
  return new Date(value);
}

/**
 * Computes eligible excess cents for a ShopAdvances row, excluding any excess
 * already absorbed by a SETTLED original PO liability.
 */
async function computeEligibleExcessCents(advance, transaction) {
  const paidCents = money(String(advance.verified_paid_amount));
  const requiredCents = money(String(advance.required_advance_amount));
  const rawExcess = paidCents > requiredCents ? paidCents - requiredCents : 0n;
  if (rawExcess <= 0n) return 0n;

  const settledLiability = await db.ShopPOLiabilities.findOne({
    where: {
      shop_id: advance.shop_id,
      purchase_order_id: advance.purchase_order_id,
      status: 'SETTLED'
    },
    attributes: ['id', 'verified_advance_amount', 'status'],
    transaction
  });

  if (!settledLiability) return rawExcess;

  const liabilityAdvanceCents = money(String(settledLiability.verified_advance_amount));
  if (liabilityAdvanceCents <= requiredCents) return rawExcess;

  const absorbedExcess = liabilityAdvanceCents - requiredCents;
  return rawExcess > absorbedExcess ? rawExcess - absorbedExcess : 0n;
}

async function loadScopedAdvance(advanceId, associationId, transaction, lock = false) {
  const advance = await db.ShopAdvances.findByPk(advanceId, {
    include: [shopScopeInclude({ attributes: ['shop_name', 'shop_code'] })],
    transaction,
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {})
  });
  if (!advance) fail('Shop advance record not found.', 404);
  if (shopAssociationId(advance.Shop) !== String(associationId)) {
    fail('Access denied outside your association.', 403);
  }
  return advance;
}

async function listExcessShopAdvances(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const advances = await db.ShopAdvances.findAll({
    where: db.sequelize.where(
      db.sequelize.col('verified_paid_amount'),
      Op.gt,
      db.sequelize.col('required_advance_amount')
    ),
    include: [
      shopScopeInclude({
        shopRef: { model: db.Shops },
        attributes: ['shop_code', 'shop_name'],
        associationId
      }),
      {
        model: db.PurchaseOrders,
        required: true,
        attributes: ['id', 'po_number', 'status']
      }
    ],
    order: [['id', 'DESC']]
  });

  const advanceIds = advances.map(a => a.id);
  const requests = advanceIds.length && db.ShopAdvanceExcessRequests?.findAll
    ? await db.ShopAdvanceExcessRequests.findAll({
        where: { shop_advance_id: advanceIds },
        include: [{ model: db.ShopAdvanceRefunds, required: false }],
        order: [['id', 'DESC']]
      })
    : [];

  const requestsByAdvanceId = new Map();
  for (const r of requests) {
    const key = String(r.shop_advance_id);
    if (!requestsByAdvanceId.has(key)) requestsByAdvanceId.set(key, []);
    requestsByAdvanceId.get(key).push(r);
  }

  const items = [];
  for (const adv of advances) {
    const eligibleCents = await computeEligibleExcessCents(adv);
    items.push({
      id: String(adv.id),
      shop_id: String(adv.shop_id),
      shop_code: adv.Shop?.shop_code ?? null,
      shop_name: adv.Shop?.shop_name ?? null,
      purchase_order_id: String(adv.purchase_order_id),
      po_number: adv.PurchaseOrder?.po_number ?? null,
      required_advance_amount: String(adv.required_advance_amount),
      verified_paid_amount: String(adv.verified_paid_amount),
      eligible_excess_amount: format(eligibleCents, 2),
      currency: 'LKR',
      excess_requests: requestsByAdvanceId.get(String(adv.id)) || []
    });
  }
  return { items };
}

async function createExcessRequest(req) {
  const advanceId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const { resolution_type: resolutionType, idempotency_key: idempotencyKey, remarks } = req.body || {};

  if (!RESOLUTION_TYPES.has(resolutionType)) {
    fail('resolution_type must be NEXT_PO_ADJUSTMENT or REFUND.');
  }
  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(idempotencyKey)) {
    fail('A valid idempotency_key (8-100 alphanumeric/dash/underscore chars) is required.');
  }
  if (remarks !== undefined && remarks !== null && (typeof remarks !== 'string' || remarks.length > 2000)) {
    fail('Invalid remarks.');
  }

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const advance = await loadScopedAdvance(advanceId, associationId, transaction, true);
    const existingByKey = await db.ShopAdvanceExcessRequests.findOne({
      where: { idempotency_key: idempotencyKey },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (existingByKey) {
      if (String(existingByKey.shop_advance_id) !== String(advanceId) || existingByKey.resolution_type !== resolutionType) {
        fail('Idempotency key conflict with a different excess request payload.', 409);
      }
      return existingByKey;
    }

    const eligibleCents = await computeEligibleExcessCents(advance, transaction);
    if (eligibleCents <= 0n) {
      fail('No eligible excess advance amount is available for resolution.', 409);
    }

    const activeExisting = await db.ShopAdvanceExcessRequests.findOne({
      where: {
        shop_advance_id: advance.id,
        status: { [Op.in]: ACTIVE_EXCESS_STATUSES }
      },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (activeExisting) {
      fail('An active or completed excess resolution already exists for this shop advance.', 409);
    }

    const created = await db.ShopAdvanceExcessRequests.create({
      shop_advance_id: advance.id,
      shop_id: advance.shop_id,
      resolution_type: resolutionType,
      excess_amount: format(eligibleCents, 2),
      status: 'REQUESTED',
      requested_by: actorId,
      approval_remarks: remarks ? remarks.trim() : null,
      idempotency_key: idempotencyKey,
      created_at: now,
      updated_at: now
    }, { transaction });

    await writePhaseBAudit(
      actorId,
      'SHOP_ADVANCE_EXCESS_REQUESTED',
      'shop_advance_excess_requests',
      created.id,
      {
        shop_advance_id: String(advance.id),
        shop_id: String(advance.shop_id),
        resolution_type: resolutionType,
        excess_amount: format(eligibleCents, 2),
        status: 'REQUESTED'
      },
      transaction
    );

    return created;
  });
}

async function recordCommitteeReview(req) {
  const requestId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const { recommendation, comment } = req.body || {};

  if (!COMMITTEE_RECOMMENDATIONS.has(recommendation)) {
    fail('recommendation must be RECOMMEND_APPROVE, RECOMMEND_REJECT, or COMMENT.');
  }
  if (typeof comment !== 'string' || !comment.trim() || comment.trim().length > 2000) {
    fail('A non-empty committee comment (max 2000 chars) is required.');
  }

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const request = await db.ShopAdvanceExcessRequests.findByPk(requestId, {
      include: [shopScopeInclude()],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) fail('Excess advance request not found.', 404);
    if (shopAssociationId(request.Shop) !== String(associationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (request.status !== 'REQUESTED') {
      fail('Committee review comments can only be recorded before Finance Officer decision.', 409);
    }

    await request.update({
      committee_recommendation: recommendation,
      committee_comment: comment.trim(),
      committee_reviewed_by: actorId,
      committee_reviewed_at: now,
      updated_at: now
    }, { transaction });

    await writePhaseBAudit(
      actorId,
      'SHOP_ADVANCE_COMMITTEE_REVIEWED',
      'shop_advance_excess_requests',
      request.id,
      {
        committee_recommendation: recommendation,
        committee_comment: comment.trim(),
        status: request.status
      },
      transaction
    );

    return request;
  });
}

async function decideExcessRequest(req) {
  const requestId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const { decision, approval_remarks: approvalRemarks } = req.body || {};

  if (!['APPROVE', 'REJECT'].includes(decision)) {
    fail('decision must be APPROVE or REJECT.');
  }
  const trimmedRemarks = typeof approvalRemarks === 'string' ? approvalRemarks.trim() : '';
  if (decision === 'REJECT' && !trimmedRemarks) {
    fail('approval_remarks is required when rejecting an excess advance request.');
  }
  if (trimmedRemarks.length > 2000) {
    fail('approval_remarks cannot exceed 2000 characters.');
  }

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const request = await db.ShopAdvanceExcessRequests.findByPk(requestId, {
      include: [shopScopeInclude()],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) fail('Excess advance request not found.', 404);
    if (shopAssociationId(request.Shop) !== String(associationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (request.status !== 'REQUESTED') {
      fail('Excess advance request has already been decided.', 409);
    }
    if (String(request.requested_by) === String(actorId)) {
      fail('Maker-checker violation: requester cannot approve or reject their own request.', 403);
    }

    let nextStatus = 'REJECTED';
    let shopCreditId = null;

    if (decision === 'APPROVE') {
      if (request.resolution_type === 'NEXT_PO_ADJUSTMENT') {
        const credit = await db.ShopCredits.create({
          shop_id: request.shop_id,
          credit_reference: `ADV-EXCESS-${request.id}`,
          original_amount: request.excess_amount,
          available_amount: request.excess_amount,
          credit_source: 'SHOP_ADVANCE_EXCESS',
          source_reference_id: request.shop_advance_id,
          status: 'AVAILABLE',
          issued_at: now,
          remarks: trimmedRemarks || `Approved excess advance credit for advance #${request.shop_advance_id}`,
          created_at: now,
          updated_at: now
        }, { transaction });

        await db.ShopAccountTransactions.create({
          shop_id: request.shop_id,
          shop_credit_id: credit.id,
          transaction_type: 'ADVANCE_EXCESS_CREDITED',
          direction: 'CREDIT',
          amount: request.excess_amount,
          balance_after: request.excess_amount,
          transfer_reference: credit.credit_reference,
          description: `Approved excess advance credit #${credit.credit_reference}`,
          transaction_at: now,
          recorded_by: actorId,
          created_at: now,
          updated_at: now
        }, { transaction });

        shopCreditId = credit.id;
        nextStatus = 'ADJUSTMENT_AVAILABLE';
      } else {
        nextStatus = 'APPROVED';
      }
    }

    await request.update({
      status: nextStatus,
      shop_credit_id: shopCreditId,
      approved_by: actorId,
      approved_at: now,
      approval_remarks: trimmedRemarks || null,
      updated_at: now
    }, { transaction });

    await writePhaseBAudit(
      actorId,
      decision === 'APPROVE' ? 'SHOP_ADVANCE_EXCESS_APPROVED' : 'SHOP_ADVANCE_EXCESS_REJECTED',
      'shop_advance_excess_requests',
      request.id,
      {
        decision,
        status: nextStatus,
        shop_credit_id: shopCreditId ? String(shopCreditId) : null,
        approval_remarks: trimmedRemarks || null
      },
      transaction,
      { status: 'REQUESTED' }
    );

    return request;
  });
}

async function applyExcessAdjustment(req) {
  const requestId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const targetPurchaseOrderId = recordId(req.body?.target_purchase_order_id);

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const request = await db.ShopAdvanceExcessRequests.findByPk(requestId, {
      include: [
        shopScopeInclude(),
        { association: 'ShopAdvance', attributes: ['id', 'purchase_order_id'], required: true }
      ],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) fail('Excess advance request not found.', 404);
    if (shopAssociationId(request.Shop) !== String(associationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (request.resolution_type !== 'NEXT_PO_ADJUSTMENT' || request.status !== 'ADJUSTMENT_AVAILABLE') {
      fail('Only an approved ADJUSTMENT_AVAILABLE request can be applied.', 409);
    }
    if (String(targetPurchaseOrderId) === String(request.ShopAdvance.purchase_order_id)) {
      fail('Adjustment must be applied to a subsequent purchase order, not the original PO.', 409);
    }

    const credit = await db.ShopCredits.findByPk(request.shop_credit_id, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!credit || credit.status !== 'AVAILABLE') {
      fail('Approved shop credit is no longer available.', 409);
    }

    const liability = await db.ShopPOLiabilities.findOne({
      where: { shop_id: request.shop_id, purchase_order_id: targetPurchaseOrderId },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!liability) {
      fail('Target purchase order liability for this shop not found.', 404);
    }

    const creditCents = money(String(credit.available_amount));
    const outstandingCents = money(String(liability.outstanding_amount));
    if (outstandingCents < creditCents) {
      fail('Target purchase order outstanding liability is less than the full adjustment credit.', 409);
    }

    const newPaidCents = money(String(liability.total_paid_amount)) + creditCents;
    const newOutstandingCents = outstandingCents - creditCents;
    const nextLiabilityStatus = newOutstandingCents === 0n ? 'SETTLED' : 'PARTIALLY_PAID';

    await credit.update({
      available_amount: '0.00',
      status: 'CONSUMED',
      updated_at: now
    }, { transaction });

    await liability.update({
      total_paid_amount: format(newPaidCents, 2),
      outstanding_amount: format(newOutstandingCents, 2),
      status: nextLiabilityStatus,
      updated_at: now
    }, { transaction });

    await db.ShopAccountTransactions.create({
      shop_id: request.shop_id,
      shop_credit_id: credit.id,
      shop_po_liability_id: liability.id,
      transaction_type: 'ADVANCE_ADJUSTMENT_APPLIED',
      direction: 'DEBIT',
      amount: format(creditCents, 2),
      balance_after: format(newOutstandingCents, 2),
      transfer_reference: credit.credit_reference,
      description: `Applied excess advance credit ${credit.credit_reference} to PO #${targetPurchaseOrderId}`,
      transaction_at: now,
      recorded_by: actorId,
      created_at: now,
      updated_at: now
    }, { transaction });

    await request.update({
      status: 'ADJUSTMENT_APPLIED',
      target_purchase_order_id: targetPurchaseOrderId,
      target_po_liability_id: liability.id,
      updated_at: now
    }, { transaction });

    await writePhaseBAudit(
      actorId,
      'SHOP_ADVANCE_ADJUSTMENT_APPLIED',
      'shop_advance_excess_requests',
      request.id,
      {
        shop_credit_id: String(credit.id),
        target_purchase_order_id: String(targetPurchaseOrderId),
        target_po_liability_id: String(liability.id),
        applied_amount: format(creditCents, 2),
        new_outstanding_amount: format(newOutstandingCents, 2)
      },
      transaction
    );

    return { request, credit, liability };
  });
}

async function executeExcessRefund(req) {
  const requestId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const {
    refund_method: refundMethod,
    refund_reference_number: refundRef,
    refund_date: refundDateStr,
    proof_reference: proofRef,
    recipient_name: recipientName,
    recipient_identification: recipientId,
    proof_notes: proofNotes
  } = req.body || {};

  if (!REFUND_METHODS.has(refundMethod)) {
    fail('refund_method must be CASH or BANK_TRANSFER.');
  }
  if (typeof refundRef !== 'string' || !/^[A-Za-z0-9_-]{3,60}$/.test(refundRef)) {
    fail('Invalid refund_reference_number.');
  }
  const refundDate = parseDateYmd(refundDateStr, 'refund_date');
  if (typeof proofRef !== 'string' || !proofRef.trim() || proofRef.trim().length > 120) {
    fail('Mandatory proof_reference is required for refund execution.');
  }
  if (refundMethod === 'CASH') {
    if (typeof recipientName !== 'string' || !recipientName.trim() || recipientName.trim().length > 120) {
      fail('recipient_name is required for CASH refund execution.');
    }
    if (typeof recipientId !== 'string' || !recipientId.trim() || recipientId.trim().length > 120) {
      fail('recipient_identification is required for CASH refund execution.');
    }
  }

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const request = await db.ShopAdvanceExcessRequests.findByPk(requestId, {
      include: [shopScopeInclude()],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) fail('Excess advance request not found.', 404);
    if (shopAssociationId(request.Shop) !== String(associationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (request.resolution_type !== 'REFUND' || request.status !== 'APPROVED') {
      fail('Only an APPROVED REFUND request can be executed.', 409);
    }

    const dupRef = await db.ShopAdvanceRefunds.findOne({
      where: { refund_reference_number: refundRef },
      transaction
    });
    if (dupRef) fail('Duplicate refund_reference_number.', 409);

    const refund = await db.ShopAdvanceRefunds.create({
      excess_request_id: request.id,
      shop_advance_id: request.shop_advance_id,
      shop_id: request.shop_id,
      refund_method: refundMethod,
      refund_amount: request.excess_amount,
      refund_reference_number: refundRef,
      proof_reference: proofRef.trim(),
      recipient_name: recipientName ? recipientName.trim() : null,
      recipient_identification: recipientId ? recipientId.trim() : null,
      refund_date: refundDate,
      proof_notes: proofNotes ? String(proofNotes).trim() : null,
      executed_by: actorId,
      executed_at: now,
      verification_status: 'PENDING_VERIFICATION',
      created_at: now,
      updated_at: now
    }, { transaction });

    await request.update({
      status: 'REFUND_EXECUTED',
      updated_at: now
    }, { transaction });

    await writePhaseBAudit(
      actorId,
      'SHOP_ADVANCE_REFUND_EXECUTED',
      'shop_advance_refunds',
      refund.id,
      {
        excess_request_id: String(request.id),
        refund_method: refundMethod,
        refund_amount: request.excess_amount,
        refund_reference_number: refundRef,
        proof_reference: proofRef.trim(),
        verification_status: 'PENDING_VERIFICATION'
      },
      transaction
    );

    return { request, refund };
  });
}

async function verifyExcessRefund(req) {
  const refundId = recordId(req.params.id);
  const associationId = recordId(req.associationId ?? req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const { decision, verification_remarks: verificationRemarks } = req.body || {};

  if (!['VERIFIED', 'REJECTED'].includes(decision)) {
    fail('decision must be VERIFIED or REJECTED.');
  }
  const trimmedRemarks = typeof verificationRemarks === 'string' ? verificationRemarks.trim() : '';
  if (decision === 'REJECTED' && !trimmedRemarks) {
    fail('verification_remarks is required when rejecting a refund verification.');
  }

  const now = new Date();
  return db.sequelize.transaction(async transaction => {
    const refund = await db.ShopAdvanceRefunds.findByPk(refundId, {
      include: [shopScopeInclude()],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!refund) fail('Shop advance refund not found.', 404);
    if (shopAssociationId(refund.Shop) !== String(associationId)) {
      fail('Access denied outside your association.', 403);
    }
    if (refund.verification_status !== 'PENDING_VERIFICATION') {
      fail('Refund verification has already been finalized.', 409);
    }
    if (String(refund.executed_by) === String(actorId)) {
      fail('Maker-checker violation: refund executor cannot verify their own refund.', 403);
    }

    const request = await db.ShopAdvanceExcessRequests.findByPk(refund.excess_request_id, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) fail('Parent excess advance request not found.', 404);

    const nextRefundStatus = decision === 'VERIFIED' ? 'REFUNDED' : 'REJECTED';
    const nextRequestStatus = decision === 'VERIFIED' ? 'REFUNDED' : 'VERIFICATION_REJECTED';

    await refund.update({
      verification_status: nextRefundStatus,
      verified_by: actorId,
      verified_at: now,
      verification_remarks: trimmedRemarks || null,
      updated_at: now
    }, { transaction });

    await request.update({
      status: nextRequestStatus,
      updated_at: now
    }, { transaction });

    if (decision === 'VERIFIED') {
      await db.ShopAccountTransactions.create({
        shop_id: refund.shop_id,
        transaction_type: 'SHOP_ADVANCE_REFUNDED',
        direction: 'DEBIT',
        amount: refund.refund_amount,
        transfer_reference: refund.refund_reference_number,
        description: `Verified ${refund.refund_method} excess advance refund ${refund.refund_reference_number}`,
        transaction_at: now,
        recorded_by: actorId,
        created_at: now,
        updated_at: now
      }, { transaction });
    }

    await writePhaseBAudit(
      actorId,
      decision === 'VERIFIED' ? 'SHOP_ADVANCE_REFUND_VERIFIED' : 'SHOP_ADVANCE_REFUND_REJECTED',
      'shop_advance_refunds',
      refund.id,
      {
        verification_status: nextRefundStatus,
        request_status: nextRequestStatus,
        verification_remarks: trimmedRemarks || null
      },
      transaction,
      { verification_status: 'PENDING_VERIFICATION' }
    );

    return { refund, request };
  });
}

module.exports = {
  computeEligibleExcessCents,
  listExcessShopAdvances,
  createExcessRequest,
  recordCommitteeReview,
  decideExcessRequest,
  applyExcessAdjustment,
  executeExcessRefund,
  verifyExcessRefund
};
