'use strict';

const router = require('express').Router();
const controller = require('../controllers/financeRead.controller');
const { authenticate, requireAssociationScope, requireRole, requirePermission, requireOperationalShopOwner } = require('../middlewares/auth');

const { authenticateSupplier } = require('../middlewares/supplierAuth');

router.post('/supplier/purchase-orders/:purchaseOrderId/invoices', authenticateSupplier, controller.submitInvoice);

const finance = [authenticate, requireAssociationScope, requireRole('FINANCE_OFFICER')];
router.get('/finance/shop-advances', ...finance,
  requirePermission('shop_advances.view'), controller.listShopAdvances);
router.get('/finance/shop-advances/excess',
  authenticate, requireAssociationScope, requireRole('FINANCE_OFFICER', 'ASSOCIATION_COMMITTEE'),
  requirePermission('shop_advances.view'), controller.listExcessShopAdvances);
router.get('/finance/purchase-orders/:purchaseOrderId/invoices', ...finance,
  requirePermission('supplier_invoices.view'), controller.listInvoices);
router.get('/finance/purchase-orders/:purchaseOrderId/reconciliations', ...finance,
  requirePermission('reconciliation.view'), controller.listReconciliations);

router.get('/finance/purchase-orders/:purchaseOrderId/invoices/:invoiceId/comparison', ...finance,
  requirePermission('reconciliation.view'), controller.compareInvoice);
router.get('/finance/supplier-payments', ...finance,
  requirePermission('supplier_payments.view'), controller.listSupplierPayments);
router.get('/finance/shop-payments', ...finance,
  requirePermission('shop_payments.view'), controller.listAdminShopPayments);

const shopPayments = [authenticate, requireAssociationScope, requireRole('SHOP_OWNER'), requirePermission('shop.payments.read'), requireOperationalShopOwner];
router.get('/payments/my-shop/financial-summary', ...shopPayments, controller.shopFinancialSummary);
router.get('/payments/my-shop/obligations', ...shopPayments, controller.listObligations);
router.get('/payments/my-shop/advances', ...shopPayments, controller.listMyShopAdvances);
router.get('/payments/my-shop', ...shopPayments, controller.listShopPayments);
router.get('/payments/:paymentId/my-shop-details', ...shopPayments, controller.shopPaymentDetail);

module.exports = router;
