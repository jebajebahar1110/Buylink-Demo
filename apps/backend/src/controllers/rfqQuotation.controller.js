'use strict';

const service = require('../services/rfqQuotation.service');
const supplierProfile = require('../services/supplierProfile.service');

function handler(fn) {
  return async (req, res, next) => {
    try {
      const data = await fn(req);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  };
}

async function create(req, res, next) {
  try {
    const data = await service.createRfq(req.body, req.user);
    return res.status(201).json({ success: true, message: 'RFQ draft created.', data });
  } catch (error) { return next(error); }
}

async function supplierLogin(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const authService = require('../services/supplierAuth.service');
    const data = await authService.login(email, password);
    if (!data) return res.status(401).json({ success: false, message: 'Invalid supplier email/password or supplier organization is not approved.' });
    return res.status(200).json({ success: true, message: 'Supplier login successful.', data });
  } catch (error) { return next(error); }
}

module.exports = {
  list: handler(req => service.listRfqs(req.accessScope.associationId)),
  create,
  detail: handler(req => service.getAssociationRfq(req.params.rfqId, req.accessScope.associationId)),
  issue: handler(req => service.issueRfq(req.params.rfqId, req.user)),
  quotations: handler(req => service.listRfqQuotations(req.params.rfqId, req.accessScope.associationId)),
  decide: handler(req => service.decideQuotation(req.params.rfqId, req.body, req.user)),
  supplierLogin,
  supplierLogout: async (req, res, next) => {
    try {
      const { revokeToken } = require('../services/tokenRevocation.service');
      await revokeToken({
        jti: req.supplierAuth?.jti,
        exp: req.supplierAuth?.exp,
        accountType: 'SUPPLIER',
        userId: req.supplierUser.id,
        reason: 'LOGOUT'
      });
      return res.status(200).json({ success: true, message: 'Supplier session revoked.' });
    } catch (error) {
      return next(error);
    }
  },
  supplierMe: handler(req => ({ user: {
    ...req.supplierUser,
    organization_name: req.supplierOrganization.organization_name,
    organization_status: req.supplierOrganization.status
  } })),
  supplierProfile: handler(req => supplierProfile.read(req.supplierUser)),
  updateSupplierProfile: handler(req => supplierProfile.update(req.supplierUser, req.body)),
  supplierRfqs: handler(req => service.supplierRfqList(req.supplierUser.supplier_organization_id)),
  supplierRfqDetail: handler(req => service.supplierRfqDetail(req.params.rfqId, req.supplierUser.supplier_organization_id)),
  createQuotation: async (req, res, next) => {
    try {
      const data = await service.createOrUpdateDraft(req.body, req.supplierUser);
      return res.status(201).json({ success: true, message: 'Quotation draft saved.', data });
    } catch (error) { return next(error); }
  },
  submitQuotation: handler(req => service.submitQuotation(req.params.quotationId, req.supplierUser, req.body)),
  reviseQuotation: async (req, res, next) => {
    try {
      const data = await service.reviseQuotation(req.params.quotationId, req.body, req.supplierUser);
      return res.status(201).json({ success: true, message: 'Quotation revision draft created.', data });
    } catch (error) { return next(error); }
  },
  supplierQuotations: handler(req => service.listSupplierQuotations(req.supplierUser.supplier_organization_id)),
  quotationVersions: handler(req => service.quotationVersions(req.params.quotationId, req.supplierUser.supplier_organization_id)),
  supplierOffers: handler(req => service.listAssociationSupplierOffers(req.accessScope.associationId, req.query))
};
