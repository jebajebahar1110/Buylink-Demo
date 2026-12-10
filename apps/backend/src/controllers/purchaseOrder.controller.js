'use strict';
const service = require('../services/purchaseOrder.service');
const wrap = (fn, status = 200) => async (req, res, next) => {
  try { return res.status(status).json({ success: true, data: await fn(req) }); } catch (error) { return next(error); }
};
module.exports = {
  list: wrap(req => service.listPurchaseOrders(req)),
  detail: wrap(req => service.getPurchaseOrderDetails(req, req.params.purchaseOrderId)),
  create: wrap(req => service.createPurchaseOrder(req), 201),
  allocations: wrap(req => service.addAllocations(req, req.params.purchaseOrderId)),
  issue: wrap(req => service.issuePurchaseOrder(req, req.params.purchaseOrderId)),
  shopDetail: wrap(req => service.getShopPurchaseOrder(req, req.params.purchaseOrderId)),
  shopList: wrap(req => service.listShopPurchaseOrders(req)),
  supplierDetail: wrap(req => service.getSupplierPurchaseOrder(req)),
  supplierAcknowledge: wrap(req => service.acknowledgeSupplierPurchaseOrder(req)),
  supplierList: wrap(req => service.listSupplierPurchaseOrders(req))
};