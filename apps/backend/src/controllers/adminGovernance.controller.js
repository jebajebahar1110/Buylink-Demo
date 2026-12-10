'use strict';

const service = require('../services/adminGovernance.service');

function handler(action) {
  return async (req, res, next) => {
    try {
      const data = await action(req);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  getSettings: handler(req => service.getAssociationSettings(req.accessScope.associationId)),
  updateSetting: handler(req =>
    service.updateAssociationSetting(req.accessScope.associationId, req.user.id, req.body)
  ),
  listAuditLogs: handler(req => service.listAuditLogs(req.accessScope.associationId, req.query))
};
