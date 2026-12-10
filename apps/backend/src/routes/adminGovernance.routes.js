'use strict';

const express = require('express');
const router = express.Router();
const controller = require('../controllers/adminGovernance.controller');
const { authenticate, requireAssociationScope, requireRole, requirePermission } = require('../middlewares/auth');

router.use(authenticate, requireAssociationScope);

router.get(
  '/settings',
  requireRole('ASSOCIATION_ADMIN'),
  requirePermission('settings.view'),
  controller.getSettings
);

router.patch(
  '/settings',
  requireRole('ASSOCIATION_ADMIN'),
  requirePermission('settings.manage'),
  controller.updateSetting
);

router.get(
  '/audit-logs',
  requireRole('ASSOCIATION_ADMIN', 'ASSOCIATION_COMMITTEE'),
  controller.listAuditLogs
);

module.exports = router;
