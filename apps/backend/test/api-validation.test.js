'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const admin = require('../src/controllers/admin.controller');
const adminService = require('../src/services/admin.service');
const errorHandler = require('../src/middlewares/errorHandler');

test('admin path IDs cannot round into another resource or use nondecimal syntax', async t => {
  const call = t.mock.method(adminService, 'updateArea', async () => assert.fail('Unexpected lookup'));
  for (const areaId of ['9007199254740993', '0', '1e1', 'x']) {
    await admin.updateArea({ params: { areaId }, accessScope: { associationId: 1 }, body: {} }, {},
      error => assert.equal(error.statusCode, 400));
  }
  assert.equal(call.mock.callCount(), 0);
});

test('invalid error status becomes a sanitized 500', t => {
  t.mock.method(console, 'error', () => {});
  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  errorHandler({ statusCode: 999, message: 'internal fixture' }, {}, res, () => {});
  assert.equal(res.code, 500);
  assert.deepEqual(res.payload, { success: false, message: 'Internal server error' });
});
