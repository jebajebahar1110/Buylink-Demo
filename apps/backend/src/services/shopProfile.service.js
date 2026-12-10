'use strict';

const db = require('../../models');

function httpError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Retrieve the authenticated Shop Owner's single active assigned shop
 * along with its area and association contact details.
 */
async function getMyShopProfile(req) {
  const scope = req.accessScope;
  if (!scope || scope.shopOwnerStatus !== 'OPERATIONAL' || !Array.isArray(scope.shopIds) || scope.shopIds.length !== 1) {
    throw httpError('One active purchasing shop is required.', 403);
  }

  const shopId = Number(scope.shopIds[0]);

  const shop = await db.Shops.findOne({
    where: { id: shopId, status: 'ACTIVE' },
    attributes: ['id', 'area_id', 'shop_code', 'shop_name', 'email', 'phone', 'address', 'status', 'created_at'],
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: ['id', 'association_id', 'area_code', 'area_name', 'status'],
      where: { association_id: scope.associationId },
      required: true,
      include: [{
        model: db.Associations,
        as: 'association',
        attributes: ['id', 'association_code', 'association_name', 'email', 'phone', 'address', 'status'],
        required: true
      }]
    }]
  });

  if (!shop) {
    throw httpError('Assigned shop not found.', 404);
  }

  const assignment = await db.ShopUserAssignments.findOne({
    where: { shop_id: shopId, user_id: req.user.id, status: 'ACTIVE' },
    attributes: ['id', 'assignment_type', 'is_primary', 'status', 'assigned_at']
  });

  return {
    shop: {
      id: shop.id,
      shop_code: shop.shop_code,
      shop_name: shop.shop_name,
      email: shop.email ?? null,
      phone: shop.phone ?? null,
      address: shop.address ?? null,
      status: shop.status,
      created_at: shop.created_at ?? null,
      area: shop.area ? {
        id: shop.area.id,
        area_code: shop.area.area_code,
        area_name: shop.area.area_name,
        status: shop.area.status
      } : null,
      assignment: assignment ? {
        id: assignment.id,
        assignment_type: assignment.assignment_type,
        is_primary: Boolean(assignment.is_primary),
        status: assignment.status,
        assigned_at: assignment.assigned_at ?? null
      } : null
    },
    association: shop.area?.association ? {
      id: shop.area.association.id,
      association_code: shop.area.association.association_code,
      association_name: shop.area.association.association_name,
      email: shop.area.association.email ?? null,
      phone: shop.area.association.phone ?? null,
      address: shop.area.association.address ?? null
    } : null
  };
}

module.exports = { getMyShopProfile };
