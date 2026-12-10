'use strict';

const { Op } = require('sequelize');
const db = require('../../models');
const { SHOP_OWNER, activeShopAssignments, resolvePurchasingShop } = require('./shopOwnerProvisioning.service');

// Roles allowed to operate across their own association.
// Permissions are still required separately for every API.
const ASSOCIATION_WIDE_ROLES = [
  'ASSOCIATION_ADMIN',
  'PURCHASING_OFFICER',
  'FINANCE_OFFICER',
  'ASSOCIATION_COMMITTEE'
];

async function loadDataScope(user) {
  const associationId = user.association_id;

  if (!associationId) {
    const error = new Error('User is not linked to an association.');
    error.statusCode = 403;
    throw error;
  }

  const roleCodes = (user.roles || []).map(role => role.code);

  const isAssociationWide = roleCodes.some(code =>
    ASSOCIATION_WIDE_ROLES.includes(code)
  );

  // Active shop assignments belonging to this association.
  const shopAssignments = await activeShopAssignments(user.id);
  const assignedShopIds = [...new Set(shopAssignments.map(item => String(item.shop_id)))];
  let authorizedShops = [];

  if (assignedShopIds.length > 0) {
    authorizedShops = await db.Shops.findAll({
      where: {
        id: { [Op.in]: assignedShopIds }
      },
      attributes: ['id', 'area_id', 'status'],
      include: [{
        model: db.Areas,
        as: 'area',
        attributes: ['id', 'association_id'],
        where: {
          association_id: associationId
        },
        required: true
      }]
    });
  }

  const isShopOwner = roleCodes.includes(SHOP_OWNER);
  const purchasingShopId = isShopOwner ? resolvePurchasingShop(shopAssignments, authorizedShops) : null;
  const shopIds = isShopOwner
    ? purchasingShopId === null ? [] : [purchasingShopId]
    : authorizedShops.map(shop => Number(shop.id));

  // Active Area Representative assignments.
  // Date restrictions ensure expired/future assignments do not grant access.
  const today = new Date().toISOString().slice(0, 10);

  const representativeAssignments =
    await db.AreaRepresentativeAssignments.findAll({
      where: {
        user_id: user.id,
        status: 'ACTIVE',
        start_date: {
          [Op.lte]: today
        },
        [Op.or]: [
          { end_date: null },
          { end_date: { [Op.gte]: today } }
        ]
      },
      attributes: ['area_id'],
      include: [{
        model: db.Areas,
        as: 'area',
        attributes: ['id', 'association_id'],
        where: {
          association_id: associationId
        },
        required: true
      }]
    });

  const representativeAreaIds = [
    ...new Set(
      representativeAssignments.map(item => Number(item.area_id))
    )
  ];

  return {
    associationId: Number(associationId),
    roleCodes,
    isAssociationWide,
    shopIds,
    representativeAreaIds,
    ...(isShopOwner && { shopOwnerStatus: purchasingShopId === null ? 'PENDING' : 'OPERATIONAL' })
  };
}

module.exports = {
  loadDataScope,
  ASSOCIATION_WIDE_ROLES
};
