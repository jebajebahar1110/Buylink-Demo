'use strict';
const express = require('express');
const router = express.Router();
const proof = require('../services/supplierDeliveryProof.service');
const operations = require('../services/supplierOperations.service');
const portal = require('../services/supplierPortal.service');
const invoices = require('../services/supplierInvoice.service');
const finance = require('../services/supplierFinanceWorkflow.service');
const clarification = require('../services/supplierInvoiceClarification.service');
const { authenticateSupplier } = require('../middlewares/supplierAuth');
const { authenticate, requireAssociationScope, requireRole, requirePermission } = require('../middlewares/auth');
const respond = operation => async (req,res,next) => {
  try { res.json({ success:true, data:await operation(req) }); }
  catch (error) {
    if (portal.missingTable(error)) return res.status(503).json({ success:false, message:'Supplier portal feature is not available in this environment.' });
    return next(error);
  }
};
router.get('/supplier/deliveries',authenticateSupplier,respond(operations.deliveries));
router.get('/supplier/deliveries/:id',authenticateSupplier,respond(operations.delivery));
router.get('/supplier/invoices',authenticateSupplier,respond(operations.invoices));
router.get('/supplier/invoices/:id',authenticateSupplier,respond(operations.invoice));
router.post('/supplier/invoices/:id/replacement',authenticateSupplier,respond(invoices.replaceInvoice));
router.get('/supplier/purchase-orders/:id/invoice-eligibility',authenticateSupplier,respond(operations.eligibility));
router.get('/supplier/payments',authenticateSupplier,respond(operations.payments));
router.get('/supplier/payments/:id',authenticateSupplier,respond(operations.payment));
router.get('/supplier/dashboard',authenticateSupplier,respond(portal.summary));
router.get('/supplier/reports',authenticateSupplier,respond(portal.summary));
router.get('/supplier/notifications',authenticateSupplier,respond(portal.notifications));
router.patch('/supplier/notifications/:type/:id',authenticateSupplier,respond(portal.setNotificationRead));
router.get('/purchasing/receipt-items',authenticate,requireAssociationScope,
  requireRole('PURCHASING_OFFICER'),requirePermission('supplier_invoice_eligibility.approve'),respond(operations.listReceiptItemsForApproval));
router.post('/purchasing/receipt-items/:id/invoice-approval',authenticate,requireAssociationScope,
  requireRole('PURCHASING_OFFICER'),requirePermission('supplier_invoice_eligibility.approve'),respond(operations.approveReceipt));
router.post('/finance/supplier-payments/:id/publication',authenticate,requireAssociationScope,
  requireRole('FINANCE_OFFICER'),requirePermission('supplier_payments.manage'),respond(portal.publishPayment));
const financeOnly = [authenticate, requireAssociationScope, requireRole('FINANCE_OFFICER')];
const financeClarifications = [...financeOnly, requirePermission('supplier_invoices.verify')];
const financeCases = '/finance/supplier-invoices/:invoiceId/clarifications';
const supplierCases = '/supplier/invoices/:invoiceId/clarifications';
router.get(financeCases, ...financeClarifications, respond(clarification.listFinance));
router.post(financeCases, ...financeClarifications, respond(clarification.create));
router.post(financeCases + '/:clarificationId/send', ...financeClarifications, respond(clarification.send));
router.post(financeCases + '/:clarificationId/resolution', ...financeClarifications, respond(clarification.resolve));
router.post(financeCases + '/:clarificationId/overdue', ...financeClarifications, respond(clarification.processOverdue));
router.get(supplierCases, authenticateSupplier, respond(clarification.listSupplier));
router.post(supplierCases + '/:clarificationId/acknowledge', authenticateSupplier, respond(clarification.acknowledge));
router.post(supplierCases + '/:clarificationId/responses', authenticateSupplier, respond(clarification.respond));
router.post('/finance/supplier-invoices/:id/review', ...financeOnly, requirePermission('supplier_invoices.verify'), respond(finance.reviewInvoice));
router.post('/finance/supplier-payments', ...financeOnly, requirePermission('supplier_payments.manage'), respond(finance.recordPayment));
router.post('/finance/supplier-payments/:id/verify', ...financeOnly, requirePermission('supplier_payments.manage'), respond(finance.verifyPayment));
const download = association => (req,res,next) => proof.downloadProof(req,res,association).catch(next);
router.get('/supplier/deliveries/:id/proof', authenticateSupplier, respond(proof.proofMetadata));
router.get('/supplier/deliveries/:id/proof/download', authenticateSupplier, download(false));
const proofType = (req,res,next) => proof.mediaTypes.has(req.get('Content-Type'))
  ? next() : res.status(415).json({success:false,message:'Only PNG and JPEG delivery proof is supported.'});
router.post('/supplier/deliveries/:id/proof', authenticateSupplier, proofType,
  express.raw({ limit:proof.MAX_PROOF_BYTES, inflate:false, type:['image/png','image/jpeg'] }), respond(proof.uploadProof));
router.get('/purchasing/deliveries/:id/proof/download', authenticate, requireAssociationScope,
  requireRole('PURCHASING_OFFICER'), requirePermission('supplier_delivery_proof.read'), download(true));
module.exports = router;
