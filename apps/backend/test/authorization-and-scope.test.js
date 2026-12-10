'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../models');
const purchasingService = require('../src/services/purchasing.service');
const { requirePermission } = require('../src/middlewares/auth');

function responseCapture() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test('purchasing cycle listing constrains included areas to the authenticated association', async () => {
  const originalFindAll = db.PurchasingCycles.findAll;
  let receivedQuery;

  db.PurchasingCycles.findAll = async query => {
    receivedQuery = query;
    return [];
  };

  try {
    await purchasingService.listCycles({
      accessScope: {
        associationId: 42,
        isAssociationWide: true,
        representativeAreaIds: [],
        shopIds: []
      },
      query: {}
    });
  } finally {
    db.PurchasingCycles.findAll = originalFindAll;
  }

  assert.equal(receivedQuery.include[0].required, true);
  assert.deepEqual(receivedQuery.include[0].where, { association_id: 42 });
});

test('permission middleware rejects requests without the required permission', () => {
  const middleware = requirePermission('rfq.manage');
  const res = responseCapture();
  let nextCalled = false;

  middleware({ user: { permissions: [{ code: 'rfq.view' }] } }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.body.requiredPermissions, ['rfq.manage']);
});

test('permission middleware accepts a request with the required permission', () => {
  const middleware = requirePermission('quotations.select_supplier');
  const res = responseCapture();
  let nextCalled = false;

  middleware({ user: { permissions: [{ code: 'quotations.select_supplier' }] } }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null);
});