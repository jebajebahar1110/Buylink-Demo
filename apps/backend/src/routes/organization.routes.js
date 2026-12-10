'use strict';

const express = require('express');
const router = express.Router();

const controller = require('../controllers/organization.controller');
const { authenticate, requirePermission, requireAssociationScope, requireRoleAssignmentOnCreate } = require('../middlewares/auth');

router.use(authenticate, requireAssociationScope);

// Association profile
router.get('/association',
  requirePermission('association.view'),
  controller.getAssociation
);

router.patch('/association',
  requirePermission('association.update'),
  controller.updateAssociation
);

// Areas
router.get('/areas',
  requirePermission('areas.view'),
  controller.listAreas
);

router.post('/areas',
  requirePermission('areas.manage'),
  controller.createArea
);

router.patch('/areas/:areaId',
  requirePermission('areas.manage'),
  controller.updateArea
);

// Shops
router.get('/shops',
  requirePermission('shops.view'),
  controller.listShops
);

router.post('/shops',
  requirePermission('shops.manage'),
  controller.createShop
);

router.patch('/shops/:shopId',
  requirePermission('shops.manage'),
  controller.updateShop
);

// Users
router.get('/users',
  requirePermission('users.view'),
  controller.listUsers
);

router.post('/users',
  requirePermission('users.manage'),
  requireRoleAssignmentOnCreate,
  controller.createUser
);

router.patch('/users/:userId',
  requirePermission('users.manage'),
  controller.updateUser
);

// Role assignment
router.put('/users/:userId/roles',
  requirePermission('roles.assign'),
  controller.replaceUserRoles
);

// Shop user assignments
router.post('/shops/:shopId/users/:userId',
  requirePermission('shops.manage'),
  controller.assignShopUser
);

router.delete('/shops/:shopId/users/:userId',
  requirePermission('shops.manage'),
  controller.revokeShopUser
);

// Area Representative assignments
router.post('/areas/:areaId/representatives/:userId',
  requirePermission('areas.manage'),
  controller.assignAreaRepresentative
);

router.delete('/areas/:areaId/representatives/:userId',
  requirePermission('areas.manage'),
  controller.revokeAreaRepresentative
);

const admin = require('../controllers/admin.controller');
router.get('/roles', requirePermission('roles.view'), admin.listRoles);
router.post('/users/:userId/roles', requirePermission('roles.assign'), admin.assignRoles);
router.delete('/users/:userId/roles/:roleId', requirePermission('roles.assign'), admin.revokeRole);

module.exports = router;
