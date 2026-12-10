'use strict';

const db = require('../../models');
const { Op } = require('sequelize');

const ASSOCIATION_ROLES = new Set([
  'ASSOCIATION_ADMIN',
  'PURCHASING_OFFICER',
  'FINANCE_OFFICER',
  'ASSOCIATION_COMMITTEE'
]);

function getUserRoleCodes(req) {
  return new Set((req.user?.roles || []).map(role => role.code));
}

function getResourceId(req, options = {}) {
  const source = options.source || 'params';
  const key = options.key || 'shopId';

  let value;

  if (source === 'body') value = req.body?.[key];
  else if (source === 'query') value = req.query?.[key];
  else value = req.params?.[key];

  if (value === undefined || value === null || value === '') {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function badRequest(res, message) {
  return res.status(400).json({
    success: false,
    message
  });
}

function forbidden(res, message = 'You are not authorized to access this resource.') {
  return res.status(403).json({
    success: false,
    message
  });
}

function requireShopAccess(options = {}) {
  return async function shopAccessMiddleware(req, res, next) {
    try {
      if (!req.user?.id || !req.user?.association_id) {
        return forbidden(res, 'Authenticated association user is required.');
      }

      const shopId = getResourceId(req, options);

      if (!shopId) {
        return badRequest(res, 'A valid shop ID is required.');
      }

      const shop = await db.Shops.findOne({
        where: { id: shopId },
        include: [{
          model: db.Areas,
          as: 'area',
          required: true,
          attributes: ['id', 'association_id']
        }]
      });

      if (!shop || !shop.area) {
        return res.status(404).json({
          success: false,
          message: 'Shop not found.'
        });
      }

      if (Number(shop.area.association_id) !== Number(req.user.association_id)) {
        return forbidden(res);
      }

      const roleCodes = getUserRoleCodes(req);

      // Association-level roles may access shops in their association.
      if ([...ASSOCIATION_ROLES].some(code => roleCodes.has(code))) {
        req.authorizedShop = shop;
        return next();
      }

      // Shop Owners must have an active assignment to the shop.
      const shopAssignment = await db.ShopUserAssignments.findOne({
        where: {
          shop_id: shopId,
          user_id: req.user.id,
          status: 'ACTIVE'
        }
      });

      if (shopAssignment) {
        req.authorizedShop = shop;
        return next();
      }

      // Area Representatives may access shops within their active assigned areas.
      const today = new Date().toISOString().slice(0, 10);

      const areaAssignment = await db.AreaRepresentativeAssignments.findOne({
        where: {
          user_id: req.user.id,
          area_id: shop.area_id,
          status: 'ACTIVE',
          start_date: { [Op.lte]: today },
          [Op.or]: [
            { end_date: null },
            { end_date: { [Op.gte]: today } }
          ]
        }
      });

      if (!areaAssignment) {
        return forbidden(res, 'You are not assigned to this shop or its area.');
      }

      req.authorizedShop = shop;
      req.authorizedAreaAssignment = areaAssignment;

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = requireShopAccess;
