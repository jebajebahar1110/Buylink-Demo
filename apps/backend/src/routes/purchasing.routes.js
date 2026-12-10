'use strict';
const express = require('express');
const router = express.Router();
const controller = require('../controllers/purchasing.controller');
const analyticsController = require('../controllers/purchasingAnalytics.controller');
const { authenticate, requireAssociationScope, requirePermission, requireRole,
  requireOperationalShopOwner, scopeShopOwnerPurchasingRead } = require('../middlewares/auth');

router.use(authenticate, requireAssociationScope);

const purchasingOfficer = requireRole('PURCHASING_OFFICER');
const shopOwner = requireRole('SHOP_OWNER');
const monitor = requireRole('PURCHASING_OFFICER', 'SHOP_OWNER', 'ASSOCIATION_COMMITTEE');
const analyticsReader = requireRole('ASSOCIATION_COMMITTEE', 'PURCHASING_OFFICER');

router.get('/analytics/cycles', analyticsReader, requirePermission('purchasing.summary.read'), analyticsController.getPurchasingAnalytics);
router.get('/analytics/demand', analyticsReader, requirePermission('purchasing.summary.read'), analyticsController.getDemandAnalysis);

router.get('/next-cycle-demands', purchasingOfficer, requirePermission('consolidation.manage'), controller.listNextCycleDemand);
router.get('/next-cycle-demands/mine', shopOwner, requirePermission('shop.requests.read'), requireOperationalShopOwner, controller.listMyNextCycleDemand);
router.post('/next-cycle-demands', shopOwner, requirePermission('shop.requests.create'), requireOperationalShopOwner, controller.submitNextCycleDemand);

router.get('/cycles',
  (req, res, next) => {
    const codes = (req.user.permissions || []).map(p => p.code);
    const roles = (req.user.roles || []).map(r => r.code);
    if (codes.includes('purchase_requests.view') || codes.includes('shop.requests.read') ||
        roles.includes('SHOP_OWNER') || roles.includes('PURCHASING_OFFICER')) return next();
    return res.status(403).json({ success: false, message: 'You do not have permission to view purchasing cycles.' });
  },
  scopeShopOwnerPurchasingRead,
  controller.listCycles
);
router.post('/cycles', purchasingOfficer, requirePermission('consolidation.manage'), controller.createCycle);
router.get('/cycles/:cycleId', monitor, scopeShopOwnerPurchasingRead, controller.getCycle);
router.patch('/cycles/:cycleId/status', purchasingOfficer, requirePermission('consolidation.manage'), controller.updateCycleStatus);
router.get('/cycles/:cycleId/requests', monitor, scopeShopOwnerPurchasingRead, controller.listRequests);
router.get('/requests/:requestId', monitor, scopeShopOwnerPurchasingRead, controller.getRequest);
router.post('/cycles/:cycleId/requests', shopOwner, requirePermission('shop.requests.create'), requireOperationalShopOwner, controller.createRequest);
router.put('/requests/:requestId/items', shopOwner, requirePermission('shop.requests.update'), requireOperationalShopOwner, controller.replaceRequestItems);
router.post('/requests/:requestId/submit', shopOwner, requirePermission('shop.requests.create'), requireOperationalShopOwner, controller.submitRequest);
router.post('/requests/:requestId/cancel', shopOwner, requirePermission('shop.requests.cancel'), requireOperationalShopOwner, controller.cancelRequest);
router.post('/requests/:requestId/review', purchasingOfficer, requirePermission('purchase_requests.review'), controller.reviewRequest);
router.get('/requests/:requestId/change-requests', monitor, scopeShopOwnerPurchasingRead, controller.listChangeRequests);
router.post('/requests/:requestId/change-requests', shopOwner, requirePermission('shop.requests.change_request'), requireOperationalShopOwner, controller.submitChangeRequest);
router.post('/change-requests/:changeRequestId/decision', purchasingOfficer, requirePermission('purchase_requests.decide'), controller.decideChangeRequest);
router.get('/requests/:requestId/history', monitor, scopeShopOwnerPurchasingRead, controller.requestHistory);
router.post('/cycles/:cycleId/consolidate', purchasingOfficer, requirePermission('consolidation.manage'), controller.runConsolidation);
router.get('/cycles/:cycleId/consolidation', monitor, scopeShopOwnerPurchasingRead, controller.getConsolidation);

module.exports = router;
