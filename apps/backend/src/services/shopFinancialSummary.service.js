'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const { fail, recordId, money, format } = require('./financeValues');

function maxTimestampMs(rows, fields = ['updated_at']) {
  let latest = null;
  for (const row of rows || []) {
    for (const field of fields) {
      const value = row?.[field];
      if (!value) continue;
      const ms = new Date(value).getTime();
      if (!Number.isNaN(ms) && (latest === null || ms > latest)) latest = ms;
    }
  }
  return latest;
}

// Read-only completeness & freshness diagnostic inside the same REPEATABLE READ snapshot.
// Never calculates reversal netting and never authorizes exposing an unverified balance.
async function assessShopLiabilityCompleteness(shopId, { transaction } = {}) {
  const liabilities = await db.ShopPOLiabilities.findAll({
    where: { shop_id: shopId },
    include: [{ model: db.PurchaseOrders, required: false, attributes: ['id', 'status', 'updated_at'] }],
    attributes: [
      'id', 'purchase_order_id', 'allocated_goods_value', 'allocated_transport_amount',
      'other_charges', 'total_liability', 'verified_advance_amount', 'total_paid_amount',
      'outstanding_amount', 'status', 'last_calculated_at'
    ],
    transaction,
  });

  const activeIssuedAllocations = await db.PurchaseOrderAllocations.findAll({
    where: { shop_id: shopId, status: 'ACTIVE' },
    attributes: ['id', 'po_item_id', 'updated_at'],
    include: [{
      association: 'purchaseOrderItem',
      required: true,
      attributes: ['id', 'purchase_order_id'],
      include: [{
        association: 'purchaseOrder',
        required: true,
        where: { status: 'ISSUED' },
        attributes: ['id', 'status', 'updated_at'],
      }],
    }],
    transaction,
  });

  const liabilityByPoId = new Map(liabilities.map(row => [recordId(row.purchase_order_id), row]));
  const missingLiabilityPoIds = [];
  const issuedAllocationIds = [];
  const issuedPoIdsSet = new Set(liabilities.map(row => recordId(row.purchase_order_id)));
  const allocUpdateByPoId = new Map();

  for (const alloc of activeIssuedAllocations) {
    const allocId = recordId(alloc.id);
    const po = alloc.purchaseOrderItem?.purchaseOrder;
    const poId = recordId(alloc.purchaseOrderItem?.purchase_order_id ?? po?.id);
    issuedAllocationIds.push(allocId);
    issuedPoIdsSet.add(poId);
    if (!liabilityByPoId.has(poId) && !missingLiabilityPoIds.includes(poId)) {
      missingLiabilityPoIds.push(poId);
    }
    const prev = allocUpdateByPoId.get(poId) ?? null;
    const cur = maxTimestampMs([alloc, po], ['updated_at']);
    if (cur !== null && (prev === null || cur > prev)) allocUpdateByPoId.set(poId, cur);
  }

  const allPoIds = [...issuedPoIdsSet];
  const openRevisions = allPoIds.length ? await db.PurchaseOrderRevisions.findAll({
    where: { purchase_order_id: allPoIds, status: { [Op.in]: ['DRAFT', 'PENDING', 'PROPOSED'] } },
    attributes: ['id', 'purchase_order_id'],
    transaction,
  }) : [];

  const transportAllocations = issuedAllocationIds.length ? await db.TransportChargeAllocations.findAll({
    where: { po_allocation_id: issuedAllocationIds },
    attributes: ['id', 'po_allocation_id', 'updated_at'],
    include: [{
      model: db.PurchaseOrderAllocations,
      required: true,
      attributes: ['id'],
      include: [{ association: 'purchaseOrderItem', required: true, attributes: ['purchase_order_id'] }],
    }],
    transaction,
  }) : [];

  const pendingTransportCharges = allPoIds.length ? await db.TransportCharges.findAll({
    where: { purchase_order_id: allPoIds, status: 'PENDING' },
    attributes: ['id', 'purchase_order_id'],
    transaction,
  }) : [];

  const advances = allPoIds.length ? await db.ShopAdvances.findAll({
    where: { shop_id: shopId, purchase_order_id: allPoIds },
    attributes: ['id', 'purchase_order_id', 'status', 'updated_at'],
    transaction,
  }) : [];

  const advancePayments = advances.length ? await db.ShopAdvancePayments.findAll({
    where: { shop_advance_id: advances.map(a => recordId(a.id)), shop_id: shopId },
    attributes: ['id', 'shop_advance_id', 'verification_status', 'updated_at'],
    transaction,
  }) : [];

  const openExcessRequests = await db.ShopAdvanceExcessRequests.findAll({
    where: { shop_id: shopId, status: { [Op.in]: ['REQUESTED', 'APPROVED', 'ADJUSTMENT_AVAILABLE', 'REFUND_EXECUTED'] } },
    attributes: ['id', 'shop_advance_id', 'status'],
    transaction,
  });

  const shopPayments = await db.ShopPaymentTransactions.findAll({
    where: { shop_id: shopId, verification_status: { [Op.in]: ['PENDING', 'VERIFIED'] } },
    attributes: ['id', 'payment_amount', 'verification_status'],
    transaction,
  });
  const paymentIds = shopPayments.map(p => recordId(p.id));
  const shopPaymentAllocs = paymentIds.length ? await db.ShopPaymentAllocations.findAll({
    where: { shop_payment_transaction_id: paymentIds },
    include: [{ model: db.ShopPOLiabilities, required: true, where: { shop_id: shopId }, attributes: ['id'] }],
    attributes: ['id', 'shop_payment_transaction_id', 'shop_po_liability_id', 'allocated_amount'],
    transaction,
  }) : [];
  const paymentStatusById = new Map(shopPayments.map(p => [recordId(p.id), p.verification_status]));
  const allocSumByPayment = new Map();
  const verifiedPaidByLiability = new Map();
  for (const row of shopPaymentAllocs) {
    const payId = recordId(row.shop_payment_transaction_id);
    const liabId = recordId(row.shop_po_liability_id);
    const cents = money(String(row.allocated_amount));
    allocSumByPayment.set(payId, (allocSumByPayment.get(payId) ?? 0n) + cents);
    if (paymentStatusById.get(payId) === 'VERIFIED') {
      verifiedPaidByLiability.set(liabId, (verifiedPaidByLiability.get(liabId) ?? 0n) + cents);
    }
  }
  const unreconciledPaymentIds = shopPayments
    .filter(p => allocSumByPayment.get(recordId(p.id)) !== money(String(p.payment_amount)))
    .map(p => recordId(p.id));

  const liabilityIds = liabilities.map(l => recordId(l.id));
  const excessCreditsApplied = liabilityIds.length ? await db.ShopAccountTransactions.findAll({
    where: {
      shop_id: shopId,
      shop_po_liability_id: liabilityIds,
      transaction_type: 'ADVANCE_ADJUSTMENT_APPLIED',
    },
    attributes: ['id', 'shop_po_liability_id', 'amount'],
    transaction,
  }) : [];
  for (const txRow of excessCreditsApplied) {
    const liabId = recordId(txRow.shop_po_liability_id);
    verifiedPaidByLiability.set(liabId, (verifiedPaidByLiability.get(liabId) ?? 0n) + money(String(txRow.amount)));
  }

  const allShopTx = await db.ShopPaymentTransactions.findAll({
    where: { shop_id: shopId },
    attributes: ['id'],
    transaction,
  });
  const allShopAllocs = allShopTx.length ? await db.ShopPaymentAllocations.findAll({
    where: { shop_payment_transaction_id: allShopTx.map(p => recordId(p.id)) },
    attributes: ['id'],
    transaction,
  }) : [];
  const reversals = allShopAllocs.length ? await db.ShopPaymentAllocationReversals.findAll({
    where: { shop_payment_allocation_id: allShopAllocs.map(a => recordId(a.id)) },
    attributes: ['id'],
    transaction,
  }) : [];

  const discrepancies = await db.DeliveryDiscrepancies.findAll({
    attributes: ['id'],
    include: [{
      association: 'shopReceiptItem',
      required: true,
      attributes: [],
      include: [{
        association: 'shopReceipt',
        required: true,
        where: { shop_id: shopId },
        attributes: [],
      }],
    }],
    transaction,
  });

  const advancePoById = new Map(advances.map(a => [recordId(a.id), recordId(a.purchase_order_id)]));
  const missingCalculationPoIds = [];
  const staleLiabilityPoIds = [];
  const timestampOverwriteRiskPoIds = [];
  const arithmeticMismatchIds = [];
  const ledgerMismatchIds = [];
  const otherChargesLiabilityIds = [];

  for (const liab of liabilities) {
    const liabId = recordId(liab.id);
    const poId = recordId(liab.purchase_order_id);
    const calcMs = liab.last_calculated_at ? new Date(liab.last_calculated_at).getTime() : NaN;
    if (Number.isNaN(calcMs)) {
      missingCalculationPoIds.push(poId);
    } else {
      const poMs = maxTimestampMs([liab.PurchaseOrder], ['updated_at']);
      const allocMs = allocUpdateByPoId.get(poId) ?? null;
      const transportMs = maxTimestampMs(
        transportAllocations.filter(ta =>
          recordId(ta.PurchaseOrderAllocation?.purchaseOrderItem?.purchase_order_id) === poId
        ),
        ['updated_at']
      );
      const advMs = maxTimestampMs(
        advances.filter(a => recordId(a.purchase_order_id) === poId),
        ['updated_at']
      );
      const advPayMs = maxTimestampMs(
        advancePayments.filter(ap => advancePoById.get(recordId(ap.shop_advance_id)) === poId),
        ['updated_at']
      );
      const latestUpstream = [poMs, allocMs, transportMs, advMs, advPayMs]
        .filter(ms => ms !== null)
        .reduce((max, ms) => (max === null || ms > max ? ms : max), null);
      if (latestUpstream !== null && latestUpstream > calcMs) {
        staleLiabilityPoIds.push(poId);
      }
    }

    const goods = money(String(liab.allocated_goods_value));
    const transport = money(String(liab.allocated_transport_amount));
    const otherCharges = money(String(liab.other_charges));
    const total = money(String(liab.total_liability));
    const advance = money(String(liab.verified_advance_amount));
    const paid = money(String(liab.total_paid_amount));
    const outstanding = money(String(liab.outstanding_amount));
    if (paid > 0n) timestampOverwriteRiskPoIds.push(poId);
    if (otherCharges !== 0n) otherChargesLiabilityIds.push(liabId);

    const expectedTotal = goods + transport + otherCharges;
    const rawOutstanding = expectedTotal - advance - paid;
    const expectedOutstanding = rawOutstanding > 0n ? rawOutstanding : 0n;
    if (total !== expectedTotal || outstanding !== expectedOutstanding) {
      arithmeticMismatchIds.push(liabId);
    }
    if ((verifiedPaidByLiability.get(liabId) ?? 0n) !== paid) {
      ledgerMismatchIds.push(liabId);
    }
  }

  const sourceCoverageComplete = missingLiabilityPoIds.length === 0 && openRevisions.length === 0;
  const allocationLifecycleComplete = unreconciledPaymentIds.length === 0;
  const projectionFresh =
    missingCalculationPoIds.length === 0 &&
    staleLiabilityPoIds.length === 0 &&
    timestampOverwriteRiskPoIds.length === 0;
  const reconciliationComplete =
    arithmeticMismatchIds.length === 0 &&
    ledgerMismatchIds.length === 0 &&
    pendingTransportCharges.length === 0 &&
    openExcessRequests.length === 0;
  const reversalsAndCorrectionsClear =
    reversals.length === 0 &&
    discrepancies.length === 0 &&
    otherChargesLiabilityIds.length === 0;

  return {
    snapshot_isolation: 'REPEATABLE READ',
    technical_checks_passed:
      sourceCoverageComplete &&
      allocationLifecycleComplete &&
      projectionFresh &&
      reconciliationComplete &&
      reversalsAndCorrectionsClear,
    can_expose_liability_total: false,
    source_coverage: {
      complete: sourceCoverageComplete,
      issued_po_count: allPoIds.length,
      calculated_liability_count: liabilities.length,
      missing_liability_po_ids: missingLiabilityPoIds,
      open_revision_ids: openRevisions.map(r => recordId(r.id)),
    },
    allocation_lifecycle: {
      complete: allocationLifecycleComplete,
      unreconciled_payment_ids: unreconciledPaymentIds,
    },
    projection_freshness: {
      fresh: projectionFresh,
      missing_calculation_po_ids: missingCalculationPoIds,
      stale_liability_po_ids: staleLiabilityPoIds,
      timestamp_overwrite_risk_po_ids: timestampOverwriteRiskPoIds,
    },
    reconciliation_completion: {
      complete: reconciliationComplete,
      arithmetic_mismatch_ids: arithmeticMismatchIds,
      ledger_mismatch_ids: ledgerMismatchIds,
      pending_transport_po_ids: pendingTransportCharges.map(t => recordId(t.purchase_order_id)),
      open_excess_request_ids: openExcessRequests.map(r => recordId(r.id)),
    },
    reversals_and_corrections: {
      clear: reversalsAndCorrectionsClear,
      reversal_count: reversals.length,
      discrepancy_count: discrepancies.length,
      other_charges_liability_ids: otherChargesLiabilityIds,
    },
    policy_authority: {
      authorized: false,
      missing_decisions: ['PD-019', 'PD-022', 'PD-029/D6', 'COMPLETENESS_CUTOFF_POLICY'],
      reason: 'Business policy authorization is required before exposing active shop-wide liability totals or payment_guidance.',
    },
  };
}

