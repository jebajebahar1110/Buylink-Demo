'use strict';

const DEFAULT_PREFIX = 'P2E2E-';

const SUPPORTED_ENTITY_TYPES = new Set([
  'cycle',
  'purchase_request',
  'change_request',
  'consolidation_run',
  'rfq',
  'quotation',
  'purchase_order',
]);

function normalizePositiveId(id, label = 'record ID') {
  const num = Number(id);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new Error(`Invalid ${label}: must be a positive safe integer.`);
  }
  return num;
}

/**
 * Creates an explicit per-run ledger of synthetic Phase 2 records so future
 * disposable E2E runs can clean up only the exact records they created without
 * ever selecting pre-existing historical rows or non-synthetic domain data.
 */
function createSyntheticCleanupLedger({ runTag, cyclePrefix = DEFAULT_PREFIX } = {}) {
  if (typeof runTag !== 'string' || !runTag.startsWith(cyclePrefix)) {
    throw new Error(`Synthetic ledger runTag must start with "${cyclePrefix}".`);
  }
  if (typeof cyclePrefix !== 'string' || cyclePrefix.length < 4) {
    throw new Error('cyclePrefix must be at least 4 characters.');
  }

  return {
    runTag,
    cyclePrefix,
    createdAt: new Date().toISOString(),
    entries: {
      cycle: new Map(),
      purchase_request: new Map(),
      change_request: new Map(),
      consolidation_run: new Map(),
      rfq: new Map(),
      quotation: new Map(),
      purchase_order: new Map(),
    },
  };
}

function registerSyntheticRecord(ledger, entityType, record) {
  if (!ledger || !SUPPORTED_ENTITY_TYPES.has(entityType)) {
    throw new Error(`Unsupported synthetic ledger entity type: ${String(entityType)}`);
  }
  const id = normalizePositiveId(record?.id, entityType);
  if (entityType === 'cycle') {
    const code = String(record.cycle_code || '');
    if (!code.startsWith(ledger.cyclePrefix) || !code.includes(ledger.runTag)) {
      throw new Error(`Cycle "${code}" does not match synthetic runTag "${ledger.runTag}".`);
    }
    ledger.entries.cycle.set(id, { id, cycle_code: code });
    return id;
  }
  if (entityType === 'rfq' && record.rfq_number != null && typeof record.rfq_number !== 'string') {
    throw new Error('Invalid RFQ number metadata for synthetic ledger.');
  }
  ledger.entries[entityType].set(id, {
    id,
    cycleId: record.cycleId != null ? normalizePositiveId(record.cycleId, 'cycleId') : null,
    code: record.code || record.rfq_number || record.po_number || record.quotation_number || null,
  });
  return id;
}

/**
 * Verifies a candidate row belongs strictly to the active synthetic run ledger
 * and matches synthetic prefixes before allowing cleanup.
 */
function assertEligibleForSyntheticCleanup(ledger, entityType, candidate) {
  if (!ledger || !SUPPORTED_ENTITY_TYPES.has(entityType)) {
    throw new Error(`Entity type "${String(entityType)}" cannot be targeted by synthetic cleanup.`);
  }
  const id = normalizePositiveId(candidate?.id, entityType);
  const registered = ledger.entries[entityType]?.get(id);
  if (!registered) {
    throw new Error(`Refusing cleanup: ${entityType} #${id} is not registered in run ledger "${ledger.runTag}".`);
  }
  if (entityType === 'cycle') {
    const candidateCode = String(candidate?.cycle_code || '');
    if (!candidateCode.startsWith(ledger.cyclePrefix) || candidateCode !== registered.cycle_code) {
      throw new Error(`Refusing cleanup: cycle #${id} ("${candidateCode}") failed synthetic prefix verification.`);
    }
  }
  return true;
}

/**
 * Builds a deterministic reverse-dependency cleanup plan solely from IDs
 * explicitly registered in this run's ledger (never wildcard/prefix scans).
 */
function buildSyntheticCleanupPlan(ledger) {
  if (!ledger) throw new Error('A synthetic cleanup ledger is required.');
  const cycleIds = [...ledger.entries.cycle.keys()];
  const purchaseRequestIds = [...ledger.entries.purchase_request.keys()];
  const changeRequestIds = [...ledger.entries.change_request.keys()];
  const consolidationRunIds = [...ledger.entries.consolidation_run.keys()];
  const rfqIds = [...ledger.entries.rfq.keys()];
  const quotationIds = [...ledger.entries.quotation.keys()];
  const purchaseOrderIds = [...ledger.entries.purchase_order.keys()];

  for (const [id, row] of ledger.entries.cycle.entries()) {
    assertEligibleForSyntheticCleanup(ledger, 'cycle', row);
    if (!cycleIds.includes(id)) throw new Error(`Inconsistent cycle ledger state for #${id}`);
  }

  return {
    runTag: ledger.runTag,
    cycleIds,
    purchaseRequestIds,
    changeRequestIds,
    consolidationRunIds,
    rfqIds,
    quotationIds,
    purchaseOrderIds,
  };
}

/**
 * Executes cleanup for ONLY the IDs explicitly registered in `ledger` after
 * re-checking each registered cycle against `cycle_code === registered.cycle_code`.
 */
