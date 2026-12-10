'use strict';

const service = require('../services/financeRead.service');

const { submitInvoice } = require('../services/supplierInvoice.service');

const { compareInvoice } = require('../services/financeComparison.service');

const shopFinance = require('../services/shopFinanceRead.service');
const shopSummary = require('../services/shopFinancialSummary.service');
const { listExcessShopAdvances } = require('../services/shopAdvanceExcess.service');

function respond(operation, status = 200) {
  return async (req, res, next) => {
    try {
      return res.status(status).json({ success: true, data: await operation(req) });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  submitInvoice: respond(submitInvoice, 201),
  listObligations: respond(shopFinance.listObligations),
  shopFinancialSummary: respond(shopSummary.getShopFinancialSummary),
  listMyShopAdvances: respond(shopFinance.listAdvances),
  listShopPayments: respond(shopFinance.listPayments),
  shopPaymentDetail: respond(shopFinance.paymentDetail),
  compareInvoice: respond(compareInvoice),
  listInvoices: respond(service.listInvoices),
  listReconciliations: respond(service.listReconciliations),
  listShopAdvances: respond(service.listShopAdvances),
  listExcessShopAdvances: respond(listExcessShopAdvances),
  listSupplierPayments: respond(service.listSupplierPayments),
  listAdminShopPayments: respond(service.listShopPayments)
};
