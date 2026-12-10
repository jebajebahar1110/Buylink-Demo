'use strict';

const service = require('../services/adminSupplier.service');

function handler(action, statusCode = 200) {
  return async (req, res, next) => {
    try {
      const data = await action(req);
      return res.status(statusCode).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  listSuppliers: handler(req => service.listSuppliers(req.query)),
  getSupplierDetail: handler(req => service.getSupplierDetail(req.params.supplierId)),
  createSupplier: handler(req => service.createSupplier(req.body, req.user), 201),
  listSupplierApplications: handler(req => service.listSupplierApplications(req.query)),
  getSupplierApplicationDetail: handler(req => service.getSupplierApplicationDetail(req.params.supplierId)),
  reviewSupplierApplication: handler(req =>
    service.reviewSupplierApplication(req.params.supplierId, req.body, req.user)
  )
};
