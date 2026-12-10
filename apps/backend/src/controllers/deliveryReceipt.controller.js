'use strict';

const service = require('../services/deliveryReceipt.service');

function respond(operation, status) {
  return async (req, res, next) => {
    try {
      return res.status(status).json({ success: true, data: await operation(req) });
    } catch (error) {
      return next(error);
    }
  };
}

const mobile = require('../services/mobileDelivery.service');

const exceptions = require('../services/deliveryException.service');

const corrections = require('../services/receiptCorrection.service');

module.exports = {
  requestCorrection: respond(corrections.requestCorrection, 201),
  correctionHistory: respond(corrections.history, 200),
  listDiscrepancies: respond(exceptions.list, 200),
  resolveDiscrepancy: respond(exceptions.resolve, 201),
  purchasingInbox: respond(exceptions.purchasingInbox, 200),
  financeInbox: respond(exceptions.financeInbox, 200),
  mobileList: respond(mobile.list, 200),
  mobileDetail: respond(mobile.detail, 200),
  mobileHistory: respond(mobile.history, 200),
  mobileSubmit: respond(mobile.submit, 201),
  recordDelivery: respond(service.recordDelivery, 201),
  submitReceipt: respond(service.submitReceipt, 201),
  listShopDeliveryItems: respond(service.listShopDeliveryItems, 200)
};
