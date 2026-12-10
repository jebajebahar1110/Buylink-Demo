'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const db = require('../models');
const { createHash } = require('node:crypto');
const version = createHash('sha256').update(JSON.stringify(['3', ['4']])).digest('hex');
const service = require('../src/services/rfqQuotation.service');

test('RFQ and quotation mutations reject a missing body as bad input', async () => {
  const who = { id: 1 };
  await assert.rejects(service.createRfq(undefined, who), { statusCode: 400 });
  await assert.rejects(service.decideQuotation(1, undefined, who), { statusCode: 400 });
  await assert.rejects(service.createOrUpdateDraft(undefined, who), { statusCode: 400 });
  await assert.rejects(service.reviseQuotation(1, undefined, who), { statusCode: 400 });
});

function fixture(t, failure) {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(db.sequelize, 'transaction', callback => callback(transaction));
  t.mock.method(db.RFQs, 'findOne', async options => { assert.equal(options.lock, 'UPDATE'); return { id: 1, status: 'OPEN' }; });
  t.mock.method(db.SupplierQuotations, 'findOne', async options => {
    if (!options.transaction) return { invitation: { rfq_id: 1 } };
    assert.equal(options.transaction, transaction);
    assert.equal(options.lock, 'UPDATE');
    assert.equal(options.include[0].where.supplier_organization_id, 2);
    return {
      id: 3, status: 'DRAFT', items: [{ id: 4 }],
      update: async (values, options) => {
        assert.equal(values.status, 'SUBMITTED');
        assert.equal(options.transaction, transaction);
      },
      invitation: {
        rfq: { status: 'OPEN' }, response_deadline: new Date(Date.now() + 60000),
        update: async (values, options) => {
          assert.equal(values.status, 'SUBMITTED');
          assert.equal(options.transaction, transaction);
          if (failure) throw failure;
        }
      }
    };
  });
  return t.mock.method(db.SupplierQuotations, 'findByPk', async (id, options) => {
    assert.equal(options.transaction, transaction);
    return { id };
  });
}

test('quotation and invitation submission share a locked transaction', async t => {
  fixture(t);
  assert.deepEqual(await service.submitQuotation(3, { id: 1, supplier_organization_id: 2 }, { draft_version: version }), { id: 3 });
});

test('invitation write failure rejects the submission transaction', async t => {
  const failure = new Error('invitation update failed');
  const reload = fixture(t, failure);
  await assert.rejects(service.submitQuotation(3, { id: 1, supplier_organization_id: 2 }, { draft_version: version }), error => error === failure);
  assert.equal(reload.mock.callCount(), 0);
});
