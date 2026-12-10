'use strict';

const router = require('express').Router();
const service = require('../services/productProposal.service');
const { authenticateSupplier } = require('../middlewares/supplierAuth');
const { authenticate, requireRole, requireAssociationScope, requirePermission } = require('../middlewares/auth');

const respond = (operation, status = 200) => async (req, res, next) => {
  try {
    return res.status(status).json({ success: true, data: await operation(req) });
  } catch (error) {
    return next(error);
  }
};

const supplier = '/supplier/product-proposals';
router.get(supplier, authenticateSupplier, respond(req => service.list(req.query, req.supplierUser)));
router.get(supplier + '/lookups', authenticateSupplier, respond(service.lookups));
router.post(supplier, authenticateSupplier, respond(req => service.create(req.body, req.supplierUser), 201));
router.get(supplier + '/:id', authenticateSupplier, respond(req => service.detail(req.params.id, req.supplierUser)));
router.patch(supplier + '/:id', authenticateSupplier, respond(req => service.edit(req.params.id, req.body, req.supplierUser)));
router.post(supplier + '/:id/submit', authenticateSupplier, respond(req => service.submit(req.params.id, req.body, req.supplierUser)));

const admin = '/admin/product-proposals';
const reviewer = [authenticate, requireAssociationScope, requireRole('ASSOCIATION_ADMIN')];
const view = requirePermission('product_proposals.review');
router.get(admin, ...reviewer, view, respond(req => service.list(req.query)));
router.get(admin + '/:id', ...reviewer, view, respond(req => service.detail(req.params.id)));
router.post(admin + '/:id/approve', ...reviewer, view, requirePermission('product_proposals.approve'),
  respond(req => service.decide(req.params.id, req.body, req.user, 'APPROVED')));
router.post(admin + '/:id/reject', ...reviewer, view, requirePermission('product_proposals.reject'),
  respond(req => service.decide(req.params.id, req.body, req.user, 'REJECTED')));

module.exports = router;
