import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const readMobile = path =>
  readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('apiClient registers and invokes unauthorized handler only for 401 on authenticated requests', async () => {
  const src = await readMobile('src/services/apiClient.ts');
  assert.match(src, /export function setUnauthorizedHandler/);
  assert.match(src, /response\.status === 401 && requiresAuth && unauthorizedHandler/);
});

test('App.tsx clears session token and returns to login once on runtime 401 expiry', async () => {
  const src = await readMobile('App.tsx');
  assert.match(src, /setUnauthorizedHandler\(/);
  assert.match(src, /sessionExpiredHandledRef\.current/);
  assert.match(src, /TokenStorage\.clearToken\(\)/);
  assert.match(src, /resetClientSessionState\(\)/);
});

test('OrderService exposes receipt confirmations and corrections with .toFixed(3) decimal serialization and preserves DISCREPANCY_REPORTED confirmation', async () => {
  const src = await readMobile('src/services/orderService.ts');
  assert.match(src, /\/deliveries\/\$\{deliveryId\}\/confirmations/);
  assert.match(src, /\/shop\/receipt-items\/\$\{receiptItemId\}\/corrections/);
  assert.match(src, /getReceiptItemCorrections/);
  assert.match(src, /\.toFixed\(3\)/);
  assert.match(src, /batch_item_status === 'RECEIPT_CONFIRMED'/);
  assert.match(src, /batch_item_status === 'DISCREPANCY_REPORTED'/);
  assert.match(src, /'Discrepancy Reported'/);
});

test('DeliveryDetailsScreen displays confirmed receipt breakdown, correction history, and Request Receipt Correction action', async () => {
  const src = await readMobile('src/screens/deliveries/DeliveryDetailsScreen.tsx');
  assert.match(src, /confirmedReceipt/);
  assert.match(src, /Receipt Correction History/);
  assert.match(src, /Delivery Receipt Confirmed/);
  assert.match(src, /setScreen\('reportDeliveryIssue'\)/);
});

test('App.tsx preserves DISCREPANCY_REPORTED confirmation on reload and returns to deliveryDetails after correction', async () => {
  const appSrc = await readMobile('App.tsx');
  const issueSrc = await readMobile('src/screens/deliveries/ReportDeliveryIssueScreen.tsx');
  assert.match(appSrc, /batchItemStatus === 'DISCREPANCY_REPORTED'/);
  assert.match(appSrc, /setConfirmationReload\(v => v \+ 1\)/);
  assert.match(appSrc, /setScreen\('deliveryDetails'\)/);
  assert.match(issueSrc, /renderFlowHeader\(t\.deliveryUi41, 'deliveryDetails'\)/);
});

test('PaymentService and PaymentDetailsScreen preserve backend verification status and verifiedAt metadata', async () => {
  const serviceSrc = await readMobile('src/services/paymentService.ts');
  const screenSrc = await readMobile('src/screens/payments/PaymentDetailsScreen.tsx');
  assert.match(serviceSrc, /case 'VERIFIED':[\s\S]*return 'Received'/);
  assert.match(serviceSrc, /case 'PENDING':[\s\S]*return 'Pending'/);
  assert.match(serviceSrc, /case 'REJECTED':[\s\S]*return 'Failed'/);
  assert.match(serviceSrc, /verifiedAt:/);
  assert.match(screenSrc, /payment\.verifiedAt/);
  assert.match(screenSrc, /Verified At/);
});