async function executeSyntheticCleanup(db, ledger) {
  const plan = buildSyntheticCleanupPlan(ledger);
  const { Op } = require('sequelize');

  return db.sequelize.transaction(async transaction => {
    for (const cycleId of plan.cycleIds) {
      const dbCycle = await db.PurchasingCycles.findByPk(cycleId, {
        attributes: ['id', 'cycle_code'],
        transaction,
      });
      if (!dbCycle) {
        throw new Error(`Refusing cleanup: registered cycle #${cycleId} was not found.`);
      }
      assertEligibleForSyntheticCleanup(ledger, 'cycle', dbCycle);
    }

    if (plan.purchaseOrderIds.length) {
      if (db.ShopAdvances?.findAll) {
        const advances = await db.ShopAdvances.findAll({
          where: { purchase_order_id: { [Op.in]: plan.purchaseOrderIds } },
          attributes: ['id'],
          transaction,
        });
        const advanceIds = advances.map(r => r.id);
        if (advanceIds.length) {
          if (db.ShopAdvanceHistory?.destroy) {
            await db.ShopAdvanceHistory.destroy({ where: { shop_advance_id: { [Op.in]: advanceIds } }, transaction });
          }
          if (db.ShopAdvanceRefunds?.destroy) {
            await db.ShopAdvanceRefunds.destroy({ where: { shop_advance_id: { [Op.in]: advanceIds } }, transaction });
          }
          if (db.ShopAdvancePayments?.destroy) {
            await db.ShopAdvancePayments.destroy({ where: { shop_advance_id: { [Op.in]: advanceIds } }, transaction });
          }
          if (db.ShopAdvanceExcessRequests?.destroy) {
            await db.ShopAdvanceExcessRequests.destroy({ where: { shop_advance_id: { [Op.in]: advanceIds } }, transaction });
          }
          await db.ShopAdvances.destroy({ where: { id: { [Op.in]: advanceIds } }, transaction });
        }
      }
      const poItems = await db.PurchaseOrderItems.findAll({
        where: { purchase_order_id: { [Op.in]: plan.purchaseOrderIds } },
        attributes: ['id'],
        transaction,
      });
      const poItemIds = poItems.map(r => r.id);
      if (poItemIds.length) {
        await db.PurchaseOrderAllocations.destroy({ where: { po_item_id: { [Op.in]: poItemIds } }, transaction });
      }
      if (db.PurchaseOrderSupplierResponses?.destroy) {
        await db.PurchaseOrderSupplierResponses.destroy({ where: { purchase_order_id: { [Op.in]: plan.purchaseOrderIds } }, transaction });
      }
      await db.PurchaseOrderItems.destroy({ where: { purchase_order_id: { [Op.in]: plan.purchaseOrderIds } }, transaction });
      await db.PurchaseOrders.destroy({ where: { id: { [Op.in]: plan.purchaseOrderIds } }, transaction });
    }

    if (plan.rfqIds.length) {
      await db.QuotationDecisions.destroy({ where: { rfq_id: { [Op.in]: plan.rfqIds } }, transaction });
      if (plan.quotationIds.length) {
        await db.SupplierQuotationItems.destroy({ where: { quotation_id: { [Op.in]: plan.quotationIds } }, transaction });
        await db.SupplierQuotations.destroy({ where: { id: { [Op.in]: plan.quotationIds } }, transaction });
      }
      await db.RFQSupplierInvitations.destroy({ where: { rfq_id: { [Op.in]: plan.rfqIds } }, transaction });
      await db.RFQItems.destroy({ where: { rfq_id: { [Op.in]: plan.rfqIds } }, transaction });
      await db.RFQs.destroy({ where: { id: { [Op.in]: plan.rfqIds } }, transaction });
    }

    if (plan.consolidationRunIds.length) {
      const cItems = await db.ConsolidationItems.findAll({
        where: { consolidation_run_id: { [Op.in]: plan.consolidationRunIds } },
        attributes: ['id'],
        transaction,
      });
      const cItemIds = cItems.map(r => r.id);
      if (cItemIds.length) {
        await db.MOQEvaluations.destroy({ where: { consolidation_item_id: { [Op.in]: cItemIds } }, transaction });
        await db.ConsolidationAllocations.destroy({ where: { consolidation_item_id: { [Op.in]: cItemIds } }, transaction });
      }
      await db.ConsolidationItems.destroy({ where: { consolidation_run_id: { [Op.in]: plan.consolidationRunIds } }, transaction });
      await db.ConsolidationRuns.destroy({ where: { id: { [Op.in]: plan.consolidationRunIds } }, transaction });
    }

    if (plan.changeRequestIds.length) {
      await db.PurchaseRequestChangeRequestItems.destroy({ where: { change_request_id: { [Op.in]: plan.changeRequestIds } }, transaction });
      await db.PurchaseRequestChangeRequests.destroy({ where: { id: { [Op.in]: plan.changeRequestIds } }, transaction });
    }

    if (plan.purchaseRequestIds.length) {
      await db.PurchaseRequestHistory.destroy({ where: { purchase_request_id: { [Op.in]: plan.purchaseRequestIds } }, transaction });
      await db.PurchaseRequestItems.destroy({ where: { purchase_request_id: { [Op.in]: plan.purchaseRequestIds } }, transaction });
      await db.PurchaseRequests.destroy({ where: { id: { [Op.in]: plan.purchaseRequestIds } }, transaction });
    }

    if (plan.cycleIds.length) {
      await db.PurchasingCycles.destroy({ where: { id: { [Op.in]: plan.cycleIds } }, transaction });
    }

    return plan;
  });
}

module.exports = {
  DEFAULT_PREFIX,
  createSyntheticCleanupLedger,
  registerSyntheticRecord,
  assertEligibleForSyntheticCleanup,
  buildSyntheticCleanupPlan,
  executeSyntheticCleanup,
};
