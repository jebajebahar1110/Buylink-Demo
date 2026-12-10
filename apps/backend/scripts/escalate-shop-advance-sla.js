#!/usr/bin/env node
'use strict';

/**
 * BuyLink - Shop Advance 24h SLA Escalation CLI
 *
 * Standalone one-shot sweep script intended to be invoked by an external OS
 * scheduler (e.g., Windows Task Scheduler / cron every 15 minutes).
 * Never registers or schedules itself.
 */

const db = require('../models');
const { escalateOverdueAdvanceVerifications } = require('../src/services/shopAdvance.service');

async function main() {
  try {
    const summary = await escalateOverdueAdvanceVerifications();
    console.log(JSON.stringify({ success: true, data: summary }));
  } finally {
    if (db.sequelize) {
      await db.sequelize.close();
    }
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(JSON.stringify({ success: false, message: error.message }));
    process.exitCode = 1;
  });
}

module.exports = { main };
