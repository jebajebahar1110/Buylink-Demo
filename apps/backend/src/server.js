'use strict';

const path = require('node:path');
require('dotenv').config();

const app = require('./app');
const db = require('../models');

const PORT = Number(process.env.PORT) || 5000;

function resolveBindHost(env = process.env) {
  if (env.HOST && String(env.HOST).trim()) return String(env.HOST).trim();
  return env.NODE_ENV === 'production' ? '127.0.0.1' : undefined;
}

function validateProductionEnvironment(env = process.env) {
  if (env.NODE_ENV !== 'production') return;
  if (typeof env.JWT_SECRET !== 'string' || env.JWT_SECRET.trim().length < 32) {
    throw new Error('Production backend requires a strong JWT_SECRET of at least 32 characters.');
  }
  if (typeof env.CORS_ORIGIN !== 'string' || !env.CORS_ORIGIN.trim()) {
    throw new Error('Production backend requires an explicit CORS_ORIGIN allowlist.');
  }
  if (typeof env.SUPPLIER_PROOF_DIRECTORY !== 'string' || !path.isAbsolute(env.SUPPLIER_PROOF_DIRECTORY)) {
    throw new Error('Production backend requires an absolute SUPPLIER_PROOF_DIRECTORY path.');
  }
}

let server;

async function startServer() {
  try {
    validateProductionEnvironment(process.env);
    await db.sequelize.authenticate();

    console.log('BuyLink database connected successfully.');

    const host = resolveBindHost(process.env);
    const onListen = () => {
      console.log(`
========================================
          BuyLink Backend API
========================================
Environment : ${process.env.NODE_ENV || 'development'}
Host        : ${host || '0.0.0.0 (dev default)'}
Port        : ${PORT}
API URL     : http://localhost:${PORT}/api/v1
Health      : http://localhost:${PORT}/api/v1/health
Database    : Connected
========================================
      `);
    };

    server = host ? app.listen(PORT, host, onListen) : app.listen(PORT, onListen);
  } catch (error) {
    console.error('Failed to start BuyLink API:', error.message || error);
    process.exitCode = 1;
    await db.sequelize.close();
  }
}

async function shutdown(signal) {
  console.log(`\n${signal} received. Shutting down...`);

  if (server) {
    server.close(async () => {
      await db.sequelize.close();
      console.log('BuyLink server and database connections closed.');
      process.exit(0);
    });
  } else {
    await db.sequelize.close();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startServer();
}

module.exports = {
  resolveBindHost,
  validateProductionEnvironment,
  startServer,
  shutdown
};
