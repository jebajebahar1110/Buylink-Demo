'use strict';

const db = require('../../models');
const { authenticateToken } = require('../services/auth.service');
const { loadDataScope } = require('../services/dataScope.service');
const { SHOP_OWNER } = require('../services/shopOwnerProvisioning.service');

function createAuthenticate({ allowRevoked = false } = {}) {
  return async function authenticate(req, res, next) {
    try {
      const authorization = req.headers.authorization;

      if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
          success: false,
          message: 'Authentication token is required.'
        });
      }

      const token = authorization.substring(7).trim();

      if (!token) {
        return res.status(401).json({
          success: false,
          message: 'Authentication token is required.'
        });
      }

      const authenticated = await authenticateToken(token, { allowRevoked });
      const { _authMeta, ...user } = authenticated;
      req.user = user;
      req.auth = _authMeta;
      req.accessScope = await loadDataScope(req.user);

      return next();
    } catch (error) {
      if (
        error.name === 'JsonWebTokenError' ||
        error.name === 'TokenExpiredError' ||
        error.name === 'NotBeforeError'
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid or expired authentication token.'
        });
      }

      if (error.statusCode) {
        return res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      }

      return next(error);
    }
  };
}

const authenticate = createAuthenticate();
const authenticateForLogout = createAuthenticate({ allowRevoked: true });

// All listed permissions are required.
function requirePermission(...requiredPermissions) {
  return (req, res, next) => {
    const granted = new Set(
      (req.user?.permissions || []).map(permission => permission.code)
    );

    const allowed = requiredPermissions.every(code => granted.has(code));

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
        requiredPermissions
      });
    }

    return next();
  };
}

// At least one listed role is required.
function requireRole(...requiredRoles) {
  return (req, res, next) => {
    const granted = new Set(
      (req.user?.roles || []).map(role => role.code)
    );

    const allowed = requiredRoles.some(role => granted.has(role));

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Your account does not have the required role.'
      });
    }

    return next();
  };
}

function shopOwnerPending(res) {
  return res.status(403).json({ success: false, message: 'One active purchasing shop is required.' });
}

function requireOperationalShopOwner(req, res, next) {
  const scope = req.accessScope;
  if (scope?.shopOwnerStatus !== 'OPERATIONAL' || scope.shopIds?.length !== 1) return shopOwnerPending(res);

  // Shop Owner actions cannot borrow authority from a separate role or area assignment.
  req.accessScope = { ...scope, isAssociationWide: false, representativeAreaIds: [] };
  return next();
}

function scopeShopOwnerPurchasingRead(req, res, next) {
  const scope = req.accessScope;
  const roles = scope.roleCodes;
  if (!roles.includes(SHOP_OWNER) || roles.includes('PURCHASING_OFFICER') ||
      roles.includes('ASSOCIATION_COMMITTEE')) return next();

  // Area Representatives still have their independently assigned area reads.
  if (scope.representativeAreaIds.length) {
    req.accessScope = { ...scope, isAssociationWide: false };
    return next();
  }
  return requireOperationalShopOwner(req, res, next);
}

function requireOperationalShopOwnerForCatalogue(req, res, next) {
  if (req.accessScope.roleCodes.length === 1 && req.accessScope.roleCodes.includes(SHOP_OWNER)) {
    return requireOperationalShopOwner(req, res, next);
  }
  return next();
}

// Verify that the user has an association context.
function requireAssociationScope(req, res, next) {
  if (!req.user?.association_id || !req.accessScope?.associationId) {
    return res.status(403).json({
      success: false,
      message: 'Association access is not available.'
    });
  }

  return next();
}

// Prevent clients from supplying another association ID.
function requireAssociationMatch(req, res, next) {
  const associationId = String(req.accessScope?.associationId || '');

  const suppliedIds = [
    req.params.associationId,
    req.body?.association_id,
    req.query?.association_id
  ].filter(value => value !== undefined && value !== null);

  if (suppliedIds.some(value => String(value) !== associationId)) {
    return res.status(403).json({
      success: false,
      message: 'Cross-association access is not permitted.'
    });
  }

  return next();
}

// Check a shop against association ownership and user assignments.
function requireShopScope(paramName = 'shopId') {
  return async (req, res, next) => {
    try {
      const shopId = Number(req.params[paramName]);

      if (!Number.isSafeInteger(shopId) || shopId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid shop ID is required.'
        });
      }

      const shop = await db.Shops.findOne({
        where: { id: shopId },
        attributes: ['id', 'area_id'],
        include: [{
          model: db.Areas,
          as: 'area',
          attributes: ['id', 'association_id'],
          where: {
            association_id: req.accessScope.associationId
          },
          required: true
        }]
      });

      if (!shop) {
        return res.status(404).json({
          success: false,
          message: 'Shop not found in your association.'
        });
      }

      const scope = req.accessScope;

      const hasAccess =
        scope.isAssociationWide ||
        scope.shopIds.includes(shopId) ||
        scope.representativeAreaIds.includes(Number(shop.area_id));

      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'You do not have access to this shop.'
        });
      }

      req.accessScope.currentShopId = shopId;
      req.accessScope.currentAreaId = Number(shop.area_id);

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

// Check an area against association ownership and active representative assignments.
function requireAreaScope(paramName = 'areaId') {
  return async (req, res, next) => {
    try {
      const areaId = Number(req.params[paramName]);

      if (!Number.isSafeInteger(areaId) || areaId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid area ID is required.'
        });
      }

      const area = await db.Areas.findOne({
        where: {
          id: areaId,
          association_id: req.accessScope.associationId
        },
        attributes: ['id', 'association_id']
      });

      if (!area) {
        return res.status(404).json({
          success: false,
          message: 'Area not found in your association.'
        });
      }

      const scope = req.accessScope;

      const hasAccess =
        scope.isAssociationWide ||
        scope.representativeAreaIds.includes(areaId);

      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'You do not have access to this area.'
        });
      }

      req.accessScope.currentAreaId = areaId;

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

// Safe query helpers: always add the authenticated association boundary.
function associationWhere(req, conditions = {}) {
  return {
    ...conditions,
    association_id: req.accessScope.associationId
  };
}

function shopWhere(req, conditions = {}) {
  if (!req.accessScope) {
    throw new Error('Authentication and data scope are required.');
  }

  if (req.accessScope.isAssociationWide) {
    return {
      ...conditions,
      association_id: req.accessScope.associationId
    };
  }

  return {
    ...conditions,
    id: {
      ...(conditions.id && typeof conditions.id === 'object'
        ? conditions.id
        : {}),
      [require('sequelize').Op.in]: req.accessScope.shopIds
    }
  };
}

function requireRoleAssignmentOnCreate(req, res, next) {
  if (req.body?.role_ids !== undefined || req.body?.role_codes !== undefined) {
    return requirePermission('roles.assign')(req, res, next);
  }
  return next();
}

module.exports = {
  requireRoleAssignmentOnCreate,
  authenticate,
  authenticateForLogout,
  requirePermission,
  requireRole,
  requireOperationalShopOwner,
  scopeShopOwnerPurchasingRead,
  requireOperationalShopOwnerForCatalogue,
  requireAssociationScope,
  requireAssociationMatch,
  requireShopScope,
  requireAreaScope,
  associationWhere,
  shopWhere
};
