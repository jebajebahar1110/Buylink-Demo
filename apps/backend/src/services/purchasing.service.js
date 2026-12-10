'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const demand = require('./nextCycleDemand.service');

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
const nowFields = () => {
  const now = new Date();
  return { created_at: now, updated_at: now };
};
const n = value => Number(value || 0);
const toMilli = value => Math.round(n(value) * 1000);
const fromMilli = milli => Math.round(milli) / 1000;
const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const qty = value => {
  const valueNumber = Number(value);
  if (!Number.isFinite(valueNumber) || valueNumber <= 0 || valueNumber > 999999999) {
    throw httpError('Quantity must be a positive number.');
  }
  const rounded = Math.round(valueNumber * 1000) / 1000;
  if (rounded <= 0) {
    throw httpError('Quantity must be greater than zero after rounding.');
  }
  return rounded;
};

async function getCycle(cycleId, associationId, transaction) {
  const cycle = await db.PurchasingCycles.findByPk(cycleId, {
    include: [{
      model: db.Areas, as: 'area',
      where: { association_id: associationId },
      attributes: ['id', 'area_code', 'area_name', 'association_id']
    }],
    transaction,
    ...(transaction ? { lock: true } : {})
  });
  if (!cycle) throw httpError('Purchasing cycle not found in your association.', 404);
  return cycle;
}

async function assertAreaAccess(req, areaId) {
  const scope = req.accessScope;
  if (scope.isAssociationWide || scope.representativeAreaIds.includes(Number(areaId))) return;
  const shops = scope.shopIds.length ? await db.Shops.findAll({
    where: { id: { [Op.in]: scope.shopIds }, area_id: areaId },
    attributes: ['id'], raw: true
  }) : [];
  if (shops.length) return;
  throw httpError('You do not have access to this area.', 403);
}

async function assertShopAccess(req, shopId, transaction) {
  const shop = await db.Shops.findOne({
    where: { id: shopId },
    include: [{
      model: db.Areas, as: 'area',
      where: { association_id: req.accessScope.associationId },
      attributes: ['id', 'association_id']
    }],
    transaction
  });
  if (!shop) throw httpError('Shop not found in your association.', 404);
  const scope = req.accessScope;
  const allowed = scope.isAssociationWide ||
    scope.shopIds.includes(Number(shop.id)) ||
    scope.representativeAreaIds.includes(Number(shop.area_id));
  if (!allowed) throw httpError('You do not have access to this shop.', 403);
  return shop;
}

async function listCycles(req) {
  const scope = req.accessScope;
  const where = {};
  if (!scope.isAssociationWide) {
    const areaIds = new Set(scope.representativeAreaIds);
    if (scope.shopIds.length) {
      const shops = await db.Shops.findAll({
        where: { id: { [Op.in]: scope.shopIds } },
        attributes: ['area_id'], raw: true
      });
      shops.forEach(s => areaIds.add(Number(s.area_id)));
    }
    where.area_id = { [Op.in]: [...areaIds] };
  }
  if (req.query.status) where.status = req.query.status;
  return db.PurchasingCycles.findAll({
    where,
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: ['id', 'area_code', 'area_name'],
      where: { association_id: scope.associationId },
      required: true
    }],
    order: [['request_open_at', 'DESC'], ['id', 'DESC']]
  });
}

async function createCycle(req) {
  const { area_id, cycle_code, cycle_name, description, request_open_at, request_close_at, status } = req.body;
  if (!validId(area_id) || typeof cycle_code !== 'string' || !cycle_code.trim() ||
      typeof cycle_name !== 'string' || !cycle_name.trim() ||
      !request_open_at || !request_close_at) {
    throw httpError('area_id, cycle_code, cycle_name, request_open_at and request_close_at are required.');
  }
  if (cycle_code.trim().length > 40 || cycle_name.trim().length > 150) {
    throw httpError('Cycle code and name must be at most 40 and 150 characters respectively.');
  }
  const requestedStatus = status === undefined ? 'OPEN' : String(status).toUpperCase();
  if (!['DRAFT', 'OPEN'].includes(requestedStatus)) {
    throw httpError('Initial cycle status must be DRAFT or OPEN.');
  }
  const openAt = new Date(request_open_at), closeAt = new Date(request_close_at);
  if (Number.isNaN(openAt.getTime()) || Number.isNaN(closeAt.getTime()) || closeAt <= openAt) {
    throw httpError('Request closing time must be later than opening time.');
  }
  try {
    await assertAreaAccess(req, area_id);
    return await db.sequelize.transaction(async transaction => {
      await demand.lockArea(req, area_id, transaction);
      if (requestedStatus === 'OPEN') await assertCanOpen(area_id, openAt, closeAt, transaction);
      const cycle = await db.PurchasingCycles.create({
        area_id: Number(area_id), cycle_code: cycle_code.trim(),
        cycle_name: cycle_name.trim(), description: description || null,
        request_open_at: openAt, request_close_at: closeAt,
        status: requestedStatus, created_by: req.user.id, ...nowFields()
      }, { transaction });
      if (requestedStatus === 'OPEN') await demand.opened(req, cycle, transaction);
      return cycle;
    });
  } catch (error) {
    if (error?.name === 'SequelizeUniqueConstraintError' || error?.original?.code === 'ER_DUP_ENTRY') {
      throw httpError('A purchasing cycle with this cycle_code already exists.', 409);
    }
    throw error;
  }
}

