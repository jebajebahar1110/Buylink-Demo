'use strict';

const express = require('express');
const router = express.Router();
const controller = require('../controllers/adminSupplier.controller');
const { authenticate, requireAssociationScope, requireRole } = require('../middlewares/auth');

router.use(authenticate, requireAssociationScope);

const supplierReaders = requireRole(
  'ASSOCIATION_ADMIN',
  'PURCHASING_OFFICER',
  'FINANCE_OFFICER',
  'ASSOCIATION_COMMITTEE'
);
const associationAdmin = requireRole('ASSOCIATION_ADMIN');

router.get('/suppliers', supplierReaders, controller.listSuppliers);
router.post('/suppliers', associationAdmin, controller.createSupplier);
router.get('/suppliers/:supplierId', supplierReaders, controller.getSupplierDetail);

router.get('/supplier-applications', associationAdmin, controller.listSupplierApplications);
router.get('/supplier-applications/:supplierId', associationAdmin, controller.getSupplierApplicationDetail);
router.post('/supplier-applications/:supplierId/review', associationAdmin, controller.reviewSupplierApplication);

module.exports = router;
