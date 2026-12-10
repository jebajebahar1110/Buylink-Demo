'use strict';
const express = require('express');
const router = express.Router();
const controller = require('../controllers/purchaseOrder.controller');
const { authenticate, requireAssociationScope, requirePermission, requireRole, requireOperationalShopOwner } = require('../middlewares/auth');
const { authenticateSupplier } = require('../middlewares/supplierAuth');

router.get('/supplier/purchase-orders', authenticateSupplier, controller.supplierList);
router.get('/supplier/purchase-orders/:purchaseOrderId', authenticateSupplier, controller.supplierDetail);
router.post('/supplier/purchase-orders/:purchaseOrderId/acknowledge', authenticateSupplier, controller.supplierAcknowledge);

const association = [authenticate, requireAssociationScope];
const purchasingOfficer = requireRole('PURCHASING_OFFICER');
const shopOwner = requireRole('SHOP_OWNER');
router.get('/purchase-orders', ...association, purchasingOfficer, requirePermission('purchase_orders.view'), controller.list);
router.get('/purchase-orders/my-shop', ...association, shopOwner, requirePermission('shop.orders.read'), requireOperationalShopOwner, controller.shopList);
router.get('/purchase-orders/:purchaseOrderId/my-allocation', ...association, shopOwner, requirePermission('shop.orders.read'), requireOperationalShopOwner, controller.shopDetail);
router.get('/purchase-orders/:purchaseOrderId', ...association, purchasingOfficer, requirePermission('purchase_orders.view'), controller.detail);
router.post('/purchase-orders', ...association, purchasingOfficer, requirePermission('purchase_orders.issue'), controller.create);
router.post('/purchase-orders/:purchaseOrderId/allocations', ...association, purchasingOfficer, requirePermission('purchase_orders.issue'), controller.allocations);
router.post('/purchase-orders/:purchaseOrderId/issue', ...association, purchasingOfficer, requirePermission('purchase_orders.issue'), controller.issue);
router.get('/shop/purchase-orders', ...association, shopOwner, requirePermission('shop.orders.read'), requireOperationalShopOwner, controller.shopList);
module.exports = router;