async function getCycleDetails(req, cycleId) {
  const cycle = await getCycle(cycleId, req.accessScope.associationId);
  await assertAreaAccess(req, cycle.area_id);
  const [requestCount, runCount] = await Promise.all([
    db.PurchaseRequests.count({ where: { purchasing_cycle_id: cycle.id } }),
    db.ConsolidationRuns.count({ where: { purchasing_cycle_id: cycle.id } })
  ]);
  return { ...cycle.toJSON(), request_count: requestCount, consolidation_run_count: runCount };
}

async function updateCycleStatus(req, cycleId) {
  const initial = await getCycle(cycleId, req.accessScope.associationId);
  await assertAreaAccess(req, initial.area_id);
  return db.sequelize.transaction(async transaction => {
    await demand.lockArea(req, initial.area_id, transaction);
    const cycle = await getCycle(cycleId, req.accessScope.associationId, transaction);
    const status = String(req.body.status || '').toUpperCase();
    const transitions = {
      DRAFT: ['OPEN', 'CANCELLED'],
      OPEN: ['CLOSED', 'CANCELLED'],
      CLOSED: ['CONSOLIDATED'],
      CONSOLIDATED: [],
      CANCELLED: []
    };
    if (!transitions[cycle.status] || !transitions[cycle.status].includes(status)) {
      throw httpError(`Invalid cycle status transition: ${cycle.status} -> ${status}.`);
    }
    if (status === 'CLOSED') {
      const pending = await db.PurchaseRequests.count({
        where: { purchasing_cycle_id: cycle.id, status: { [Op.in]: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] } }, transaction
      });
      if (pending) throw httpError('Cannot close cycle while purchase requests are pending review.');
      if (db.PurchaseRequestChangeRequests?.count) {
        const pendingChanges = await db.PurchaseRequestChangeRequests.count({
          where: { status: { [Op.in]: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] } },
          include: [{ model: db.PurchaseRequests, as: 'purchaseRequest', where: { purchasing_cycle_id: cycle.id }, required: true }],
          transaction
        });
        if (pendingChanges) throw httpError('Cannot close cycle while change requests are pending review.');
      }
    }
    if (status === 'CONSOLIDATED') {
      const completedRuns = await db.ConsolidationRuns.count({
        where: { purchasing_cycle_id: cycle.id, status: 'COMPLETED' }, transaction
      });
      if (!completedRuns) {
        throw httpError('Run consolidation before marking the cycle as consolidated.', 409);
      }
    }
    if (status === 'OPEN') {
      await assertCanOpen(cycle.area_id, cycle.request_open_at, cycle.request_close_at, transaction);
    }
    await cycle.update({ status, updated_at: new Date() }, { transaction });
    if (status === 'OPEN') await demand.opened(req, cycle, transaction);
    return cycle;
  });
}

async function assertCanOpen(areaId, openAt, closeAt, transaction) {
  if (new Date(closeAt) <= new Date()) throw httpError('The request closing time must be in the future.');
  const overlap = await db.PurchasingCycles.findOne({
    where: { area_id: areaId, status: 'OPEN',
      request_open_at: { [Op.lte]: closeAt }, request_close_at: { [Op.gte]: openAt } },
    transaction, lock: transaction.LOCK.UPDATE
  });
  if (overlap) throw httpError('An open cycle already overlaps this request window.', 409);
}

