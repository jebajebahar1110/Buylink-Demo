'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const unitTests = [
  'allocation-batch-migration', 'api-validation', 'auth-login-timestamps', 'authorization-and-scope',
  'catalogue', 'delivery-exception', 'delivery-receipt', 'finance-read',
  'finance-workflows', 'fin-01-allocation', 'fin-02-service-mocks', 'mobile-delivery', 'phase2-workflows', 'product-proposals', 'purchase-order',
  'purchase-request-cancellation', 'purchasing-receipt-items', 'receipt-correction',
  'rfq-stabilization', 'role-responsibility', 'security-correctness',
  'shop-advances-phase-a', 'shop-advances-phase-b', 'shop-owner-provisioning', 'supplier-financial-characterization', 'supplier-finance-ledger-commands', 'supplier-finance-ledger-read', 'supplier-invoice-clarification', 'supplier-payment-ledger', 'supplier-payment-ledger-migration', 'supplier-proof-integrity', 'offline-test-guard', 'batch1-remediation'
];

const httpTests = [
  'admin-governance', 'admin-suppliers', 'authenticated-http', 'downstream-http', 'jwt-revocation', 'phase1-onboarding', 'purchasing-analytics', 'release-hardening', 'shop-advances-phase-a-http', 'shop-advances-phase-b-http', 'shop-advances-read', 'shop-payment-workflow',
  'shop-profile', 'supplier-batch1', 'supplier-catalogue', 'supplier-completion',
  'supplier-portal', 'supplier-profile', 'supplier-session'
];

const args = process.argv.slice(2);
const withHttp = args.length === 1 && args[0] === '--http';
if (args.length && !withHttp) {
  console.error('Choose the default offline suite or the explicit offline HTTP suite.');
  process.exitCode = 1;
} else {
  const result = spawnSync(process.execPath, [
    '--require', './scripts/offline-test-guard.js', '--test',
    ...(withHttp ? httpTests : unitTests).map(name => `test/${name}.test.js`)
  ], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, BUYLINK_ALLOW_LIVE_DB_TEST: '', BUYLINK_OFFLINE_HTTP: withHttp ? '1' : '' },
    stdio: 'inherit'
  });
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}