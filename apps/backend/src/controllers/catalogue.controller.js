'use strict';

const service = require('../services/catalogue.service');

function handler(fn, statusCode = 200) {
  return async (req, res, next) => {
    try {
      const data = await fn(req);
      return res.status(statusCode).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  listCategories: handler(req => service.listCategories(req)),
  listBrands: handler(req => service.listBrands(req)),
  listUnits: handler(req => service.listUnits(req)),
  listProducts: handler(req => service.listProducts(req)),
  createCategory: handler(req => service.createCategory(req.body), 201),
  createBrand: handler(req => service.createBrand(req.body), 201),
  createUnit: handler(req => service.createUnit(req.body), 201),
  createProduct: handler(req => service.createProduct(req.body), 201),
  updateProduct: handler(req => service.updateProduct(req.params.productId, req.body)),
  supplierCategories: handler(() => service.listSupplierCategories()),
  supplierHistory: handler(req => service.listSupplierHistory(req.params.productId, req.query, req.supplierUser.supplier_organization_id)),
  supplierAvailability: handler(req => service.listSupplierAvailability(req.supplierUser.supplier_organization_id)),
  saveSupplierAvailability: handler(req => service.saveSupplierAvailability(req.params.productId, req.body, req.supplierUser), 201)
};