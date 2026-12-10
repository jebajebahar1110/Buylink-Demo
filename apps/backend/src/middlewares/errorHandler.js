'use strict';

module.exports = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const candidate = err.statusCode ?? err.status;
  const statusCode = Number.isInteger(candidate) && candidate >= 400 && candidate <= 599 ? candidate : 500;

  if (statusCode >= 500) {
    console.error('BuyLink request failed', { statusCode, method: req.method });
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500
      ? 'Internal server error'
      : err.type === 'entity.parse.failed' ? 'Malformed request body.' : err.message
  });
};
