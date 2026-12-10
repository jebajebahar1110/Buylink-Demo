'use strict';

const service = require('../services/notifications.service');

function respond(operation) {
  return async (req, res, next) => {
    try {
      return res.status(200).json({ success: true, data: await operation(req) });
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  list: respond(service.listNotifications),
  markRead: respond(service.markNotificationRead)
};