// Gross pending allocations are reported separately. No reversal netting or
// liability completeness is inferred from the presence of stored rows.
async function getShopFinancialSummary(req) {
  const scope = req.accessScope;
  if (!scope?.associationId || scope.shopOwnerStatus !== 'OPERATIONAL' ||
      !Array.isArray(scope.shopIds) || scope.shopIds.length !== 1) {
    fail('Shop financial summary is unavailable.', 403);
  }
  const shopId = recordId(scope.shopIds[0]);
  return db.sequelize.transaction({
    isolationLevel: db.Sequelize.Transaction.ISOLATION_LEVELS.REPEATABLE_READ,
    readOnly: true,
  }, async transaction => {
    const payments = await db.ShopPaymentTransactions.findAll({
      where: { shop_id: shopId, verification_status: 'PENDING' },
      attributes: ['id', 'payment_amount'], transaction,
    });
    const ids = payments.map(payment => recordId(payment.id));
    const paymentIds = new Set(ids);
    const rows = ids.length ? await db.ShopPaymentAllocations.findAll({
      where: { shop_payment_transaction_id: ids },
      include: [{ model: db.ShopPOLiabilities, required: true, where: { shop_id: shopId },
        attributes: ['id', 'purchase_order_id'] }],
      attributes: ['id', 'shop_payment_transaction_id', 'shop_po_liability_id', 'allocated_amount'],
      transaction,
    }) : [];
    const reversals = rows.length ? await db.ShopPaymentAllocationReversals.findAll({
      where: { shop_payment_allocation_id: rows.map(row => recordId(row.id)) },
      attributes: ['id', 'shop_payment_allocation_id', 'reversal_amount'], transaction,
    }) : [];
    const unavailable = {
      status: 'unavailable',
      reason: 'Pending allocation evidence is incomplete or contains reversals.',
      by_liability: null,
    };
    let pending = unavailable;
    let grossPending = { status: 'unavailable', by_liability: null };
    let allocationsReconciled = false;
    try {
      const totals = new Map();
      const byPayment = new Map();
      const seen = new Set();
      for (const row of rows) {
        const paymentId = recordId(row.shop_payment_transaction_id);
        const liabilityId = recordId(row.shop_po_liability_id);
        if (!paymentIds.has(paymentId)) throw new Error('Unexpected payment.');
        const key = paymentId + ':' + liabilityId;
        if (seen.has(key)) throw new Error('Duplicate allocation.');
        seen.add(key);
        const cents = money(String(row.allocated_amount));
        if (cents <= 0n) throw new Error('Invalid allocation.');
        totals.set(liabilityId, (totals.get(liabilityId) ?? 0n) + cents);
        byPayment.set(paymentId, (byPayment.get(paymentId) ?? 0n) + cents);
      }
      if (payments.some(payment => !byPayment.has(String(payment.id)) ||
          byPayment.get(String(payment.id)) !== money(String(payment.payment_amount)))) {
        throw new Error('Incomplete allocation evidence.');
      }
      allocationsReconciled = true;
      grossPending = { status: 'available', by_liability: [...totals].map(
        ([shop_po_liability_id, amount]) => ({ shop_po_liability_id, amount: format(amount, 2) })
      ) };
      if (reversals.length === 0) {
        pending = { status: 'available', reason: null, by_liability: grossPending.by_liability };
      }
    } catch {
      pending = unavailable;
    }
    // Preserve linked reversal evidence separately; do not derive a net amount.
    // Unrecognized or malformed references fail closed rather than being omitted.
    let reversalEvidence = { status: 'unavailable', entries: null };
    try {
      const allocationById = new Map(rows.map(row => [recordId(row.id), row]));
      if (allocationById.size !== rows.length) throw new Error('Duplicate allocation ID.');
      const reversalIds = new Set();
      const entries = reversals.map(reversal => {
        const id = recordId(reversal.id);
        const allocationId = recordId(reversal.shop_payment_allocation_id);
        const allocation = allocationById.get(allocationId);
        if (!allocation || reversalIds.has(id)) throw new Error('Invalid reversal reference.');
        reversalIds.add(id);
        const paymentId = recordId(allocation.shop_payment_transaction_id);
        if (!paymentIds.has(paymentId)) throw new Error('Invalid payment reference.');
        const original = money(String(allocation.allocated_amount));
        const reversed = money(String(reversal.reversal_amount));
        if (original <= 0n || reversed <= 0n) throw new Error('Invalid reversal amount.');
        return {
          reversal_id: id,
          shop_payment_transaction_id: paymentId,
          shop_payment_allocation_id: allocationId,
          shop_po_liability_id: recordId(allocation.shop_po_liability_id),
          original_allocation_amount: format(original, 2),
          reversal_amount: format(reversed, 2),
        };
      });
      // If pending evidence itself did not reconcile, an empty reversal list
      // does not establish that all relevant reversal evidence was inspected.
      if (allocationsReconciled) {
        reversalEvidence = { status: 'available', entries };
      }
    } catch {
      reversalEvidence = { status: 'unavailable', entries: null };
    }
    const response = {
      currency: 'LKR',
      liability: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', total: null, paid: null, outstanding: null },
      pending,
      gross_pending: grossPending,
      reversal_evidence: reversalEvidence,
      payment_guidance: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', amount: null },
    };
    const includeCompleteness = req.query?.include_completeness === '1' || req.query?.include_completeness === 'true';
    if (includeCompleteness) {
      response.completeness_evidence = await assessShopLiabilityCompleteness(shopId, { transaction });
    }
    return response;
  });
}

module.exports = { getShopFinancialSummary, assessShopLiabilityCompleteness };
