'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const { recordId, money, quantity, format } = require('./financeValues');

const EXCLUDED_STATUSES = ['DRAFT', 'CANCELLED'];

async function loadAssociationCycles(associationId) {
  return db.PurchasingCycles.findAll({
    where: { status: { [Op.notIn]: EXCLUDED_STATUSES } },
    attributes: ['id', 'area_id', 'cycle_code', 'cycle_name', 'status', 'request_open_at', 'request_close_at', 'created_at'],
    include: [{
      model: db.Areas,
      as: 'area',
      required: true,
      attributes: ['id', 'area_code', 'area_name', 'association_id'],
      where: { association_id: associationId }
    }],
    order: [['created_at', 'DESC'], ['id', 'DESC']]
  });
}

async function getPurchasingAnalytics(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const cycles = await loadAssociationCycles(associationId);

  if (!cycles.length) {
    return {
      summary: {
        totalCycles: 0,
        completedCycles: 0,
        participatingShops: 0,
        totalPurchaseValue: '0.00',
        currency: 'LKR'
      },
      items: []
    };
  }

  const cycleIds = cycles.map(c => c.id);

  const [requests, rfqs] = await Promise.all([
    db.PurchaseRequests.findAll({
      where: {
        purchasing_cycle_id: { [Op.in]: cycleIds },
        status: { [Op.notIn]: EXCLUDED_STATUSES }
      },
      attributes: ['id', 'purchasing_cycle_id', 'shop_id']
    }),
    db.RFQs.findAll({
      where: { purchasing_cycle_id: { [Op.in]: cycleIds } },
      attributes: ['id', 'purchasing_cycle_id']
    })
  ]);

  const rfqToCycle = new Map(rfqs.map(r => [String(r.id), String(r.purchasing_cycle_id)]));
  const rfqIds = rfqs.map(r => r.id);

  const issuedOrders = rfqIds.length
    ? await db.PurchaseOrders.findAll({
        where: {
          rfq_id: { [Op.in]: rfqIds },
          status: 'ISSUED'
        },
        attributes: ['id', 'rfq_id', 'total_goods_value', 'replacement_for_po_id']
      })
    : [];

  const replacedPoIds = new Set(
    issuedOrders
      .filter(po => po.replacement_for_po_id != null)
      .map(po => String(po.replacement_for_po_id))
  );
  const activeIssuedOrders = issuedOrders.filter(po => !replacedPoIds.has(String(po.id)));

  const shopsByCycle = new Map();
  const requestsByCycle = new Map();
  const allShopIds = new Set();

  for (const r of requests) {
    const cKey = String(r.purchasing_cycle_id);
    const sKey = String(r.shop_id);
    allShopIds.add(sKey);
    if (!shopsByCycle.has(cKey)) shopsByCycle.set(cKey, new Set());
    shopsByCycle.get(cKey).add(sKey);
    requestsByCycle.set(cKey, (requestsByCycle.get(cKey) || 0) + 1);
  }

  const ordersByCycle = new Map();
  const valueByCycle = new Map();
  let totalPurchaseBigInt = 0n;

  for (const po of activeIssuedOrders) {
    const cKey = rfqToCycle.get(String(po.rfq_id));
    if (!cKey) continue;
    const val = money(String(po.total_goods_value ?? '0.00'));
    ordersByCycle.set(cKey, (ordersByCycle.get(cKey) || 0) + 1);
    valueByCycle.set(cKey, (valueByCycle.get(cKey) || 0n) + val);
    totalPurchaseBigInt += val;
  }

  let completedCycles = 0;
  const items = cycles.map(cycle => {
    const cKey = String(cycle.id);
    if (['COMPLETED', 'CLOSED'].includes(String(cycle.status).toUpperCase())) {
      completedCycles += 1;
    }
    return {
      id: cKey,
      cycleCode: cycle.cycle_code,
      cycleName: cycle.cycle_name,
      areaName: cycle.area?.area_name ?? null,
      shopCount: shopsByCycle.get(cKey)?.size || 0,
      requestCount: requestsByCycle.get(cKey) || 0,
      orderCount: ordersByCycle.get(cKey) || 0,
      purchaseValue: format(valueByCycle.get(cKey) || 0n, 2),
      currency: 'LKR',
      status: cycle.status
    };
  });

  return {
    summary: {
      totalCycles: cycles.length,
      completedCycles,
      participatingShops: allShopIds.size,
      totalPurchaseValue: format(totalPurchaseBigInt, 2),
      currency: 'LKR'
    },
    items
  };
}

