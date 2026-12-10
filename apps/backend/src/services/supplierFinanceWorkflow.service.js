'use strict';

const db = require('../../models');
const { sql } = require('./supplierOperations.service');
const { fail, recordId, money, format } = require('./financeValues');

const reasons = new Set(['INCORRECT_DETAILS', 'QUANTITY_MISMATCH', 'INVALID_REFERENCE', 'DOCUMENT_REQUIRED']);
const scope = ' JOIN purchase_orders po ON po.id=i.purchase_order_id AND po.supplier_organization_id=i.supplier_organization_id' +
  ' JOIN rfqs r ON r.id=po.rfq_id JOIN purchasing_cycles c ON c.id=r.purchasing_cycle_id JOIN areas a ON a.id=c.area_id';
const actor = req => ({ association: recordId(req.accessScope.associationId), actor: recordId(req.user.id) });
const write = (text, replacements, transaction) => db.sequelize.query(text, { replacements, transaction });
const audit = (action, type, id, fields, transaction) => db.AuditLogs.create({
  user_id: fields.actor, action, entity_type: type, entity_id: id
}, { transaction });
const status = (row, expected) => {
  if (!row || !expected.includes(row.invoice_status)) fail('Invoice is not eligible for this operation.', 409);
};

async function reviewInvoice(req) {
  const q = { ...actor(req), id: recordId(req.params.id) };
  const body = req.body || {};
  if (Object.keys(body).some(key => !['decision', 'reason_code'].includes(key)) ||
      !['VERIFY', 'REJECT'].includes(body.decision) ||
      (body.decision === 'REJECT' ? !reasons.has(body.reason_code) : Object.hasOwn(body, 'reason_code'))) {
    fail('Provide a valid Finance decision and, for rejection, an approved reason code.');
  }
  return db.sequelize.transaction(async transaction => {
    const [order] = await sql('SELECT po.id FROM supplier_invoices i' + scope +
      " WHERE i.id=:id AND a.association_id=:association AND po.status='ISSUED' FOR UPDATE", q, transaction);
    if (!order) fail('Invoice not found.', 404);
    const [invoice] = await sql('SELECT id,invoice_status,is_current,invoice_total FROM supplier_invoices WHERE id=:id FOR UPDATE', q, transaction);
    status(invoice, ['SUBMITTED']);
    if (Number(invoice.is_current) !== 1 || await hasPayment(q.id, transaction)) fail('Invoice is not eligible for review.', 409);
    // Whole-invoice legacy review must not bypass enrolled line-level holds.
    // Before the additive ledger migration there can be no enrolled invoices.
    const membership = await db.SupplierInvoiceLedgerVersions.findOne({
      where: { invoice_id: q.id }, transaction
    }).catch(error => {
      if ((error.original || error.parent || error).code === 'ER_NO_SUCH_TABLE') return null;
      throw error;
    });
    if (membership) fail('Enrolled invoice requires line-level Finance review.', 409);
    const verified = body.decision === 'VERIFY';
    Object.assign(q, { state: verified ? 'VERIFIED' : 'REJECTED', reason: body.reason_code ?? null, total: verified ? invoice.invoice_total : null });
    await write('UPDATE supplier_invoices SET invoice_status=:state,supplier_rejection_code=:reason,verified_total=:total,' +
      'verified_by=CASE WHEN :total IS NULL THEN NULL ELSE :actor END,verified_at=CASE WHEN :total IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END WHERE id=:id', q, transaction);
    await audit('SUPPLIER_INVOICE_' + q.state, 'supplier_invoice', q.id, q, transaction);
    return { id: q.id, invoice_status: q.state, supplier_rejection_code: q.reason };
  });
}

async function hasPayment(id, transaction) {
  const rows = await sql('SELECT id FROM supplier_payment_allocations WHERE supplier_invoice_id=:id LIMIT 1 FOR UPDATE', { id }, transaction);
  return rows.length > 0;
}

function parsePayment(body) {
  const { payment_number: number, payment_method: method, payment_amount: amount, payment_date: date,
    supplier_organization_id: org, allocations } = body || {};
  if (Object.keys(body || {}).some(key => !['payment_number','payment_method','payment_amount','payment_date','supplier_organization_id','allocations'].includes(key))) fail('Unexpected payment fields.');
  const testOnly = process.env.NODE_ENV === 'development' && method === 'TEST_ONLY' && typeof number === 'string' && number.startsWith('TEST-ONLY-');
  if (typeof number !== 'string' || !/^[A-Za-z0-9-]{1,60}$/.test(number) ||
      (!testOnly && (!['BANK_TRANSFER','CHEQUE','CASH'].includes(method) || number.startsWith('TEST-ONLY-'))) ||
      typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || !money(amount) ||
      !Array.isArray(allocations) || allocations.length < 1 || allocations.length > 50) fail('Invalid payment details.');
  const lines = allocations.map(line => ({ id: recordId(line.supplier_invoice_id), amount: money(line.allocated_amount) }));
  if (new Set(lines.map(x => x.id)).size !== lines.length || lines.some(x => x.amount === 0n) ||
      lines.reduce((total,x) => total + x.amount,0n) !== money(amount)) fail('Allocations must be unique and sum to the payment amount.');
  return { number, method, amount: format(money(amount),2), date, org: recordId(org), lines };
}

