'use strict';

const { Op } = require('sequelize');
const db = require('../../models');

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function isOpen(cycle, now = new Date()) {
  return cycle.status === 'OPEN' &&
    now >= new Date(cycle.request_open_at) && now <= new Date(cycle.request_close_at);
}

async function lockArea(req, areaId, transaction) {
  const scope = req.accessScope;
  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: scope.associationId },
    transaction, lock: transaction.LOCK.UPDATE
  });
  if (!area) fail('Area not found in your association.', 404);
  return area;
}

async function notify(req, recipients, type, title, message, entity, id, transaction) {
  const userIds = [...new Set(recipients.map(String))];
  if (!userIds.length) return;
  const notification = await db.Notifications.create({
    notification_type: type, title, message, related_entity_type: entity,
    related_entity_id: id, created_by: req.user.id
  }, { transaction });
  await db.NotificationRecipients.bulkCreate(userIds.map(user_id => ({
    notification_id: notification.id, user_id
  })), { transaction });
}

async function notifyOfficers(req, title, message, entity, id, transaction) {
  const users = await db.Users.findAll({
    attributes: ['id'], where: { association_id: req.accessScope.associationId, status: 'ACTIVE' },
    include: [{ association: 'roles', required: true, attributes: [], through: { attributes: [] },
      where: { role_code: 'PURCHASING_OFFICER', status: 'ACTIVE' } }],
    transaction
  });
  await notify(req, users.map(user => user.id), 'PURCHASING_DEMAND', title, message, entity, id, transaction);
}

async function notifyShop(req, shopId, title, message, entity, id, transaction) {
  const assignments = await db.ShopUserAssignments.findAll({
    attributes: ['user_id'], where: { shop_id: shopId, status: 'ACTIVE', assignment_type: 'SHOP_OWNER' },
    include: [{ association: 'user', required: true, attributes: [],
      where: { association_id: req.accessScope.associationId, status: 'ACTIVE' },
      include: [{ association: 'roles', required: true, attributes: [], through: { attributes: [] },
        where: { role_code: 'SHOP_OWNER', status: 'ACTIVE' } }] }],
    transaction
  });
  await notify(req, assignments.map(row => row.user_id), 'PURCHASING_DEMAND', title, message, entity, id, transaction);
}