async function getDemandAnalysis(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const cycles = await loadAssociationCycles(associationId);

  if (!cycles.length) {
    return {
      summary: {
        totalProducts: 0,
        totalRequests: 0,
        participatingShops: 0,
        moqMetProducts: 0
      },
      items: []
    };
  }

  const cycleById = new Map(cycles.map(c => [String(c.id), c]));
  const cycleIds = cycles.map(c => c.id);

  const [requests, runs] = await Promise.all([
    db.PurchaseRequests.findAll({
      where: {
        purchasing_cycle_id: { [Op.in]: cycleIds },
        status: { [Op.notIn]: EXCLUDED_STATUSES }
      },
      attributes: ['id', 'shop_id']
    }),
    db.ConsolidationRuns.findAll({
      where: {
        purchasing_cycle_id: { [Op.in]: cycleIds },
        status: { [Op.notIn]: EXCLUDED_STATUSES }
      },
      attributes: ['id', 'purchasing_cycle_id', 'run_number'],
      order: [['run_number', 'DESC'], ['id', 'DESC']]
    })
  ]);

  const latestRunByCycle = new Map();
  for (const run of runs) {
    const cKey = String(run.purchasing_cycle_id);
    if (!latestRunByCycle.has(cKey)) {
      latestRunByCycle.set(cKey, run);
    }
  }

  const latestRuns = [...latestRunByCycle.values()];
  const runToCycle = new Map(latestRuns.map(r => [String(r.id), String(r.purchasing_cycle_id)]));
  const runIds = latestRuns.map(r => r.id);

  const consolidationItems = runIds.length
    ? await db.ConsolidationItems.findAll({
        where: { consolidation_run_id: { [Op.in]: runIds } },
        attributes: ['id', 'consolidation_run_id', 'product_id', 'total_requested_quantity', 'eligible_quantity', 'status'],
        include: [
          {
            model: db.Products,
            as: 'product',
            required: true,
            attributes: ['id', 'product_code', 'product_name'],
            include: [
              { model: db.ProductCategories, as: 'category', attributes: ['id', 'category_name'] },
              { model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name'] }
            ]
          },
          {
            model: db.ConsolidationAllocations,
            as: 'allocations',
            attributes: ['id', 'shop_id', 'allocation_status'],
            required: false
          }
        ],
        order: [['id', 'ASC']]
      })
    : [];

  const distinctProducts = new Set();
  const moqMetProducts = new Set();

  const items = consolidationItems.map(item => {
    const cKey = runToCycle.get(String(item.consolidation_run_id));
    const cycle = cycleById.get(cKey);
    const product = item.product;
    const pKey = String(item.product_id);
    distinctProducts.add(pKey);

    if (['MOQ_MET', 'ELIGIBLE'].includes(String(item.status).toUpperCase())) {
      moqMetProducts.add(pKey);
    }

    const shopIds = new Set(
      (item.allocations || [])
        .filter(a => String(a.allocation_status).toUpperCase() !== 'CANCELLED')
        .map(a => String(a.shop_id))
    );

    const unit = product?.unit?.unit_code || product?.unit?.unit_name || '';

    return {
      id: String(item.id),
      cycleName: cycle?.cycle_name ?? null,
      productCode: product?.product_code ?? null,
      productName: product?.product_name ?? null,
      categoryName: product?.category?.category_name ?? null,
      shopCount: shopIds.size,
      requestedQuantity: format(quantity(String(item.total_requested_quantity ?? '0')), 3),
      consolidatedQuantity: format(quantity(String(item.eligible_quantity ?? '0')), 3),
      unit,
      moqStatus: item.status
    };
  });

  const allShopIds = new Set(requests.map(r => String(r.shop_id)));

  return {
    summary: {
      totalProducts: distinctProducts.size,
      totalRequests: requests.length,
      participatingShops: allShopIds.size,
      moqMetProducts: moqMetProducts.size
    },
    items
  };
}

module.exports = {
  getPurchasingAnalytics,
  getDemandAnalysis
};
