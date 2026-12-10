'use strict';

const router = require('express').Router();
const { calculateShopLiabilitiesForOrder } = require('../services/shopLiability.service');
const { submitShopPayment, verifyShopPayment } = require('../services/shopPaymentWorkflow.service');
const {
  submitShopAdvancePayment,
  verifyShopAdvancePayment,
  escalateOverdueAdvanceVerifications
} = require('../services/shopAdvance.service');
const {
  createExcessRequest,
  recordCommitteeReview,
  decideExcessRequest,
  applyExcessAdjustment,
  executeExcessRefund,
  verifyExcessRefund
} = require('../services/shopAdvanceExcess.service');
const {
  authenticate,
  requireAssociationScope,
  requireRole,
  requirePermission,
  requireOperationalShopOwner
} = require('../middlewares/auth');

function respond(operation, status = 200) {
  return async (req, res, next) => {
    try {
      return res.status(status).json({ success: true, data: await operation(req) });
    } catch (error) {
      return next(error);
    }
  };
}

router.post(
  '/payments/my-shop',
  authenticate,
  requireAssociationScope,
  requireRole('SHOP_OWNER'),
  requirePermission('shop.payments.submit'),
  requireOperationalShopOwner,
  respond(submitShopPayment, 201)
);

router.post(
  '/finance/shop-payments/:id/verify',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_payments.verify'),
  respond(verifyShopPayment, 200)
);

router.post(
  '/payments/my-shop/advances',
  authenticate,
  requireAssociationScope,
  requireRole('SHOP_OWNER'),
  requirePermission('shop.payments.submit'),
  requireOperationalShopOwner,
  respond(submitShopAdvancePayment, 201)
);

router.post(
  '/finance/shop-advance-payments/:id/verify',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_payments.verify'),
  respond(verifyShopAdvancePayment, 200)
);

router.post(
  '/finance/shop-advances/escalate-overdue',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_payments.verify'),
  respond(req => escalateOverdueAdvanceVerifications({
    actorUserId: req.user.id,
    associationId: req.associationId ?? req.accessScope?.associationId
  }), 200)
);

router.post(
  '/finance/purchase-orders/:purchaseOrderId/shop-liabilities/calculate',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('reconciliation.manage'),
  respond(calculateShopLiabilitiesForOrder, 200)
);

router.post(
  '/finance/shop-advances/:id/excess-requests',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_advances.excess.request'),
  respond(createExcessRequest, 201)
);

router.post(
  '/finance/shop-advance-requests/:id/committee-review',
  authenticate,
  requireAssociationScope,
  requireRole('ASSOCIATION_COMMITTEE'),
  requirePermission('shop_advances.committee_review'),
  respond(recordCommitteeReview, 200)
);

router.post(
  '/finance/shop-advance-requests/:id/decide',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_advances.excess.decide'),
  respond(decideExcessRequest, 200)
);

router.post(
  '/finance/shop-advance-requests/:id/apply-adjustment',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_advances.adjustment.apply'),
  respond(applyExcessAdjustment, 200)
);

router.post(
  '/finance/shop-advance-requests/:id/execute-refund',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_advances.refund.execute'),
  respond(executeExcessRefund, 201)
);

router.post(
  '/finance/shop-advance-refunds/:id/verify',
  authenticate,
  requireAssociationScope,
  requireRole('FINANCE_OFFICER'),
  requirePermission('shop_advances.refund.verify'),
  respond(verifyExcessRefund, 200)
);

module.exports = router;
