'use strict';

const db = require('../../models');
const operations = require('./supplierOperations.service');
const { fail, recordId, format, money, quantity } = require('./financeValues');

function parseInvoice(body) {
  const number = typeof body?.invoice_number === 'string' && body.invoice_number.trim();
  if (!number || number.length > 100) fail('Invoice number is required and cannot exceed 100 characters.');
  const date = body.invoice_date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number(date.slice(0, 4)) < 1000) {
    fail('Invoice date must be YYYY-MM-DD.');
  }
  const invoiceDate = new Date(date);
  if (!Number.isFinite(invoiceDate.getTime()) || invoiceDate.toISOString().slice(0, 10) !== date) {
    fail('Invalid invoice date.');
  }
  if (!Array.isArray(body.items) || body.items.length === 0) fail('Invoice items are required.');
  const ids = new Set();
  let sum = 0n;
  const lines = body.items.map(input => {
    const id = recordId(input?.purchase_order_item_id);
    if (ids.has(id)) fail('Duplicate purchase order item on invoice.');
    ids.add(id);
    const qty = quantity(input.invoiced_quantity);
    if (!qty) fail('Invoice quantity must be positive.');
    const price = money(input.unit_price);
    const total = money(input.line_total);
    sum += total;
    return { purchase_order_item_id: id, invoiced_quantity: format(qty, 3),
      unit_price: format(price, 2), line_total: format(total, 2) };
  });
  const subtotal = money(body.invoice_subtotal);
  const charges = money(body.additional_charges ?? '0');
  const total = money(body.invoice_total);
  if (charges !== 0n) fail('Additional charges are not supported by the issued purchase order.');
  // Capture declared values without applying a tax or rounding convention.
  if (subtotal !== sum || subtotal + charges !== total) fail('Invoice header totals do not match declared line amounts and charges.');
  return {
    header: { invoice_number: number, invoice_date: invoiceDate, invoice_subtotal: format(subtotal, 2),
      additional_charges: format(charges, 2), invoice_total: format(total, 2) },
    lines
  };
}

async function saveInvoice(req, predecessorId) {
  let purchaseOrderId;
  const supplierId = recordId(req.supplierUser?.supplier_organization_id);
  const supplierUserId = recordId(req.supplierUser?.id);
  const { header, lines } = parseInvoice(req.body);
  try {
    if (predecessorId) {
      const predecessor = await db.SupplierInvoices.findOne({ where: { id: predecessorId, supplier_organization_id: supplierId }, attributes: ['purchase_order_id'] });
      if (!predecessor) fail('Invoice not found.', 404);
      purchaseOrderId = recordId(predecessor.purchase_order_id);
    } else purchaseOrderId = recordId(req.params.purchaseOrderId);
    return await db.sequelize.transaction(async transaction => {
      const order = await db.PurchaseOrders.findOne({
        where: { id: purchaseOrderId, supplier_organization_id: supplierId },
        transaction, lock: transaction.LOCK.UPDATE
      });
      if (!order) fail('Purchase order not found.', 404);
      if (order.status !== 'ISSUED') fail('An issued purchase order is required.', 409);
      let prior;
      if (predecessorId) {
        prior = await db.SupplierInvoices.findOne({ where: { id: predecessorId, supplier_organization_id: supplierId, purchase_order_id: purchaseOrderId }, transaction, lock: transaction.LOCK.UPDATE });
        if (!prior) fail('Invoice not found.', 404);
        if (prior.invoice_status !== 'REJECTED' || Number(prior.is_current) !== 1) fail('Only the current rejected invoice may be replaced.', 409);
        const child = await db.SupplierInvoices.findOne({ where: { supersedes_invoice_id: predecessorId }, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE });
        const allocation = await db.SupplierPaymentAllocations.findOne({ where: { supplier_invoice_id: predecessorId }, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE });
        if (child || allocation || prior.verified_at || prior.verified_by || prior.verified_total != null) fail('Invoice already replaced or has Finance activity.', 409);
      }
      operations.checkInvoiceCapacity(lines, await operations.invoiceCapacity(order.id, supplierId, transaction));
      const duplicate = await db.SupplierInvoices.findOne({
        where: { supplier_organization_id: supplierId, invoice_number: header.invoice_number },
        attributes: ['id'], transaction
      });
      if (duplicate) fail('Invoice number already exists for this supplier.', 409);
      if (prior) await prior.update({ is_current: false }, { transaction });
      const now = new Date();
      const invoice = await db.SupplierInvoices.create({
        ...header, purchase_order_id: order.id, supplier_organization_id: supplierId,
        ...(predecessorId ? { supersedes_invoice_id: predecessorId } : {}),
        submitted_by_supplier_user_id: supplierUserId, invoice_status: 'SUBMITTED',
        submitted_at: now, created_at: now, updated_at: now
      }, { transaction });
      const items = await db.SupplierInvoiceItems.bulkCreate(lines.map(line => ({
        ...line, supplier_invoice_id: invoice.id, created_at: now, updated_at: now
      })), { transaction });
      await db.AuditLogs.create({
        action: predecessorId ? 'SUPPLIER_INVOICE_REPLACED' : 'SUPPLIER_INVOICE_SUBMITTED', entity_type: 'supplier_invoice', entity_id: invoice.id,
        new_values: JSON.stringify({ supplierUserId, supplierId, purchaseOrderId, predecessorId, header, lines })
      }, { transaction });
      return { invoice, items };
    });
  } catch (error) {
    if ((error.original || error.parent || error).code === 'ER_NO_SUCH_TABLE') fail('Invoice eligibility is unavailable in this environment.', 503);
    if (error.name === 'SequelizeUniqueConstraintError') fail('Invoice number already exists for this supplier.', 409);
    throw error;
  }
}

const submitInvoice = req => saveInvoice(req);
const replaceInvoice = req => saveInvoice(req, recordId(req.params.id));
module.exports = { submitInvoice, replaceInvoice };
