'use strict';

const router = require('express').Router();
const controller = require('../controllers/deliveryReceipt.controller');
const { authenticate, requireAssociationScope, requireRole, requirePermission, requireOperationalShopOwner } = require('../middlewares/auth');
const { authenticateSupplier } = require('../middlewares/supplierAuth');

router.post('/supplier/purchase-orders/:purchaseOrderId/delivery-batches', authenticateSupplier, controller.recordDelivery);
router.post('/shop/:shopId/delivery-batches/:batchId/receipts', authenticate,
  requireAssociationScope, requireRole('SHOP_OWNER'), requireOperationalShopOwner, requirePermission('shop.receipts.create'), controller.submitReceipt);

router.get('/shop/:shopId/purchase-orders/:purchaseOrderId/delivery-items', authenticate,
  requireAssociationScope, requireRole('SHOP_OWNER'), requireOperationalShopOwner, requirePermission('shop.receipts.read'), controller.listShopDeliveryItems);

const shop = [authenticate, requireAssociationScope, requireRole('SHOP_OWNER'), requireOperationalShopOwner];
const read = requirePermission('shop.receipts.read');
router.get('/deliveries/my-shop', ...shop, read, controller.mobileList);
router.get('/deliveries/:deliveryId/my-shop-details', ...shop, read, controller.mobileDetail);
router.get('/deliveries/:deliveryId/confirmations', ...shop, read, controller.mobileHistory);
router.post('/deliveries/:deliveryId/confirmations', ...shop, requirePermission('shop.receipts.create'), controller.mobileSubmit);

const purchasing = [authenticate, requireAssociationScope, requireRole('PURCHASING_OFFICER')];
router.get('/purchasing/delivery-discrepancies', ...purchasing,
  requirePermission('discrepancies.view'), controller.listDiscrepancies);
router.post('/purchasing/delivery-discrepancies/:discrepancyId/resolution', ...purchasing,
  requirePermission('discrepancies.review'), controller.resolveDiscrepancy);
router.get('/purchasing/delivery-notifications', ...purchasing,
  requirePermission('discrepancies.review'), controller.purchasingInbox);
router.get('/finance/delivery-handoffs', authenticate, requireAssociationScope, requireRole('FINANCE_OFFICER'),
  requirePermission('supplier_invoices.verify'), controller.financeInbox);

router.post('/shop/receipt-items/:receiptItemId/corrections', ...shop,
  requirePermission('shop.receipts.correction_request'), controller.requestCorrection);
router.get('/shop/receipt-items/:receiptItemId/corrections', ...shop, read, controller.correctionHistory);

module.exports = router;
