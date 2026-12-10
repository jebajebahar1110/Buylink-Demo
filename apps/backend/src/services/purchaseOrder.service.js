'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const fixed = require('./financeValues');
const { apportionLine } = require('./poAllocationValues');
const { calculateShopAdvancesForIssuedOrder } = require('./shopAdvance.service');

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
function id(value, label) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw httpError(`A valid ${label} is required.`);
  return parsed;
}
function parsePositiveQuantity(value, label) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) throw httpError(`${label} must be a positive number.`);
    value = String(value);
  } else if (typeof value !== 'string') {
    throw httpError(`${label} must be a positive number.`);
  }
  const trimmed = value.trim();
  if (!trimmed) throw httpError(`${label} must be a positive number.`);
  const scaled = fixed.quantity(trimmed);
  if (scaled <= 0n) throw httpError(`${label} must be a positive number.`);
  return scaled;
}
function nowFields() { const now = new Date(); return { created_at: now, updated_at: now }; }

async function associationCycleIds(associationId, transaction) {
  const areas = await db.Areas.findAll({ where: { association_id: associationId }, attributes: ['id'], transaction, raw: true });
  if (!areas.length) return [];
  const cycles = await db.PurchasingCycles.findAll({ where: { area_id: { [Op.in]: areas.map(area => area.id) } }, attributes: ['id'], transaction, raw: true });
  return cycles.map(cycle => cycle.id);
}

async function getAssociationRfq(rfqId, associationId, transaction) {
  const cycleIds = await associationCycleIds(associationId, transaction);
  if (!cycleIds.length) throw httpError('RFQ not found.', 404);
  const rfq = await db.RFQs.findOne({
    where: { id: id(rfqId, 'RFQ ID'), purchasing_cycle_id: { [Op.in]: cycleIds } },
    include: [{ model: db.RFQItems, as: 'items' }],
    transaction,
    lock: transaction && transaction.LOCK ? transaction.LOCK.UPDATE : undefined
  });
  if (!rfq) throw httpError('RFQ not found.', 404);
  return rfq;
}

