'use strict';

const express = require('express');
const router = express.Router();
const { getMyShopProfile } = require('../services/shopProfile.service');
const {
  authenticate,
  requireAssociationScope,
  requireRole,
  requirePermission,
  requireOperationalShopOwner
} = require('../middlewares/auth');

router.get(
  '/shop/my-shop',
  authenticate,
  requireAssociationScope,
  requireRole('SHOP_OWNER'),
  requirePermission('shop.profile.read'),
  requireOperationalShopOwner,
  async (req, res, next) => {
    try {
      const data = await getMyShopProfile(req);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
