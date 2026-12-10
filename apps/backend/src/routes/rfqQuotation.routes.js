'use strict';

const express = require('express');
const router = express.Router();
const controller = require('../controllers/rfqQuotation.controller');
const {
  authenticate,
  requireAssociationScope,
  requirePermission,
  requireRole
} = require('../middlewares/auth');
const { authenticateSupplier, authenticateSupplierForLogout } = require('../middlewares/supplierAuth');

const purchasingOfficer = [authenticate, requireAssociationScope, requireRole('PURCHASING_OFFICER')];

// Association Purchasing Officer endpoints
router.get('/rfqs', ...purchasingOfficer, requirePermission('rfq.view'), controller.list);
router.post('/rfqs', ...purchasingOfficer, requirePermission('rfq.manage'), controller.create);
router.get('/rfqs/:rfqId', ...purchasingOfficer, requirePermission('rfq.view'), controller.detail);
router.post('/rfqs/:rfqId/issue', ...purchasingOfficer, requirePermission('rfq.manage'), controller.issue);
router.get('/rfqs/:rfqId/quotations', ...purchasingOfficer, requirePermission('quotations.view'), controller.quotations);
router.post('/rfqs/:rfqId/decision', ...purchasingOfficer, requirePermission('quotations.select_supplier'), controller.decide);
router.get(
  '/purchasing/supplier-offers',
  authenticate,
  requireAssociationScope,
  requireRole('ASSOCIATION_ADMIN', 'PURCHASING_OFFICER', 'ASSOCIATION_COMMITTEE'),
  controller.supplierOffers
);

// Supplier authentication and own-organization endpoints
router.post('/supplier/auth/login', controller.supplierLogin);
router.post('/supplier/auth/logout', authenticateSupplierForLogout, controller.supplierLogout);
router.get('/supplier/auth/me', authenticateSupplier, controller.supplierMe);
router.get('/supplier/profile', authenticateSupplier, controller.supplierProfile);
router.patch('/supplier/profile', authenticateSupplier, controller.updateSupplierProfile);
router.get('/supplier/rfqs', authenticateSupplier, controller.supplierRfqs);
router.get('/supplier/rfqs/:rfqId', authenticateSupplier, controller.supplierRfqDetail);
router.get('/supplier/quotations', authenticateSupplier, controller.supplierQuotations);
router.post('/supplier/quotations', authenticateSupplier, controller.createQuotation);
router.post('/supplier/quotations/:quotationId/submit', authenticateSupplier, controller.submitQuotation);
router.post('/supplier/quotations/:quotationId/revise', authenticateSupplier, controller.reviseQuotation);
router.get('/supplier/quotations/:quotationId/versions', authenticateSupplier, controller.quotationVersions);

module.exports = router;
