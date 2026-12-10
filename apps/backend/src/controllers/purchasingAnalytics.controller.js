'use strict';

const service = require('../services/purchasingAnalytics.service');

function respond(fn) {
  return async (req, res, next) => {
    try {
      return res.status(200).json({ success: true, data: await fn(req) });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  getPurchasingAnalytics: respond(service.getPurchasingAnalytics),
  getDemandAnalysis: respond(service.getDemandAnalysis)
};