async function listCycleRequests(req, cycleId) {
  const cycle = await getCycle(cycleId, req.accessScope.associationId);
  await assertAreaAccess(req, cycle.area_id);
  const where = { purchasing_cycle_id: cycle.id };
  if (!req.accessScope.isAssociationWide &&
      !req.accessScope.representativeAreaIds.includes(Number(cycle.area_id))) {
    where.shop_id = { [Op.in]: req.accessScope.shopIds };
  }
  return db.PurchaseRequests.findAll({
    where,
    include: [
      { model: db.Shops, as: 'shop', attributes: ['id', 'shop_code', 'shop_name'] },
      { model: db.PurchaseRequestItems, as: 'items', include: [
        { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name', 'unit_id'],
          include: [{ model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name', 'abbreviation'] }] }
      ]},
      { model: db.PurchaseRequestChangeRequests, as: 'changeRequests', required: false, include: [
        { model: db.PurchaseRequestChangeRequestItems, as: 'items', include: [
          { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name'] }
        ]}
      ]}
    ],
    order: [['id', 'DESC']]
  });
}

async function createRequest(req, cycleId) {
  const shopId = Number(req.body.shop_id);
  if (!validId(shopId)) throw httpError('A valid shop_id is required.');
  return db.sequelize.transaction(async transaction => {
    const cycle = await getCycle(cycleId, req.accessScope.associationId, transaction);
    await assertAreaAccess(req, cycle.area_id);
    const shop = await assertShopAccess(req, shopId, transaction);
    if (Number(shop.area_id) !== Number(cycle.area_id)) {
      throw httpError('A shop can only request within a purchasing cycle for its own area.');
    }
    const now = new Date();
    if (!demand.isOpen(cycle, now)) {
      throw httpError('The purchasing request window is not currently open.');
    }
    const existing = await db.PurchaseRequests.findOne({
      where: { purchasing_cycle_id: cycle.id, shop_id: shop.id }, transaction
    });
    if (existing) throw httpError('A purchase request already exists for this shop and cycle.', 409);
    const remarks = typeof req.body.remarks === 'string' ? req.body.remarks.trim() || null : null;
    const request = await db.PurchaseRequests.create({
      purchasing_cycle_id: cycle.id, shop_id: shop.id,
      submitted_by: req.user.id, status: 'DRAFT', remarks, ...nowFields()
    }, { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'CREATED', previous_status: null, new_status: 'DRAFT',
      change_summary: 'Purchase request created.', changed_at: now,
      snapshot_data: {}, ...nowFields()
    }, { transaction });
    return request;
  });
}

async function replaceRequestItems(req, requestId) {
  const items = req.body.items;
  if (!Array.isArray(items) || items.length === 0) throw httpError('items must be a non-empty array.');
  const seen = new Set();
  for (const item of items) {
    if (!validId(item.product_id)) throw httpError('Each item requires a valid product_id.');
    if (seen.has(Number(item.product_id))) throw httpError('Duplicate product_id in request items.');
    seen.add(Number(item.product_id));
    qty(item.requested_quantity);
  }
  return db.sequelize.transaction(async transaction => {
    const request = await db.PurchaseRequests.findByPk(requestId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!request) throw httpError('Purchase request not found.', 404);
    const cycle = await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    await assertShopAccess(req, request.shop_id, transaction);
    if (Number(cycle.area_id) !== Number((await db.Shops.findByPk(request.shop_id, { transaction })).area_id)) {
      throw httpError('Purchase request shop does not belong to the cycle area.', 409);
    }
    if (!['DRAFT', 'SUBMITTED'].includes(request.status) || request.reviewed_by || request.reviewed_at || request.locked_at) {
      throw httpError('Requests can be edited only before Purchasing Officer acceptance.');
    }
    if (!demand.isOpen(cycle)) {
      throw httpError('The purchasing request window is closed.');
    }
    const products = await db.Products.findAll({
      where: { id: { [Op.in]: items.map(i => Number(i.product_id)) }, status: 'ACTIVE' },
      attributes: ['id', 'unit_id'], transaction
    });
    if (products.length !== seen.size) throw httpError('One or more products do not exist or are inactive.');
    const productUnitById = new Map(products.map(p => [Number(p.id), p.unit_id]));
    for (const item of items) {
      if (item.unit_id !== undefined && item.unit_id !== null) {
        if (!validId(item.unit_id)) throw httpError('Selected unit does not match the product catalogue unit.');
        const configuredUnitId = productUnitById.get(Number(item.product_id));
        if (configuredUnitId != null && Number(item.unit_id) !== Number(configuredUnitId)) {
          throw httpError('Selected unit does not match the product catalogue unit.');
        }
      }
    }
    await db.PurchaseRequestItems.destroy({ where: { purchase_request_id: request.id }, transaction });
    const now = new Date();
    if (Object.hasOwn(req.body, 'remarks')) {
      const nextRemarks = typeof req.body.remarks === 'string' ? req.body.remarks.trim() || null : null;
      await request.update({ remarks: nextRemarks, updated_at: now }, { transaction });
    } else {
      await request.update({ updated_at: now }, { transaction });
    }
    await db.PurchaseRequestItems.bulkCreate(items.map(item => ({
      purchase_request_id: request.id, product_id: Number(item.product_id),
      requested_quantity: qty(item.requested_quantity),
      approved_quantity: null, item_status: 'SUBMITTED',
      remarks: item.remarks || null, created_at: now, updated_at: now
    })), { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'ITEMS_UPDATED', previous_status: request.status,
      new_status: request.status, change_summary: 'Draft request items replaced.',
      changed_at: now, snapshot_data: items, ...nowFields()
    }, { transaction });
    return db.PurchaseRequests.findByPk(request.id, {
      include: [{ model: db.PurchaseRequestItems, as: 'items' }], transaction
    });
  });
}

async function submitRequest(req, requestId) {
  return db.sequelize.transaction(async transaction => {
    const request = await db.PurchaseRequests.findByPk(requestId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!request) throw httpError('Purchase request not found.', 404);
    const cycle = await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    await assertShopAccess(req, request.shop_id, transaction);
    if (request.status !== 'DRAFT' || request.locked_at) throw httpError('Only an unlocked draft request can be submitted.');
    if (!demand.isOpen(cycle)) throw httpError('The purchasing request window is closed.');
    const count = await db.PurchaseRequestItems.count({ where: { purchase_request_id: request.id }, transaction });
    if (!count) throw httpError('Add at least one product before submitting.');
    const now = new Date();
    await request.update({ status: 'SUBMITTED', submitted_at: now, locked_at: null, updated_at: now }, { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'SUBMITTED', previous_status: 'DRAFT', new_status: 'SUBMITTED',
      change_summary: 'Shop submitted purchase request.', changed_at: now,
      snapshot_data: {}, ...nowFields()
    }, { transaction });
    await demand.notifyShop(req, request.shop_id, 'Purchase request submitted',
      `Purchase request #${request.id} was submitted successfully.`, 'purchase_request', request.id, transaction);
    await demand.notifyOfficers(req, 'Purchase request submitted',
      `Purchase request #${request.id} is ready for review.`, 'purchase_request', request.id, transaction);
    return request;
  });
}

async function cancelRequest(req, requestId) {
  return db.sequelize.transaction(async transaction => {
    const request = await db.PurchaseRequests.findByPk(requestId, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!request) throw httpError('Purchase request not found.', 404);

    const cycle = await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    await assertShopAccess(req, request.shop_id, transaction);

    if (!['DRAFT', 'SUBMITTED'].includes(request.status) || request.reviewed_by || request.reviewed_at || request.locked_at) {
      throw httpError('Only submitted requests can be cancelled before Purchasing Officer acceptance.');
    }
    if (cycle?.status && cycle.status !== 'OPEN') {
      throw httpError('Requests can be cancelled only while the purchasing cycle is open.');
    }
    if (cycle?.request_close_at && new Date() > new Date(cycle.request_close_at)) {
      throw httpError('The purchasing request window is closed.');
    }

    const previousStatus = request.status;
    const now = new Date();
    await request.update({
      status: 'CANCELLED',
      locked_at: now,
      updated_at: now
    }, { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id,
      changed_by: req.user.id,
      action_type: 'CANCELLED',
      previous_status: previousStatus,
      new_status: 'CANCELLED',
      change_summary: 'Shop cancelled purchase request before Purchasing Officer acceptance.',
      changed_at: now,
      snapshot_data: {},
      ...nowFields()
    }, { transaction });
    await demand.notifyShop(req, request.shop_id, 'Purchase request cancelled',
      `Purchase request #${request.id} was cancelled.`, 'purchase_request', request.id, transaction);
    return request;
  });
}
async function reviewRequest(req, requestId) {
  const decisions = req.body.items;
  if (!Array.isArray(decisions) || !decisions.length) throw httpError('items must contain approved quantities.');
  return db.sequelize.transaction(async transaction => {
    const request = await db.PurchaseRequests.findByPk(requestId, {
      include: [{ model: db.PurchaseRequestItems, as: 'items' }], transaction, lock: transaction.LOCK.UPDATE
    });
    if (!request) throw httpError('Purchase request not found.', 404);
    await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    if (!['SUBMITTED', 'UNDER_REVIEW'].includes(request.status)) throw httpError('Only submitted requests can be reviewed.');
    const byId = new Map(request.items.map(i => [Number(i.id), i]));
    const seen = new Set();
    for (const decision of decisions) {
      const item = byId.get(Number(decision.item_id));
      if (!item || seen.has(Number(decision.item_id))) throw httpError('Invalid or duplicate request item in review.');
      seen.add(Number(decision.item_id));
      const approved = Number(decision.approved_quantity);
      if (!Number.isFinite(approved) || approved < 0 || approved > n(item.requested_quantity)) {
        throw httpError('Approved quantity must be between zero and requested quantity.');
      }
    }
    if (seen.size !== request.items.length) throw httpError('Review must include every request item.');
    const now = new Date();
    for (const decision of decisions) {
      const item = byId.get(Number(decision.item_id));
      const approved = Math.round(Number(decision.approved_quantity) * 1000) / 1000;
      await item.update({
        approved_quantity: approved,
        item_status: approved === 0 ? 'REJECTED' : approved < n(item.requested_quantity) ? 'PARTIALLY_APPROVED' : 'APPROVED',
        remarks: decision.remarks || item.remarks,
        updated_at: now
      }, { transaction });
    }
    const previousStatus = request.status;
    const anyApproved = decisions.some(d => Math.round(Number(d.approved_quantity) * 1000) > 0);
    const status = anyApproved ? 'APPROVED' : 'REJECTED';
    await request.update({
      status, reviewed_by: req.user.id, reviewed_at: now,
      locked_at: status === 'APPROVED' ? now : null, updated_at: now
    }, { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'REVIEWED', previous_status: previousStatus, new_status: status,
      change_summary: 'Purchasing Officer reviewed requested quantities.',
      changed_at: now, snapshot_data: decisions, ...nowFields()
    }, { transaction });
    await demand.notifyShop(req, request.shop_id, 'Purchase request reviewed',
      `Purchase request #${request.id} was ${status.toLowerCase()}.`, 'purchase_request', request.id, transaction);
    return db.PurchaseRequests.findByPk(request.id, {
      include: [{ model: db.PurchaseRequestItems, as: 'items' }], transaction
    });
  });
}

async function submitChangeRequest(req, requestId) {
  const { change_reason, items } = req.body;
  if (!change_reason || !Array.isArray(items) || !items.length) {
    throw httpError('change_reason and a non-empty items array are required.');
  }
  return db.sequelize.transaction(async transaction => {
    const request = await db.PurchaseRequests.findByPk(requestId, {
      include: [{ model: db.PurchaseRequestItems, as: 'items' }], transaction, lock: transaction.LOCK.UPDATE
    });
    if (!request) throw httpError('Purchase request not found.', 404);
    const cycle = await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    await assertShopAccess(req, request.shop_id, transaction);
    if (!['SUBMITTED', 'APPROVED'].includes(request.status)) throw httpError('Change requests are allowed only after submission and before consolidation.');
    if (cycle?.status && cycle.status !== 'OPEN') {
      throw httpError('Change requests are allowed only while the purchasing cycle is open.');
    }
    if (cycle?.request_close_at && new Date() > new Date(cycle.request_close_at)) {
      throw httpError('The purchasing request window is closed.');
    }
    const existingRun = await db.ConsolidationAllocations.count({
      include: [{ model: db.PurchaseRequestItems, as: 'purchaseRequestItem', where: { purchase_request_id: request.id }, required: true }],
      transaction
    });
    if (existingRun) throw httpError('A change request cannot be submitted after consolidation.');
    const pendingChange = await db.PurchaseRequestChangeRequests.count({
      where: { purchase_request_id: request.id, status: { [Op.in]: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] } },
      transaction
    });
    if (pendingChange) throw httpError('A change request is already pending review for this purchase request.', 409);
    const now = new Date();
    const change = await db.PurchaseRequestChangeRequests.create({
      purchase_request_id: request.id, requested_by: req.user.id,
      reviewed_by: null, change_reason: String(change_reason).trim(),
      status: 'SUBMITTED', requested_at: now, reviewed_at: null,
      review_remarks: null, ...nowFields()
    }, { transaction });
    for (const item of items) {
      const action = String(item.action_type || '').toUpperCase();
      if (!['ADD', 'UPDATE', 'REMOVE'].includes(action)) throw httpError('Change action_type must be ADD, UPDATE or REMOVE.');
      const existing = item.request_item_id ? request.items.find(i => Number(i.id) === Number(item.request_item_id)) : null;
      if (action !== 'ADD' && !existing) throw httpError('Existing request_item_id is required for UPDATE or REMOVE.');
      if (action === 'ADD') {
        if (!validId(item.product_id)) throw httpError('ADD requires product_id.');
        if (request.items.some(i => Number(i.product_id) === Number(item.product_id))) {
          throw httpError('Product already exists in request; use UPDATE instead of ADD.');
        }
        const activeProduct = await db.Products.findOne({ where: { id: Number(item.product_id), status: 'ACTIVE' }, attributes: ['id', 'unit_id'], transaction });
        if (!activeProduct) throw httpError('Product not found or inactive.');
        if (item.unit_id !== undefined && item.unit_id !== null) {
          if (!validId(item.unit_id) || (activeProduct.unit_id != null && Number(item.unit_id) !== Number(activeProduct.unit_id))) {
            throw httpError('Selected unit does not match the product catalogue unit.');
          }
        }
      }
      if (action === 'UPDATE' && item.unit_id !== undefined && item.unit_id !== null) {
        const targetProduct = await db.Products.findOne({ where: { id: existing.product_id, status: 'ACTIVE' }, attributes: ['id', 'unit_id'], transaction });
        if (!validId(item.unit_id) || (targetProduct?.unit_id != null && Number(item.unit_id) !== Number(targetProduct.unit_id))) {
          throw httpError('Selected unit does not match the product catalogue unit.');
        }
      }
      if (action === 'UPDATE' && (!Number.isFinite(Number(item.requested_quantity)) || Number(item.requested_quantity) <= 0)) throw httpError('UPDATE requires a positive requested_quantity.');
      await db.PurchaseRequestChangeRequestItems.create({
        change_request_id: change.id,
        request_item_id: existing ? existing.id : null,
        product_id: existing ? existing.product_id : Number(item.product_id),
        action_type: action,
        previous_quantity: existing ? existing.requested_quantity : null,
        requested_quantity: action === 'REMOVE' ? null : qty(item.requested_quantity),
        remarks: item.remarks || null, ...nowFields()
      }, { transaction });
    }
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'CHANGE_REQUEST_SUBMITTED', previous_status: request.status,
      new_status: request.status, change_summary: String(change_reason).trim(),
      changed_at: now, snapshot_data: items, ...nowFields()
    }, { transaction });
    return db.PurchaseRequestChangeRequests.findByPk(change.id, {
      include: [{ model: db.PurchaseRequestChangeRequestItems, as: 'items' }], transaction
    });
  });
}

async function decideChangeRequest(req, changeId) {
  const decision = String(req.body.decision || '').toUpperCase();
  if (!['APPROVE', 'REJECT'].includes(decision)) throw httpError('decision must be APPROVE or REJECT.');
  return db.sequelize.transaction(async transaction => {
    const change = await db.PurchaseRequestChangeRequests.findByPk(changeId, {
      include: [
        { model: db.PurchaseRequests, as: 'purchaseRequest', include: [{ model: db.PurchaseRequestItems, as: 'items' }] },
        { model: db.PurchaseRequestChangeRequestItems, as: 'items' }
      ], transaction, lock: transaction.LOCK.UPDATE
    });
    if (!change) throw httpError('Change request not found.', 404);
    const request = change.purchaseRequest;
    await getCycle(request.purchasing_cycle_id, req.accessScope.associationId, transaction);
    if (change.status !== 'SUBMITTED') throw httpError('Change request has already been decided.');
    const previousRequestStatus = request.status;
    if (decision === 'APPROVE') {
      for (const item of change.items) {
        if (item.action_type === 'ADD') {
          const exists = request.items.some(i => Number(i.product_id) === Number(item.product_id));
          if (exists) throw httpError('Cannot add a product that is already in this request.');
          const newItem = await db.PurchaseRequestItems.create({
            purchase_request_id: request.id, product_id: item.product_id,
            requested_quantity: item.requested_quantity, approved_quantity: null,
            item_status: 'SUBMITTED', remarks: item.remarks, ...nowFields()
          }, { transaction });
          request.items.push(newItem);
        } else {
          const target = request.items.find(i => Number(i.id) === Number(item.request_item_id));
          if (!target) throw httpError('Target request item no longer exists.', 409);
          if (item.action_type === 'REMOVE') {
            if (request.items.length <= 1) {
              throw httpError('Cannot remove the last remaining product from a purchase request.', 409);
            }
            if (db.PurchaseRequestChangeRequestItems?.update) {
              await db.PurchaseRequestChangeRequestItems.update(
                { request_item_id: null },
                { where: { request_item_id: target.id }, transaction }
              );
            }
            await target.destroy({ transaction });
            request.items = request.items.filter(i => Number(i.id) !== Number(target.id));
          } else {
            await target.update({
              requested_quantity: item.requested_quantity, approved_quantity: null,
              item_status: 'SUBMITTED', updated_at: new Date()
            }, { transaction });
          }
        }
      }
      await request.update({ status: 'SUBMITTED', reviewed_by: null, reviewed_at: null, locked_at: null, updated_at: new Date() }, { transaction });
    }
    const now = new Date();
    await change.update({
      status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      reviewed_by: req.user.id, reviewed_at: now,
      review_remarks: req.body.review_remarks || null, updated_at: now
    }, { transaction });
    await db.PurchaseRequestHistory.create({
      purchase_request_id: request.id, changed_by: req.user.id,
      action_type: 'CHANGE_REQUEST_' + decision,
      previous_status: previousRequestStatus, new_status: request.status,
      change_summary: change.change_reason, changed_at: now,
      snapshot_data: change.items.map(i => i.toJSON()), ...nowFields()
    }, { transaction });
    return change;
  });
}

async function runConsolidation(req, cycleId) {
  return db.sequelize.transaction(async transaction => {
    const cycle = await getCycle(cycleId, req.accessScope.associationId, transaction);
    await assertAreaAccess(req, cycle.area_id);
    if (cycle.status !== 'CLOSED') throw httpError('Close the purchasing cycle after all requests are reviewed before running consolidation.');
    if (db.PurchaseRequestChangeRequests?.count) {
      const pendingChanges = await db.PurchaseRequestChangeRequests.count({
        where: { status: { [Op.in]: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] } },
        include: [{ model: db.PurchaseRequests, as: 'purchaseRequest', where: { purchasing_cycle_id: cycle.id }, required: true }],
        transaction
      });
      if (pendingChanges) throw httpError('Resolve all pending purchase request change requests before running consolidation.', 409);
    }
    const requests = await db.PurchaseRequests.findAll({
      where: { purchasing_cycle_id: cycle.id, status: 'APPROVED' },
      include: [{ model: db.PurchaseRequestItems, as: 'items' }],
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (!requests.length) throw httpError('No approved purchase requests are available for consolidation.');
    const productMap = new Map();
    for (const request of requests) {
      for (const item of request.items) {
        const requestedMilli = toMilli(item.requested_quantity);
        const approvedMilli = item.approved_quantity === null ? 0 : toMilli(item.approved_quantity);
        const requested = fromMilli(requestedMilli);
        const approved = fromMilli(approvedMilli);
        const current = productMap.get(Number(item.product_id)) || { requestedMilli: 0, eligibleMilli: 0, rows: [] };
        current.requestedMilli += requestedMilli;
        current.eligibleMilli += approvedMilli;
        current.rows.push({ item, shop_id: request.shop_id, requestedMilli, approvedMilli, requested, approved });
        productMap.set(Number(item.product_id), current);
      }
    }
    const last = await db.ConsolidationRuns.max('run_number', {
      where: { purchasing_cycle_id: cycle.id }, transaction
    });
    const run = await db.ConsolidationRuns.create({
      purchasing_cycle_id: cycle.id, run_number: Number(last || 0) + 1,
      initiated_by: req.user.id, status: 'IN_PROGRESS',
      total_products: productMap.size, completed_at: null,
      remarks: req.body.remarks || null, ...nowFields()
    }, { transaction });
    const results = [];
    for (const [productId, aggregate] of productMap) {
      const totalRequested = fromMilli(aggregate.requestedMilli);
      const totalEligible = fromMilli(aggregate.eligibleMilli);
      const totalRejected = fromMilli(aggregate.requestedMilli - aggregate.eligibleMilli);
      const item = await db.ConsolidationItems.create({
        consolidation_run_id: run.id, product_id: productId,
        total_requested_quantity: totalRequested,
        eligible_quantity: totalEligible,
        rejected_quantity: totalRejected,
        status: aggregate.eligibleMilli > 0 ? 'ELIGIBLE' : 'REJECTED',
        ...nowFields()
      }, { transaction });
      for (const row of aggregate.rows) {
        await db.ConsolidationAllocations.create({
          consolidation_item_id: item.id,
          purchase_request_item_id: row.item.id,
          shop_id: row.shop_id,
          requested_quantity: row.requested,
          eligible_quantity: row.approved,
          rejected_quantity: fromMilli(row.requestedMilli - row.approvedMilli),
          allocation_status: row.approvedMilli > 0 ? 'ELIGIBLE' : 'REJECTED',
          rejection_reason: row.approvedMilli < row.requestedMilli ? 'Quantity not approved by Purchasing Officer.' : null,
          ...nowFields()
        }, { transaction });
      }
      const offers = await db.SupplierProductAvailability.findAll({
        where: { product_id: productId, is_available: true, status: 'ACTIVE' },
        include: [{
          model: db.SupplierOrganizations,
          as: 'supplierOrganization',
          where: { status: { [Op.in]: ['ACTIVE', 'APPROVED'] } },
          attributes: ['id'],
          required: true
        }],
        transaction
      });
      for (const offer of offers) {
        const previous = await db.MOQEvaluations.max('evaluation_version', {
          where: { consolidation_item_id: item.id, availability_id: offer.id }, transaction
        });
        const moq = offer.minimum_order_quantity === null ? 0 : n(offer.minimum_order_quantity);
        const result = moq <= 0 ? 'NO_MOQ' : aggregate.eligibleMilli >= toMilli(moq) ? 'MEETS_MOQ' : 'BELOW_MOQ';
        await db.MOQEvaluations.create({
          consolidation_item_id: item.id, availability_id: offer.id,
          evaluation_version: Number(previous || 0) + 1,
          evaluated_demand_quantity: totalEligible,
          applicable_moq: moq, evaluation_result: result,
          evaluated_by: req.user.id, evaluated_at: new Date(),
          remarks: null, ...nowFields()
        }, { transaction });
      }
      results.push({ product_id: productId, total_requested_quantity: totalRequested, eligible_quantity: totalEligible, supplier_offers_evaluated: offers.length });
    }
    await run.update({ status: 'COMPLETED', completed_at: new Date(), updated_at: new Date() }, { transaction });
    await cycle.update({ status: 'CONSOLIDATED', updated_at: new Date() }, { transaction });
    return { run, products: results };
  });
}

async function getConsolidation(req, cycleId) {
  const cycle = await getCycle(cycleId, req.accessScope.associationId);
  await assertAreaAccess(req, cycle.area_id);
  const allocationInclude = {
    model: db.ConsolidationAllocations,
    as: 'allocations',
    required: false,
    include: [
      { model: db.Shops, as: 'shop', attributes: ['id', 'shop_code', 'shop_name'] },
      { model: db.PurchaseRequestItems, as: 'purchaseRequestItem', attributes: ['id', 'requested_quantity', 'approved_quantity', 'item_status', 'remarks'] }
    ]
  };
  if (!req.accessScope.isAssociationWide &&
      !req.accessScope.representativeAreaIds?.includes(Number(cycle.area_id)) &&
      Array.isArray(req.accessScope.shopIds)) {
    allocationInclude.where = { shop_id: { [Op.in]: req.accessScope.shopIds } };
  }
  const runs = await db.ConsolidationRuns.findAll({
    where: { purchasing_cycle_id: cycle.id },
    include: [{ model: db.ConsolidationItems, as: 'items', include: [
      { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name', 'unit_id'],
        include: [{ model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name', 'abbreviation'] }] },
      allocationInclude,
      { model: db.MOQEvaluations, as: 'moqEvaluations', include: [
        { model: db.SupplierProductAvailability, as: 'supplierAvailability', attributes: ['id', 'supplier_organization_id', 'minimum_order_quantity', 'indicative_unit_price', 'currency_code'],
          include: [{ model: db.SupplierOrganizations, as: 'supplierOrganization', attributes: ['id', 'supplier_code', 'organization_name', 'status'] }] }
      ]}
    ]}],
    order: [['run_number', 'DESC']]
  });
  const sources = runs.flatMap(run => (run.items || []).flatMap(item => item.allocations || []));
  const sourceIds = [...new Set(sources.map(source => String(source.id)))];
  const links = sourceIds.length ? await db.PurchaseOrderAllocations.findAll({
    where: { consolidation_allocation_id: { [Op.in]: sourceIds } },
    attributes: ['consolidation_allocation_id'], raw: true
  }) : [];
  const linked = new Set(links.map(row => String(row.consolidation_allocation_id)));
  for (const source of sources) source.setDataValue('linked_to_purchase_order', linked.has(String(source.id)));
  return runs;
}

async function getRequestDetails(req, requestId) {
  const request = await db.PurchaseRequests.findByPk(requestId, {
    include: [
      { model: db.Shops, as: 'shop', attributes: ['id', 'shop_code', 'shop_name'] },
      { model: db.PurchaseRequestItems, as: 'items', include: [
        { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name', 'unit_id'],
          include: [{ model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name', 'abbreviation'] }] }
      ]},
      { model: db.PurchaseRequestChangeRequests, as: 'changeRequests', required: false, include: [
        { model: db.PurchaseRequestChangeRequestItems, as: 'items', include: [
          { model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name'] }
        ]}
      ]}
    ]
  });
  if (!request) throw httpError('Purchase request not found.', 404);
  await getCycle(request.purchasing_cycle_id, req.accessScope.associationId);
  await assertShopAccess(req, request.shop_id);
  return request;
}

async function listRequestChangeRequests(req, requestId) {
  const request = await db.PurchaseRequests.findByPk(requestId);
  if (!request) throw httpError('Purchase request not found.', 404);
  await getCycle(request.purchasing_cycle_id, req.accessScope.associationId);
  await assertShopAccess(req, request.shop_id);
  return db.PurchaseRequestChangeRequests.findAll({
    where: { purchase_request_id: request.id },
    include: [{
      model: db.PurchaseRequestChangeRequestItems,
      as: 'items',
      include: [{ model: db.Products, as: 'product', attributes: ['id', 'product_code', 'product_name'] }]
    }],
    order: [['requested_at', 'DESC'], ['id', 'DESC']]
  });
}

async function listRequestHistory(req, requestId) {
  const request = await db.PurchaseRequests.findByPk(requestId);
  if (!request) throw httpError('Purchase request not found.', 404);
  await getCycle(request.purchasing_cycle_id, req.accessScope.associationId);
  await assertShopAccess(req, request.shop_id);
  return db.PurchaseRequestHistory.findAll({
    where: { purchase_request_id: request.id },
    order: [['changed_at', 'ASC']]
  });
}

module.exports = {
  listCycles, createCycle, getCycleDetails, updateCycleStatus,
  listCycleRequests, getRequestDetails, createRequest, replaceRequestItems, submitRequest, cancelRequest,
  reviewRequest, listRequestChangeRequests, submitChangeRequest, decideChangeRequest,
  runConsolidation, getConsolidation, listRequestHistory
};
