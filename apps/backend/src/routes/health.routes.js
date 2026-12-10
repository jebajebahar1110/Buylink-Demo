'use strict';

const express = require('express');
const router = express.Router();

const db = require('../../models');
const { authenticate, requireAssociationScope, requireRole } = require('../middlewares/auth');

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'BuyLink API is running',
    timestamp: new Date().toISOString()
  });
});

router.get('/db', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
}, authenticate, requireAssociationScope, requireRole('ASSOCIATION_ADMIN'), async (req, res) => {
  try {
    await db.sequelize.authenticate();

    res.status(200).json({
      success: true,
      message: 'Database connection successful',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch {
    res.status(503).json({ success: false, message: 'Service unavailable.' });
  }
});

module.exports = router;
