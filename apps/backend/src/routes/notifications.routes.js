'use strict';

const express = require('express');
const router = express.Router();
const controller = require('../controllers/notifications.controller');
const {
  authenticate,
  requireAssociationScope,
  requireRole,
  requireOperationalShopOwner
} = require('../middlewares/auth');

function scopeShopOwnerNotifications(req, res, next) {
  const roles = req.accessScope?.roleCodes || [];
  if (roles.length === 1 && roles.includes('SHOP_OWNER')) {
    return requireOperationalShopOwner(req, res, next);
  }
  return next();
}

const allowedRoles = [
  authenticate,
  requireAssociationScope,
  requireRole(
    'ASSOCIATION_ADMIN',
    'PURCHASING_OFFICER',
    'FINANCE_OFFICER',
    'ASSOCIATION_COMMITTEE',
    'SHOP_OWNER'
  ),
  scopeShopOwnerNotifications
];

router.get('/notifications', ...allowedRoles, controller.list);
router.patch('/notifications/:id/read', ...allowedRoles, controller.markRead);

module.exports = router;