function poInclude(allocationWhere) {
  const allocations = {
    model: db.PurchaseOrderAllocations,
    as: 'allocations',
    required: Boolean(allocationWhere),
    include: [{ model: db.Shops, as: 'shop', attributes: ['id', 'shop_code', 'shop_name'] }]
  };
  if (allocationWhere) allocations.where = allocationWhere;
  return [
    { model: db.RFQs, as: 'rfq', attributes: ['id', 'rfq_number', 'title', 'purchasing_cycle_id'] },
    { model: db.SupplierOrganizations, as: 'supplierOrganization', attributes: ['id', 'supplier_code', 'organization_name', 'status'] },
    { model: db.PurchaseOrderItems, as: 'items', required: Boolean(allocationWhere),
      ...(allocationWhere && { attributes: { exclude: ['ordered_quantity', 'line_total'] } }),
      include: [
      { model: db.RFQItems, as: 'rfqItem', attributes: ['id', 'consolidation_item_id'] },
      { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name'] },
      { model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name'] },
      allocations
    ] }
  ];
}

async function getPurchaseOrder(req, purchaseOrderId, transaction, options = {}) {
  const cycleIds = await associationCycleIds(req.accessScope.associationId, transaction);
  if (!cycleIds.length) throw httpError('Purchase order not found.', 404);
  const po = await db.PurchaseOrders.findOne({
    where: { id: fixed.recordId(purchaseOrderId) },
    include: poInclude(options.allocationWhere),
    transaction,
    lock: transaction && transaction.LOCK ? transaction.LOCK.UPDATE : undefined
  });
  if (!po || !po.rfq || !cycleIds.some(cycleId => String(cycleId) === String(po.rfq.purchasing_cycle_id))) {
    throw httpError('Purchase order not found.', 404);
  }
  return po;
}

async function writeAudit(userId, action, entityId, values, transaction) {
  if (!db.AuditLogs) return;
  await db.AuditLogs.create({
    user_id: userId, action, entity_type: 'PURCHASE_ORDER', entity_id: entityId,
    old_values: null, new_values: JSON.stringify(values), ip_address: null,
    user_agent: null, request_id: null, created_at: new Date()
  }, { transaction });
}

function poNumber(rfq) {
  return `PO-${String(rfq.rfq_number || rfq.id).replace(/[^A-Za-z0-9-]/g, '')}`.slice(0, 60);
}

async function createPurchaseOrder(req) {
  const rfqId = id(req.body.rfq_id, 'RFQ ID');
  const rawExpectedDeliveryDate = req.body.expected_delivery_date;
  const expectedDeliveryDate =
    rawExpectedDeliveryDate === undefined || rawExpectedDeliveryDate === null || rawExpectedDeliveryDate === ''
      ? null
      : rawExpectedDeliveryDate;
  if (
    expectedDeliveryDate !== null &&
    (typeof expectedDeliveryDate !== 'string' ||
      !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(expectedDeliveryDate) ||
      !Number.isFinite(Date.parse(expectedDeliveryDate)) ||
      new Date(expectedDeliveryDate).toISOString().slice(0, 10) !== expectedDeliveryDate)
  ) {
    throw httpError('expected_delivery_date must be a valid YYYY-MM-DD date.');
  }
  return db.sequelize.transaction(async transaction => {
    const rfq = await getAssociationRfq(rfqId, req.accessScope.associationId, transaction);
    if (rfq.status !== 'SELECTED') throw httpError('A purchase order requires an RFQ with a selected supplier quotation.', 409);
    const duplicate = await db.PurchaseOrders.findOne({ where: { rfq_id: rfq.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (duplicate) throw httpError('A purchase order already exists for this RFQ.', 409);
    const decision = await db.QuotationDecisions.findOne({
      where: { rfq_id: rfq.id, is_current: true, decision_status: 'SELECTED' },
      include: [{ model: db.SupplierQuotations, as: 'selectedQuotation', required: true,
        include: [
          { model: db.RFQSupplierInvitations, as: 'invitation', required: true },
          { model: db.SupplierQuotationItems, as: 'items', required: true }
        ] }],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!decision || !decision.selectedQuotation || decision.selectedQuotation.status !== 'ACCEPTED') {
      throw httpError('The selected supplier quotation is not available for purchase-order creation.', 409);
    }
    const quote = decision.selectedQuotation;
    const rfqItems = new Map((rfq.items || []).map(item => [fixed.recordId(item.id), item]));
    if (!quote.items.length) throw httpError('The selected quotation has no item lines.', 409);
    const seen = new Set();
    const maxCents = 999999999999999n;
    let goodsCents = 0n;
    const lines = quote.items.map(line => {
      const itemId = fixed.recordId(line.rfq_item_id);
      const rfqItem = rfqItems.get(itemId);
      if (!rfqItem || seen.has(itemId)) throw httpError('The selected quotation contains an invalid RFQ item.', 409);
      seen.add(itemId);
      if (line.currency_code != null && line.currency_code !== 'LKR') throw httpError('Purchase orders require LKR quotation lines.', 409);
      const qty = fixed.quantity(String(line.offered_quantity));
      const cents = fixed.money(String(line.unit_price));
      if (qty === 0n || qty > fixed.quantity(String(rfqItem.requested_quantity))) throw httpError('Quoted quantity must be positive and cannot exceed the RFQ quantity.', 409);
      const lineCents = (qty * cents + 500n) / 1000n;
      goodsCents += lineCents;
      if (goodsCents > maxCents) throw httpError('The quotation exceeds the purchase-order value limit.', 409);
      return { rfq_item_id: rfqItem.id, product_id: rfqItem.product_id, unit_id: rfqItem.unit_id,
        ordered_quantity: fixed.format(qty, 3), unit_price: fixed.format(cents, 2), line_total: fixed.format(lineCents, 2) };
    });
    const po = await db.PurchaseOrders.create({
      rfq_id: rfq.id,
      supplier_organization_id: quote.invitation.supplier_organization_id,
      replacement_for_po_id: null,
      current_revision_id: null,
      po_number: poNumber(rfq),
      po_date: new Date().toISOString().slice(0, 10),
      expected_delivery_date: expectedDeliveryDate,
      status: 'DRAFT',
      issued_by: req.user.id,
      issued_at: null,
      total_goods_value: fixed.format(goodsCents, 2),
      remarks: typeof req.body.remarks === 'string' ? req.body.remarks.trim() || null : null,
      ...nowFields()
    }, { transaction });
    await db.PurchaseOrderItems.bulkCreate(lines.map(line => ({ ...line, purchase_order_id: po.id, ...nowFields() })), { transaction });
    await writeAudit(req.user.id, 'PURCHASE_ORDER_CREATED', po.id, { rfq_id: rfq.id, supplier_organization_id: po.supplier_organization_id }, transaction);
    return getPurchaseOrder(req, po.id, transaction);
  });
}

function activeAllocations(item) {
  return (item.allocations || []).filter(row => row.status === 'ACTIVE');
}

async function persistAllocationAmounts(plans, newRows, transaction) {
  for (const { amounts } of plans) {
    for (const { row, amount } of amounts) {
      if (newRows.has(row)) row.allocated_goods_value = amount;
      else if (String(row.allocated_goods_value) !== amount) {
        await row.update({ allocated_goods_value: amount, updated_at: new Date() }, { transaction });
      }
    }
  }
}

async function allocationResponse(req, po, plans, transaction) {
  const current = await getPurchaseOrder(req, po.id, transaction);
  const balances = plans.map(plan => plan.balance);
  if (typeof current.setDataValue === 'function') current.setDataValue('allocation_balances', balances);
  else current.allocation_balances = balances;
  return current;
}

async function addAllocations(req, purchaseOrderId) {
  const allocations = req.body.allocations;
  if (!Array.isArray(allocations) || !allocations.length) throw httpError('allocations must be a non-empty array.');
  const requested = allocations.map(row => ({
    source: fixed.recordId(row.consolidation_allocation_id),
    item: fixed.recordId(row.po_item_id),
    qty: parsePositiveQuantity(row.allocated_quantity, 'Allocated quantity')
  }));
  const sourceIds = requested.map(row => row.source);
  if (new Set(sourceIds).size !== sourceIds.length) throw httpError('Duplicate consolidation allocation IDs are not allowed.');

  return db.sequelize.transaction(async transaction => {
    const po = await getPurchaseOrder(req, purchaseOrderId, transaction);
    const itemById = new Map((po.items || []).map(item => [fixed.recordId(item.id), item]));
    if (requested.some(row => !itemById.has(row.item))) {
      throw httpError('Allocation does not belong to the purchase-order item.', 409);
    }
    const sources = await db.ConsolidationAllocations.findAll({
      where: { id: { [Op.in]: sourceIds } },
      include: [
        { model: db.ConsolidationItems, as: 'consolidationItem', required: true },
        { model: db.PurchaseRequestItems, as: 'purchaseRequestItem', required: true,
          include: [{ model: db.PurchaseRequests, as: 'purchaseRequest', required: true }] }
      ],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (sources.length !== sourceIds.length) throw httpError('One or more consolidation allocations do not exist.', 404);
    const sourceById = new Map(sources.map(source => [fixed.recordId(source.id), source]));
    const existing = await db.PurchaseOrderAllocations.findAll({
      where: { consolidation_allocation_id: { [Op.in]: sourceIds } },
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (existing.length) {
      const bySource = new Map(existing.map(row => [fixed.recordId(row.consolidation_allocation_id), row]));
      const exact = existing.length === requested.length && requested.every(({ source, item, qty }) => {
        const row = bySource.get(source);
        return row && row.status === 'ACTIVE' && String(row.po_item_id) === item &&
          String(row.shop_id) === String(sourceById.get(source).shop_id) &&
          fixed.quantity(String(row.allocated_quantity)) === qty;
      });
      if (!exact) throw httpError('A consolidation allocation is already linked to a purchase order or the retry payload differs.', 409);
      return po;
    }
    if (po.status !== 'DRAFT') throw httpError('Allocations can be recorded only for a draft purchase order.', 409);

    const rows = requested.map(({ item, source: sourceId, qty }) => {
      const poItem = itemById.get(item);
      const source = sourceById.get(sourceId);
      if (String(source.consolidationItem.id) !== String(poItem.rfqItem.consolidation_item_id)) {
        throw httpError('Allocation does not belong to the purchase-order item.', 409);
      }
      if (source.allocation_status !== 'ELIGIBLE' || !source.purchaseRequestItem?.purchaseRequest ||
          String(source.purchaseRequestItem.purchaseRequest.shop_id) !== String(source.shop_id)) {
        throw httpError('Consolidation allocation is not eligible for its shop.', 409);
      }
      if (String(source.consolidationItem.product_id) !== String(poItem.product_id) ||
          String(source.purchaseRequestItem.product_id) !== String(poItem.product_id)) {
        throw httpError('Consolidation allocation product does not match the purchase-order item.', 409);
      }
      if (qty > fixed.quantity(String(source.eligible_quantity))) {
        throw httpError('Allocated quantity cannot exceed the eligible consolidation quantity.', 409);
      }
      return {
        po_item_id: poItem.id, consolidation_allocation_id: source.id, shop_id: source.shop_id,
        allocated_quantity: fixed.format(qty, 3), unit_price: fixed.format(fixed.money(String(poItem.unit_price)), 2),
        status: 'ACTIVE', ...nowFields()
      };
    });
    const rowsByItem = new Map();
    for (const row of rows) {
      const key = String(row.po_item_id);
      if (!rowsByItem.has(key)) rowsByItem.set(key, []);
      rowsByItem.get(key).push(row);
    }
    const plans = Array.from(rowsByItem, ([key, added]) => {
      const item = itemById.get(key);
      return apportionLine(item, [...activeAllocations(item), ...added]);
    });
    await persistAllocationAmounts(plans, new Set(rows), transaction);
    await db.PurchaseOrderAllocations.bulkCreate(rows, { transaction });
    await writeAudit(req.user.id, 'PURCHASE_ORDER_ALLOCATIONS_RECORDED', po.id, {
      allocation_count: rows.length, allocation_balances: plans.map(plan => plan.balance)
    }, transaction);
    return allocationResponse(req, po, plans, transaction);
  });
}

async function issuePurchaseOrder(req, purchaseOrderId) {
  return db.sequelize.transaction(async transaction => {
    const po = await getPurchaseOrder(req, purchaseOrderId, transaction);
    if (po.status !== 'DRAFT') throw httpError('Only a draft purchase order can be issued.', 409);
    if (!(po.items || []).length) throw httpError('A purchase order requires at least one item before issue.', 409);
    const plans = po.items.map(item => {
      const active = activeAllocations(item);
      if (!active.length) throw httpError('Each purchase-order item must have valid shop allocations before issue.', 409);
      return apportionLine(item, active);
    });
    await persistAllocationAmounts(plans, new Set(), transaction);
    const now = new Date();
    const allocationRecords = plans.flatMap(plan => plan.amounts.map(entry => ({
      id: entry.row.id,
      shop_id: entry.row.shop_id,
      allocated_goods_value: entry.amount
    })));
    await calculateShopAdvancesForIssuedOrder(po, allocationRecords, req.user.id, transaction, now);
    await po.update({ status: 'ISSUED', issued_by: req.user.id, issued_at: now, updated_at: now }, { transaction });
    await writeAudit(req.user.id, 'PURCHASE_ORDER_ISSUED', po.id, {
      status: 'ISSUED', allocation_balances: plans.map(plan => plan.balance)
    }, transaction);
    return allocationResponse(req, po, plans, transaction);
  });
}

function setOrderField(order, key, value) {
  if (typeof order.setDataValue === 'function') order.setDataValue(key, value);
  else order[key] = value;
}

async function attachOrderExecutionSummary(orders) {
  const list = Array.isArray(orders) ? orders : [orders];
  const orderIds = [...new Set(list.map(order => order?.id).filter(Boolean).map(String))];
  if (!orderIds.length) return orders;

  const [responses, schedules] = await Promise.all([
    db.PurchaseOrderSupplierResponses.findAll({
      where: { purchase_order_id: { [Op.in]: orderIds }, response_type: acknowledgement },
      attributes: ['id', 'purchase_order_id', 'response_type', 'response_status', 'response_remarks', 'responded_at'],
      order: [['responded_at', 'DESC'], ['id', 'DESC']]
    }),
    db.DeliverySchedules.findAll({
      where: { purchase_order_id: { [Op.in]: orderIds } },
      attributes: ['id', 'purchase_order_id', 'schedule_number', 'status'],
      include: [{
        association: 'batches',
        required: false,
        attributes: ['id', 'batch_number', 'delivery_reference', 'status', 'dispatched_at', 'arrived_at']
      }]
    })
  ]);

  const latestAckByPo = new Map();
  const ackHistoryByPo = new Map();
  for (const resp of responses || []) {
    const key = String(resp.purchase_order_id);
    const entry = {
      id: resp.id,
      response_type: resp.response_type,
      response_status: resp.response_status,
      response_remarks: resp.response_remarks ?? null,
      responded_at: resp.responded_at ?? null
    };
    if (!ackHistoryByPo.has(key)) ackHistoryByPo.set(key, []);
    ackHistoryByPo.get(key).push(entry);
    if (!latestAckByPo.has(key)) {
      latestAckByPo.set(key, entry);
    }
  }

  const dispatchByPo = new Map();
  for (const sched of schedules || []) {
    const key = String(sched.purchase_order_id);
    if (!dispatchByPo.has(key)) dispatchByPo.set(key, { schedule_count: 0, batches: [] });
    const entry = dispatchByPo.get(key);
    entry.schedule_count += 1;
    for (const batch of sched.batches || []) {
      entry.batches.push({
        id: batch.id,
        batch_number: batch.batch_number,
        delivery_reference: batch.delivery_reference ?? null,
        status: batch.status,
        dispatched_at: batch.dispatched_at ?? null,
        arrived_at: batch.arrived_at ?? null
      });
    }
  }

  for (const order of list) {
    if (!order?.id) continue;
    const key = String(order.id);
    const ack = latestAckByPo.get(key) ?? null;
    const schedInfo = dispatchByPo.get(key) ?? { schedule_count: 0, batches: [] };
    const batches = schedInfo.batches.sort((a, b) => Number(a.batch_number) - Number(b.batch_number) || Number(a.id) - Number(b.id));
    const latestBatch = batches.at(-1) ?? null;
    setOrderField(order, 'acknowledgement', ack);
    setOrderField(order, 'acknowledgement_history', ackHistoryByPo.get(key) ?? []);
    setOrderField(order, 'dispatch_summary', {
      schedule_count: schedInfo.schedule_count,
      batch_count: batches.length,
      latest_batch_status: latestBatch?.status ?? null,
      latest_dispatched_at: latestBatch?.dispatched_at ?? null,
      batches
    });
  }
  return orders;
}

async function listPurchaseOrders(req) {
  const cycleIds = await associationCycleIds(req.accessScope.associationId);
  if (!cycleIds.length) return [];
  const rfqs = await db.RFQs.findAll({ where: { purchasing_cycle_id: { [Op.in]: cycleIds } }, attributes: ['id'], raw: true });
  const where = { rfq_id: { [Op.in]: rfqs.map(rfq => rfq.id) } };
  if (req.query.status) where.status = String(req.query.status).toUpperCase();
  const orders = await db.PurchaseOrders.findAll({ where, include: poInclude(), order: [['created_at', 'DESC']] });
  return attachOrderExecutionSummary(orders);
}

async function getPurchaseOrderDetails(req, purchaseOrderId) {
  const order = await getPurchaseOrder(req, purchaseOrderId);
  return attachOrderExecutionSummary(order);
}

async function listShopPurchaseOrders(req, purchaseOrderId) {
  const scope = req.accessScope;
  const orderId = purchaseOrderId === undefined ? undefined : id(purchaseOrderId, 'purchase order ID');
  const query = req.query || {};
  const page = {};
  for (const name of ['limit', 'offset']) {
    if (query[name] === undefined) continue;
    const value = query[name];
    const min = name === 'limit' ? 1 : 0;
    const max = name === 'limit' ? 100 : 999999999;
    if (typeof value !== 'string' || !/^\d{1,9}$/.test(value) || Number(value) < min || Number(value) > max) {
      throw httpError('Invalid ' + name + '.');
    }
    page[name] = Number(value);
  }
  if (!scope.shopIds?.length) return [];
  const cycleIds = await associationCycleIds(scope.associationId);
  const rfqs = cycleIds.length
    ? await db.RFQs.findAll({ where: { purchasing_cycle_id: { [Op.in]: cycleIds } }, attributes: ['id'], raw: true })
    : [];
  const where = { rfq_id: { [Op.in]: rfqs.map(rfq => rfq.id) } };
  if (orderId !== undefined) where.id = orderId;
  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !/^[a-z_]{1,30}$/i.test(query.status)) {
      throw httpError('Invalid status filter.');
    }
    if (query.status.toUpperCase() !== 'ISSUED') return [];
  }
  where.status = 'ISSUED';
  if (!rfqs.length) return [];
  return db.PurchaseOrders.findAll({
    where, ...page, attributes: { exclude: ['total_goods_value'] },
    include: poInclude({ shop_id: { [Op.in]: scope.shopIds } }),
    order: [['created_at', 'DESC'], ['id', 'DESC']]
  });
}

async function getShopPurchaseOrder(req, purchaseOrderId) {
  const [order] = await listShopPurchaseOrders({ ...req, query: {} }, purchaseOrderId);
  if (!order) throw httpError('Purchase order not found.', 404);
  return order;
}

async function listSupplierPurchaseOrders(req) {
  return db.PurchaseOrders.findAll({
    where: { supplier_organization_id: req.supplierUser.supplier_organization_id, status: 'ISSUED' },
    include: poInclude(), order: [['created_at', 'DESC']]
  });
}

const acknowledgement = 'ACKNOWLEDGEMENT';

function supplierIssuedWhere(req) {
  return { id: id(req.params.purchaseOrderId, 'purchase order ID'),
    supplier_organization_id: req.supplierUser.supplier_organization_id, status: 'ISSUED' };
}

async function getSupplierPurchaseOrder(req) {
  const order = await db.PurchaseOrders.findOne({ where: supplierIssuedWhere(req), include: poInclude() });
  if (!order) throw httpError('Purchase order not found.', 404);
  const receipt = await db.PurchaseOrderSupplierResponses.findOne({
    where: { purchase_order_id: order.id, response_type: acknowledgement }, order: [['id', 'ASC']],
    attributes: ['id', 'response_type', 'response_status', 'responded_at']
  });
  return {
    ...(order.toJSON ? order.toJSON() : order),
    acknowledgement: receipt,
    acknowledgement_history: receipt ? [receipt] : []
  };
}

async function acknowledgeSupplierPurchaseOrder(req) {
  if (Object.keys(req.body || {}).length) throw httpError('Acknowledgement does not accept a request body.');
  return db.sequelize.transaction(async transaction => {
    const lock = transaction.LOCK.UPDATE;
    const order = await db.PurchaseOrders.findOne({ where: supplierIssuedWhere(req), transaction, lock });
    if (!order) throw httpError('Purchase order not found.', 404);
    const where = { purchase_order_id: order.id, response_type: acknowledgement };
    const response = await db.PurchaseOrderSupplierResponses.findOne({ where, order: [['id', 'ASC']], transaction, lock })
      || await db.PurchaseOrderSupplierResponses.create({ ...where, supplier_user_id: req.supplierUser.id,
        response_status: 'ACKNOWLEDGED', responded_at: new Date(), ...nowFields() }, { transaction });
    return { id: response.id, response_type: response.response_type, response_status: response.response_status,
      responded_at: response.responded_at };
  });
}

module.exports = {
  listPurchaseOrders, getPurchaseOrderDetails, createPurchaseOrder, addAllocations, issuePurchaseOrder,
  listShopPurchaseOrders, getShopPurchaseOrder, listSupplierPurchaseOrders, getSupplierPurchaseOrder, acknowledgeSupplierPurchaseOrder,
  _internals: { poNumber, parsePositiveQuantity }
};