async function submit(req) {
  const items = req.body.items;
  if (!Array.isArray(items) || !items.length || items.length > 100) fail('Select between 1 and 100 products.');
  const quantities = new Map();
  for (const item of items) {
    const id = Number(item?.product_id);
    const quantity = Number(item?.requested_quantity);
    const milli = Math.round(quantity * 1000);
    if (!['number', 'string'].includes(typeof item?.product_id) ||
        !['number', 'string'].includes(typeof item?.requested_quantity) ||
        !Number.isSafeInteger(id) || id < 1 || quantities.has(id) ||
        !Number.isFinite(quantity) || milli < 1 || quantity > 999999999) {
      fail('Use unique products and positive quantities.');
    }
    quantities.set(id, milli / 1000);
  }
  return db.sequelize.transaction(async transaction => {
    const shop = await db.Shops.findByPk(req.accessScope.shopIds[0], { transaction });
    if (!shop || shop.status !== 'ACTIVE') fail('Active shop assignment required.', 403);
    await lockArea(req, shop.area_id, transaction);
    const now = new Date();
    const cycle = await db.PurchasingCycles.findOne({
      where: { area_id: shop.area_id, status: 'OPEN',
        request_open_at: { [Op.lte]: now }, request_close_at: { [Op.gte]: now } },
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (cycle) fail('A purchasing cycle is open. Submit an official purchase request instead.', 409);
    const scheduled = await db.PurchasingCycles.findOne({
      where: { area_id: shop.area_id, status: 'OPEN', request_open_at: { [Op.gt]: now } },
      order: [['request_open_at', 'ASC']], transaction, lock: transaction.LOCK.UPDATE
    });
    const pending = await db.NextCycleDemands.findOne({
      where: { shop_id: shop.id, [Op.or]: [
        { purchasing_cycle_id: null },
        ...(scheduled ? [{ purchasing_cycle_id: scheduled.id }] : [])
      ] }, transaction, lock: transaction.LOCK.UPDATE
    });
    if (pending) fail('Your shop already has a pending next-cycle request.', 409);
    const products = await db.Products.findAll({
      where: { id: { [Op.in]: [...quantities.keys()] }, status: 'ACTIVE' },
      attributes: ['id', 'product_name'], transaction
    });
    if (products.length !== quantities.size) fail('One or more products are unavailable.');
    const demand = await db.NextCycleDemands.create({
      shop_id: shop.id, area_id: shop.area_id, created_by: req.user.id, created_at: now,
      purchasing_cycle_id: scheduled?.id ?? null,
      items: products.map(product => ({ product_id: Number(product.id), product_name: product.product_name,
        requested_quantity: quantities.get(Number(product.id)) }))
    }, { transaction });
    await notifyOfficers(req, 'New next-cycle demand', `${shop.shop_name} requested the next purchasing cycle.`,
      'next_cycle_demand', demand.id, transaction);
    await notifyShop(req, shop.id, 'Next-cycle demand received', scheduled
      ? `You can submit your official request when ${scheduled.cycle_name} opens on ${new Date(scheduled.request_open_at).toISOString()}.`
      : 'Your demand is pending Purchasing Officer review.',
      'next_cycle_demand', demand.id, transaction);
    return demand;
  });
}

async function list(req, own) {
  const scope = req.accessScope;
  const areas = await db.Areas.findAll({
    attributes: ['id', 'area_name'], where: { association_id: scope.associationId }
  });
  let ids = areas.map(area => Number(area.id));
  if (!own && !scope.isAssociationWide) ids = ids.filter(id => scope.representativeAreaIds.includes(id));
  const rows = await db.NextCycleDemands.findAll({
    where: { area_id: { [Op.in]: ids }, ...(own ? { shop_id: scope.shopIds[0] } : {}) },
    order: [['id', 'DESC']]
  });
  const shopIds = [...new Set(rows.map(row => row.shop_id))];
  const cycleIds = [...new Set(rows.map(row => row.purchasing_cycle_id).filter(Boolean))];
  const [shops, cycles, requests] = await Promise.all([
    db.Shops.findAll({ where: { id: shopIds }, attributes: ['id', 'shop_name'] }),
    db.PurchasingCycles.findAll({ where: { id: cycleIds } }),
    db.PurchaseRequests.findAll({ where: { purchasing_cycle_id: cycleIds, shop_id: shopIds },
      attributes: ['id', 'shop_id', 'purchasing_cycle_id', 'status'] })
  ]);
  const shopNames = new Map(shops.map(shop => [String(shop.id), shop.shop_name]));
  const areaNames = new Map(areas.map(area => [String(area.id), area.area_name]));
  const cycleById = new Map(cycles.map(cycle => [String(cycle.id), cycle]));
  const requestByCycleShop = new Map(requests.map(request => [
    `${request.purchasing_cycle_id}:${request.shop_id}`, request
  ]));
  return rows.map(row => {
    const cycle = cycleById.get(String(row.purchasing_cycle_id));
    const request = requestByCycleShop.get(`${row.purchasing_cycle_id}:${row.shop_id}`);
    const status = request && !['DRAFT', 'CANCELLED'].includes(request.status) ? 'SUBMITTED'
      : !cycle ? 'PENDING'
        : isOpen(cycle) ? 'CYCLE_OPENED'
          : cycle.status === 'OPEN' && new Date() < new Date(cycle.request_open_at) ? 'SCHEDULED'
            : 'CYCLE_CLOSED';
    return { ...row.toJSON(), shop_name: shopNames.get(String(row.shop_id)),
      area_name: areaNames.get(String(row.area_id)), status,
      request_open_at: cycle?.request_open_at, request_id: request?.id };
  });
}

async function opened(req, cycle, transaction) {
  const demands = await db.NextCycleDemands.findAll({
    where: { area_id: cycle.area_id, purchasing_cycle_id: null }, transaction, lock: transaction.LOCK.UPDATE
  });
  for (const demand of demands) {
    await demand.update({ purchasing_cycle_id: cycle.id }, { transaction });
    await notifyShop(req, demand.shop_id, 'Purchasing cycle available',
      `${cycle.cycle_name} accepts requests from ${new Date(cycle.request_open_at).toISOString()} until ${new Date(cycle.request_close_at).toISOString()}. Submit your official request from My Requests.`,
      'purchasing_cycle', cycle.id, transaction);
  }
}

module.exports = { isOpen, lockArea, list, submit, opened, notifyOfficers, notifyShop };
