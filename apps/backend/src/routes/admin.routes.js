'use strict';

const express = require('express');
const router = express.Router();

const controller = require('../controllers/admin.controller');

const {
  authenticate,
  requirePermission,
  requireRoleAssignmentOnCreate,
  requireAssociationScope
} = require('../middlewares/auth');

// All routes require a valid user and association context.
router.use(authenticate, requireAssociationScope);

// Dashboard
router.get(
  '/dashboard',
  requirePermission('association.dashboard.read'),
  controller.dashboard
);

// Association profile
router.get(
  '/association',
  requirePermission('association.view'),
  controller.getAssociation
);

router.patch(
  '/association',
  requirePermission('association.update'),
  controller.updateAssociation
);

// Areas
router.get(
  '/areas',
  requirePermission('areas.view'),
  controller.listAreas
);

router.post(
  '/areas',
  requirePermission('areas.manage'),
  controller.createArea
);

router.patch(
  '/areas/:areaId',
  requirePermission('areas.manage'),
  controller.updateArea
);

// Shops
router.get(
  '/shops',
  requirePermission('shops.view'),
  controller.listShops
);

router.post(
  '/shops',
  requirePermission('shops.manage'),
  controller.createShop
);

router.patch(
  '/shops/:shopId',
  requirePermission('shops.manage'),
  controller.updateShop
);

// Users
router.get(
  '/users',
  requirePermission('users.view'),
  controller.listUsers
);

router.post(
  '/users',
  requirePermission('users.manage'),
  requireRoleAssignmentOnCreate,
  controller.createUser
);

router.patch(
  '/users/:userId',
  requirePermission('users.manage'),
  controller.updateUser
);

// Roles
router.get(
  '/roles',
  requirePermission('roles.view'),
  controller.listRoles
);

router.post(
  '/users/:userId/roles',
  requirePermission('roles.assign'),
  controller.assignRoles
);

router.delete(
  '/users/:userId/roles/:roleId',
  requirePermission('roles.assign'),
  controller.revokeRole
);

// Shop authorized users
router.post(
  '/shops/:shopId/users',
  requirePermission('shops.manage'),
  controller.assignShopUser
);

router.delete(
  '/shops/:shopId/users/:userId',
  requirePermission('shops.manage'),
  controller.revokeShopUser
);

module.exports = router;
