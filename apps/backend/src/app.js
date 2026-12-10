'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const organizationRoutes = require('./routes/organization.routes');
const purchasingRoutes = require('./routes/purchasing.routes');
const catalogueRoutes = require('./routes/catalogue.routes');
const rfqQuotationRoutes = require('./routes/rfqQuotation.routes');
const purchaseOrderRoutes = require('./routes/purchaseOrder.routes');
const notFoundMiddleware = require('./middlewares/notFound');
const errorMiddleware = require('./middlewares/errorHandler');

function parseTrustProxy(value) {
  if (value === undefined || value === null || value === false || value === 0) {
    return false;
  }
  const normalized = String(value).trim();
  const lower = normalized.toLowerCase();
  if (!normalized || lower === 'false' || lower === '0') {
    return false;
  }
  if (lower === 'true') return true;
  if (/^[1-9]\d{0,2}$/.test(normalized)) return Number(normalized);
  if (normalized.includes(',')) {
    return normalized.split(',').map(entry => entry.trim()).filter(Boolean);
  }
  return normalized;
}

const app = express();

app.configureTrustProxy = value => app.set('trust proxy', parseTrustProxy(value));
app.configureTrustProxy(process.env.TRUST_PROXY);

app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim())
    : process.env.NODE_ENV === 'production' ? false : ['http://localhost:5173', 'http://localhost:5174']
}));

const loginAttempts = new Map();
const loginWindowMs = 15 * 60 * 1000;
let loginWindowEnd = Date.now() + loginWindowMs;
app.use(['/api/v1/auth/login', '/api/v1/supplier/auth/login'], function limitLoginAttempts(req, res, next) {
  if (req.method !== 'POST') return next();
  const now = Date.now();
  if (now >= loginWindowEnd) {
    loginAttempts.clear();
    loginWindowEnd = now + loginWindowMs;
  }
  const attempts = loginAttempts.get(req.ip) || 0;
  if (attempts >= 20 || (!attempts && loginAttempts.size >= 10000)) {
    res.set('Retry-After', String(Math.ceil((loginWindowEnd - now) / 1000)));
    return res.status(429).json({ success: false, message: 'Too many login attempts. Try again later.' });
  }
  loginAttempts.set(req.ip, attempts + 1);
  return next();
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    if (req.body === undefined) req.body = {};
    else if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Request body must be an object.' });
    }
  }
  return next();
});

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to BuyLink API',
    version: '1.0.0',
    apiPrefix: '/api/v1'
  });
});

app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', require('./routes/productProposal.routes'));
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/admin', require('./routes/adminSupplier.routes'));
app.use('/api/v1/admin', require('./routes/adminGovernance.routes'));
app.use('/api/v1/organization', organizationRoutes);
app.use('/api/v1/purchasing', purchasingRoutes);
app.use('/api/v1', catalogueRoutes);
app.use('/api/v1', rfqQuotationRoutes);
app.use('/api/v1', require('./routes/deliveryReceipt.routes'));
app.use('/api/v1', require('./routes/financeRead.routes'));
app.use('/api/v1', purchaseOrderRoutes);
app.use('/api/v1', require('./routes/supplierPortal.routes'));
app.use('/api/v1', require('./routes/shopProfile.routes'));
app.use('/api/v1', require('./routes/shopPayment.routes'));
app.use('/api/v1', require('./routes/notifications.routes'));

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
