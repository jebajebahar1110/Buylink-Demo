'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const service = require('../src/services/supplierOperations.service');
const routes = require('../src/routes/supplierPortal.routes');

function mockSql(handler) {
  const original = db.sequelize.query;
  db.sequelize.query = handler;
  return () => {
    db.sequelize.query = original;
  };
}

test('GET /purchasing/receipt-items route enforces PURCHASING_OFFICER and supplier_invoice_eligibility.approve', () => {
  const layer = routes.stack.find(
    entry => entry.route && entry.route.path === '/purchasing/receipt-items' && entry.route.methods.get
  );
  assert.ok(layer);

  const runGuards = (roles, permissions) => {
    const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
    const req = {
      user: { id: 1, association_id: 3, roles: roles.map(code => ({ code })), permissions: permissions.map(code => ({ code })) },
      accessScope: { associationId: 3 },
    };
    let passed = false;
    const middlewares = layer.route.stack.slice(1, -1); // skip authenticate (requires JWT), test scope + role + perm
    let idx = 0;
    const next = () => {
      const fn = middlewares[idx++];
      if (!fn) { passed = true; return; }
      fn.handle(req, res, next);
    };
    next();
    return { passed, res };
  };

  assert.equal(runGuards(['PURCHASING_OFFICER'], ['supplier_invoice_eligibility.approve']).passed, true);
  assert.equal(runGuards(['ASSOCIATION_ADMIN'], ['supplier_invoice_eligibility.approve']).res.statusCode, 403);
  assert.equal(runGuards(['FINANCE_OFFICER'], ['supplier_invoice_eligibility.approve']).res.statusCode, 403);
  assert.equal(runGuards(['PURCHASING_OFFICER'], ['discrepancies.view']).res.statusCode, 403);
});

test('listReceiptItemsForApproval enforces trusted association scope, confirmed > 0 receipts, and open-discrepancy exclusion', async () => {
  const queries = [];
  const restore = mockSql(async (text, options) => {
    queries.push({ text, replacements: options.replacements });
    if (text.includes('SELECT COUNT(*) AS total')) {
      return [{ total: 2 }];
    }
    return [
      {
        receipt_item_id: 101,
        shop_receipt_id: 50,
        receipt_number: 'REC-50',
        received_at: '2026-12-01T10:00:00.000Z',
        purchase_order_id: 71,
        po_number: 'PO-71',
        delivery_batch_id: 12,
        shop_id: 7,
        shop_code: 'SH-07',
        shop_name: 'Central Shop',
        product_id: 10,
        product_code: 'PRD-10',
        product_name: 'Whole Rice',
        quantity_expected: '5.000',
        quantity_delivered: '5.000',
        quantity_accepted: '5.000',
        quantity_damaged: '0.000',
        quantity_missing: '0.000',
        approval_status: 'PENDING_APPROVAL',
        approved_quantity: null,
        approved_at: null,
        approved_by: null,
      },
      {
        receipt_item_id: 100,
        shop_receipt_id: 49,
        receipt_number: 'REC-49',
        received_at: '2026-12-01T09:00:00.000Z',
        purchase_order_id: 70,
        po_number: 'PO-70',
        delivery_batch_id: 11,
        shop_id: 8,
        shop_code: 'SH-08',
        shop_name: 'North Shop',
        product_id: 11,
        product_code: 'PRD-11',
        product_name: 'Sugar',
        quantity_expected: '3.000',
        quantity_delivered: '3.000',
        quantity_accepted: '3.000',
        quantity_damaged: '0.000',
        quantity_missing: '0.000',
        approval_status: 'APPROVED',
        approved_quantity: '3.000',
        approved_at: '2026-12-01T09:30:00.000Z',
        approved_by: 9,
      },
    ];
  });

  try {
    const result = await service.listReceiptItemsForApproval({
      accessScope: { associationId: 3 },
      query: { association_id: 999, page: '1', limit: '20' },
    });

    assert.equal(queries.length, 2);
    assert.equal(queries[0].replacements.association, '3');
    assert.match(queries[0].text, /ar\.association_id=:association/);
    assert.match(queries[0].text, /po\.status='ISSUED'/);
    assert.match(queries[0].text, /ri\.quantity_accepted > 0/);
    assert.match(queries[0].text, /r\.receipt_status IN \('CONFIRMED','DISCREPANCY_REPORTED'\)/);
    assert.match(queries[0].text, /NOT EXISTS \(SELECT 1 FROM delivery_discrepancies dd WHERE dd\.shop_receipt_item_id=ri\.id AND dd\.status='OPEN'\)/);
    assert.match(queries[1].text, /ORDER BY ri\.id DESC LIMIT :limit OFFSET :offset/);

    assert.equal(result.items.length, 2);
    assert.equal(result.items[0].approval_status, 'PENDING_APPROVAL');
    assert.equal(result.items[1].approval_status, 'APPROVED');
    assert.equal(result.items[1].approved_by, '9');
    assert.deepEqual(result.pagination, { page: 1, limit: 20, total: 2, totalPages: 1 });
  } finally {
    restore();
  }
});

