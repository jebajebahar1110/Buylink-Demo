'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const finance = require('../src/routes/financeRead.routes');
const purchasing = require('../src/routes/purchaseOrder.routes');

function checkGuards(router, path, method, role, permissions) {
  const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods[method]).route;
  const req = { user: { roles: [{ code: role }], permissions: permissions.map(code => ({ code })) } };
  const res = { status(code) { this.code = code; return this; }, json() {} };
  // Authentication and association scope precede the role and action guards.
  const guards = route.stack.slice(2, -1);
  let passed = 0;
  for (const { handle } of guards) {
    handle(req, res, () => { passed++; });
    if (res.code) return res.code;
  }
  assert.equal(passed, 2);
  return 200;
}

for (const [name, router, path, method, owner, other, permission] of [
  ['PO issuance', purchasing, '/purchase-orders/:purchaseOrderId/issue', 'post', 'PURCHASING_OFFICER', 'FINANCE_OFFICER', 'purchase_orders.issue'],
  ['invoice history', finance, '/finance/purchase-orders/:purchaseOrderId/invoices', 'get', 'FINANCE_OFFICER', 'PURCHASING_OFFICER', 'supplier_invoices.view'],
  ['reconciliation comparison', finance, '/finance/purchase-orders/:purchaseOrderId/invoices/:invoiceId/comparison', 'get', 'FINANCE_OFFICER', 'PURCHASING_OFFICER', 'reconciliation.view']
]) {
  test(name + ' requires the responsible officer and action permission', () => {
    assert.equal(checkGuards(router, path, method, owner, [permission]), 200);
    assert.equal(checkGuards(router, path, method, owner, []), 403);
    assert.equal(checkGuards(router, path, method, other, [permission]), 403);
    assert.equal(checkGuards(router, path, method, 'ASSOCIATION_ADMIN', [permission]), 403);
  });
}
