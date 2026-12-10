'use strict';

const express = require('express');
const router = express.Router();
const controller = require('../controllers/catalogue.controller');
const { authenticate, requireRole, requireOperationalShopOwnerForCatalogue } = require('../middlewares/auth');
const { authenticateSupplier } = require('../middlewares/supplierAuth');

router.get('/catalogue/categories', authenticate, requireOperationalShopOwnerForCatalogue, controller.listCategories);
router.get('/catalogue/brands', authenticate, requireOperationalShopOwnerForCatalogue, controller.listBrands);
router.get('/catalogue/units', authenticate, requireOperationalShopOwnerForCatalogue, controller.listUnits);
router.get('/catalogue/products', authenticate, requireOperationalShopOwnerForCatalogue, controller.listProducts);

const administrator = [authenticate, requireRole('ASSOCIATION_ADMIN')];
router.post('/catalogue/categories', ...administrator, controller.createCategory);
router.post('/catalogue/brands', ...administrator, controller.createBrand);
router.post('/catalogue/units', ...administrator, controller.createUnit);
router.post('/catalogue/products', ...administrator, controller.createProduct);
router.patch('/catalogue/products/:productId', ...administrator, controller.updateProduct);

router.get('/supplier/catalogue/products', authenticateSupplier, controller.listProducts);
router.get('/supplier/catalogue/categories', authenticateSupplier, controller.supplierCategories);
router.get('/supplier/catalogue/products/:productId/availability/history', authenticateSupplier, controller.supplierHistory);
router.get('/supplier/catalogue/availability', authenticateSupplier, controller.supplierAvailability);
router.put('/supplier/catalogue/products/:productId/availability', authenticateSupplier, controller.saveSupplierAvailability);

module.exports = router;