test('listReceiptItemsForApproval handles empty results and valid filters', async () => {
  const captured = [];
  const restore = mockSql(async (text, options) => {
    captured.push({ text, replacements: options.replacements });
    if (text.includes('SELECT COUNT(*)')) return [{ total: 0 }];
    return [];
  });

  try {
    const result = await service.listReceiptItemsForApproval({
      accessScope: { associationId: 3 },
      query: {
        purchase_order_id: '71',
        shop_id: '7',
        approval_status: 'PENDING_APPROVAL',
        search: 'Rice_100%',
        page: '2',
        limit: '10',
      },
    });

    assert.equal(captured[0].replacements.purchase_order_id, '71');
    assert.equal(captured[0].replacements.shop_id, '7');
    assert.equal(captured[0].replacements.search, '%Rice\\_100\\%%');
    assert.equal(captured[1].replacements.limit, 10);
    assert.equal(captured[1].replacements.offset, 10);
    assert.match(captured[0].text, /ap\.receipt_item_id IS NULL OR ap\.approved_quantity<>ri\.quantity_accepted/);
    assert.deepEqual(result, {
      items: [],
      pagination: { page: 2, limit: 10, total: 0, totalPages: 1 },
    });
  } finally {
    restore();
  }
});

test('listReceiptItemsForApproval rejects invalid pagination and filter values', async () => {
  for (const badQuery of [
    { page: '0' },
    { page: '-1' },
    { limit: '0' },
    { limit: '101' },
    { limit: 'abc' },
    { purchase_order_id: '0' },
    { shop_id: 'bad' },
    { approval_status: 'INVALID' },
    { search: 'x'.repeat(101) },
  ]) {
    await assert.rejects(
      () => service.listReceiptItemsForApproval({ accessScope: { associationId: 3 }, query: badQuery }),
      err => err.statusCode === 400
    );
  }
});

test('approveReceipt rejects with 409 when an OPEN delivery discrepancy exists for the receipt item', async t => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const queries = [];
  t.mock.method(db.sequelize, 'transaction', async cb => cb(tx));
  t.mock.method(db.sequelize, 'query', async (text, options) => {
    queries.push({ text, replacements: options.replacements, transaction: options.transaction });
    if (text.includes('SELECT po.id')) return [{ id: 71 }];
    if (text.includes('SELECT id FROM purchase_orders')) return [{ id: 71 }];
    if (text.includes('SELECT ri.id,ri.quantity_accepted')) return [{ id: 101, quantity_accepted: '5.000' }];
    if (text.includes('FROM delivery_discrepancies')) return [{ id: 501 }];
    assert.fail('Unexpected query: ' + text);
  });
  const auditCreate = t.mock.method(db.AuditLogs, 'create', async () => {});

  await assert.rejects(
    () => service.approveReceipt({
      params: { id: '101' },
      user: { id: '6' },
      accessScope: { associationId: '3' },
      body: {}
    }),
    err => err.statusCode === 409 && err.message === 'Open delivery discrepancy must be resolved before approving receipt item for invoice.'
  );

  assert.equal(queries.length, 4);
  assert.match(queries[3].text, /SELECT id FROM delivery_discrepancies WHERE shop_receipt_item_id=:id AND status='OPEN' LIMIT 1 FOR UPDATE/);
  assert.equal(queries[3].transaction, tx);
  assert.equal(auditCreate.mock.callCount(), 0);
});

test('approveReceipt approves receipt item and creates AuditLogs record inside the transaction', async t => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const queries = [];
  const audits = [];
  t.mock.method(db.sequelize, 'transaction', async cb => cb(tx));
  t.mock.method(db.sequelize, 'query', async (text, options) => {
    queries.push({ text, replacements: options.replacements, transaction: options.transaction });
    if (text.includes('SELECT po.id')) return [{ id: 71 }];
    if (text.includes('SELECT id FROM purchase_orders')) return [{ id: 71 }];
    if (text.includes('SELECT ri.id,ri.quantity_accepted')) return [{ id: 101, quantity_accepted: '5.000' }];
    if (text.includes('FROM delivery_discrepancies')) return [];
    if (text.startsWith('INSERT INTO supplier_receipt_approvals')) return [];
    assert.fail('Unexpected query: ' + text);
  });
  t.mock.method(db.AuditLogs, 'create', async (row, options) => {
    audits.push({ row, options });
    return row;
  });

  const result = await service.approveReceipt({
    params: { id: '101' },
    user: { id: '6' },
    accessScope: { associationId: '3' },
    body: {}
  });

  assert.deepEqual(result, { receipt_item_id: '101', approved_quantity: '5.000' });
  assert.equal(queries.length, 5);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].options.transaction, tx);
  assert.deepEqual(audits[0].row, {
    user_id: '6',
    action: 'SUPPLIER_RECEIPT_INVOICE_APPROVED',
    entity_type: 'shop_receipt_item',
    entity_id: '101',
    new_values: JSON.stringify({
      purchase_order_id: '71',
      receipt_item_id: '101',
      approved_quantity: '5.000'
    })
  });
});