async function recordPayment(req) {
  const { lines, ...header } = parsePayment(req.body);
  const q = { ...header, ...actor(req), ids: lines.map(x => x.id) };
  try {
    return await db.sequelize.transaction(async transaction => {
      // Lock invoice headers in ID order before checking existing reservations.
      const invoices = await sql('SELECT i.id,i.invoice_status,i.is_current,i.verified_total,i.verified_at,i.verified_by FROM supplier_invoices i' + scope +
        " WHERE i.id IN (:ids) AND i.supplier_organization_id=:org AND a.association_id=:association AND po.status='ISSUED' ORDER BY i.id FOR UPDATE", q, transaction);
      if (invoices.length !== lines.length) fail('Invoice not found.',404);
      for (const row of invoices) {
        status(row, ['VERIFIED']);
        if (Number(row.is_current) !== 1 || !row.verified_at || !row.verified_by || row.verified_total == null) fail('Invoice verification is incomplete.',409);
        const existing = await sql('SELECT allocated_amount FROM supplier_payment_allocations WHERE supplier_invoice_id=:id FOR UPDATE', { id:row.id },transaction);
        const used = existing.reduce((total,x) => total + money(String(x.allocated_amount)),0n);
        if (used + lines.find(x => x.id === String(row.id)).amount > money(String(row.verified_total))) fail('Allocation exceeds outstanding invoice balance.',409);
      }
      const now = new Date();
      const payment = await db.SupplierPaymentTransactions.create({
        supplier_organization_id:q.org, payment_number:q.number, payment_amount:q.amount, payment_method:q.method,
        payment_date:new Date(q.date), payment_status:'PENDING', recorded_by:q.actor, created_at:now, updated_at:now
      },{transaction});
      const id = recordId(payment.id);
      await db.SupplierPaymentAllocations.bulkCreate(lines.map(x => ({
        supplier_payment_transaction_id:id, supplier_invoice_id:x.id, allocated_amount:format(x.amount,2),
        allocation_date:now, allocated_by:q.actor, created_at:now, updated_at:now
      })),{transaction});
      await audit('SUPPLIER_PAYMENT_RECORDED','supplier_payment',id,q,transaction);
      return { id, payment_status:'PENDING' };
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') fail('Payment reference already exists.',409);
    throw error;
  }
}

async function verifyPayment(req) {
  const q = { ...actor(req), id:recordId(req.params.id) };
  const b = req.body || {};
  if (Object.keys(b).sort().join(',') !== 'evidence_reviewed,payment_amount,payment_number' || b.evidence_reviewed !== true ||
      typeof b.payment_number !== 'string') fail('Confirm reviewed payment evidence, reference and amount.');
  const amount = money(b.payment_amount);
  return db.sequelize.transaction(async transaction => {
    const [row] = await sql('SELECT p.payment_status,p.payment_number,p.payment_amount,p.verified_by,p.verified_at FROM supplier_payment_transactions p' +
      ' JOIN users u ON u.id=p.recorded_by WHERE p.id=:id AND u.association_id=:association FOR UPDATE',q,transaction);
    if (!row) fail('Payment not found.',404);
    if (row.payment_number !== b.payment_number || money(String(row.payment_amount)) !== amount) fail('Evidence does not match recorded payment.',409);
    if (row.payment_status === 'VERIFIED') {
      if (!row.verified_by || !row.verified_at) fail('Payment verification evidence is incomplete.',409);
      return {id:q.id,payment_status:'VERIFIED'};
    }
    if (row.payment_status !== 'PENDING') fail('Payment is not pending verification.',409);
    const lines = await sql('SELECT x.allocated_amount FROM supplier_payment_allocations x JOIN supplier_invoices i ON i.id=x.supplier_invoice_id' + scope +
      ' JOIN supplier_payment_transactions p ON p.id=x.supplier_payment_transaction_id AND p.supplier_organization_id=i.supplier_organization_id' +
      " WHERE p.id=:id AND a.association_id=:association AND po.status='ISSUED' AND i.invoice_status='VERIFIED' AND i.is_current=1 FOR UPDATE",q,transaction);
    const [count] = await sql('SELECT COUNT(*) AS n FROM supplier_payment_allocations WHERE supplier_payment_transaction_id=:id',q,transaction);
    if (!lines.length || Number(count.n)!==lines.length || lines.reduce((s,x)=>s+money(String(x.allocated_amount)),0n)!==amount) fail('Payment allocations are inconsistent.',409);
    await write("UPDATE supplier_payment_transactions SET payment_status='VERIFIED',verified_at=CURRENT_TIMESTAMP,verified_by=:actor WHERE id=:id",q,transaction);
    await audit('SUPPLIER_PAYMENT_VERIFIED','supplier_payment',q.id,q,transaction);
    return {id:q.id,payment_status:'VERIFIED'};
  });
}

module.exports = { reviewInvoice, recordPayment, verifyPayment, hasPayment };
