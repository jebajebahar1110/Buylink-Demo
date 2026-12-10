'use strict';
const service = require('../services/purchasing.service');
const demand = require('../services/nextCycleDemand.service');

const wrap = fn => async (req, res, next) => {
  try {
    const data = await fn(req);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};
const created = fn => async (req, res, next) => {
  try {
    const data = await fn(req);
    res.status(201).json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = {
  listNextCycleDemand: wrap(req => demand.list(req, false)),
  listMyNextCycleDemand: wrap(req => demand.list(req, true)),
  submitNextCycleDemand: created(demand.submit),
  listCycles: wrap(req => service.listCycles(req)),
  createCycle: created(req => service.createCycle(req)),
  getCycle: wrap(req => service.getCycleDetails(req, req.params.cycleId)),
  updateCycleStatus: wrap(req => service.updateCycleStatus(req, req.params.cycleId)),
  listRequests: wrap(req => service.listCycleRequests(req, req.params.cycleId)),
  getRequest: wrap(req => service.getRequestDetails(req, req.params.requestId)),
  createRequest: created(req => service.createRequest(req, req.params.cycleId)),
  replaceRequestItems: wrap(req => service.replaceRequestItems(req, req.params.requestId)),
  submitRequest: wrap(req => service.submitRequest(req, req.params.requestId)),
  cancelRequest: wrap(req => service.cancelRequest(req, req.params.requestId)),
  reviewRequest: wrap(req => service.reviewRequest(req, req.params.requestId)),
  listChangeRequests: wrap(req => service.listRequestChangeRequests(req, req.params.requestId)),
  submitChangeRequest: created(req => service.submitChangeRequest(req, req.params.requestId)),
  decideChangeRequest: wrap(req => service.decideChangeRequest(req, req.params.changeRequestId)),
  runConsolidation: created(req => service.runConsolidation(req, req.params.cycleId)),
  getConsolidation: wrap(req => service.getConsolidation(req, req.params.cycleId)),
  requestHistory: wrap(req => service.listRequestHistory(req, req.params.requestId))
};
