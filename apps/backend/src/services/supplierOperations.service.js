'use strict';

const { QueryTypes, Transaction } = require('sequelize');
const db = require('../../models');
const { fail, recordId, quantity, format, money } = require('./financeValues');

const visibility = "po.supplier_organization_id=:org AND po.status='ISSUED'";
const batchJoin = ' FROM delivery_batches b JOIN delivery_schedules s ON s.id=b.delivery_schedule_id JOIN purchase_orders po ON po.id=s.purchase_order_id AND po.supplier_organization_id=s.supplier_organization_id ';
const deliveryFields = 'b.id,b.batch_number,b.delivery_reference,b.status,b.dispatched_at,b.arrived_at,s.id AS schedule_id,s.schedule_number,po.id AS purchase_order_id,po.po_number';
const invoiceFields = 'i.id,i.purchase_order_id,po.po_number,i.invoice_number,i.invoice_date,i.invoice_subtotal,i.additional_charges,i.invoice_total,i.invoice_status,i.submitted_at';
const paymentFields = 'p.id,p.payment_number,p.payment_amount,p.payment_method,p.payment_date,p.payment_status,pub.published_at';
const { publishedPayments: paymentJoin, publishedScope: paymentScope } = require('./supplierPaymentPublication');
const invoiceJoin = ' FROM supplier_invoices i JOIN purchase_orders po ON po.id=i.purchase_order_id AND po.supplier_organization_id=i.supplier_organization_id ';
const invoiceScope = 'i.supplier_organization_id=:org';

async function sql(text, values, transaction) {
  const rows = await db.sequelize.query(text, { replacements: values, type: QueryTypes.SELECT, transaction });
  return rows.map(row => Object.fromEntries(Object.entries(row).map(([key,value]) =>
    [key, typeof value === 'bigint' ? value.toString() : value])));
}

function org(req) { return recordId(req.supplierUser.supplier_organization_id); }
function user(req) { return recordId(req.supplierUser.id); }

function dates(query) {
  const range = {};
  for (const key of ['from', 'to']) {
    const value = query[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value || value === '9999-12-31') fail('Invalid date filter.');
    range[key] = value;
  }
  if (range.from && range.to && range.from > range.to) fail('Invalid date range.');
  return range;
}

function dateWhere(field, range) {
  return (range.from ? ' AND ' + field + '>=:from' : '') +
    (range.to ? ' AND ' + field + '<DATE_ADD(:to,INTERVAL 1 DAY)' : '');
}

function filters(req) {
  const { before, limit = '25', search, status } = req.query;
  if (typeof limit !== 'string' || !/^[1-9]\d?$/.test(limit) || Number(limit) > 50) fail('limit must be between 1 and 50.');
  if (search !== undefined && (typeof search !== 'string' || search.length > 100)) fail('Invalid search.');
  if (status !== undefined && (typeof status !== 'string' || !/^[A-Z_]{1,30}$/.test(status))) fail('Invalid status.');
  return { org: org(req), ...dates(req.query), limit: Number(limit), ...(before === undefined ? {} : { before: recordId(before) }),
    ...(search?.trim() ? { search: '%' + search.trim() + '%' } : {}), ...(status ? { status } : {}) };
}

async function page(req, text, alias, date, label, state) {
  const q = filters(req);
  const rows = await sql(text + dateWhere(date, q) + (q.search ? ' AND ' + label + ' LIKE :search' : '') +
    (q.status ? ' AND ' + state + '=:status' : '') + (q.before ? ' AND ' + alias + '.id<:before' : '') +
    ' ORDER BY ' + alias + '.id DESC LIMIT :take', { ...q, take: q.limit + 1 });
  const items = rows.slice(0, q.limit);
  return { items, next_cursor: rows.length > q.limit ? String(items.at(-1).id) : null };
}

async function one(text, q) {
  const [row] = await sql(text, q);
  if (!row) fail('Resource not found.', 404);
  return row;
}

const deliveries = req => page(req, 'SELECT ' + deliveryFields + batchJoin + 'WHERE ' + visibility,
  'b','b.dispatched_at','po.po_number','b.status');
const invoices = req => page(req, 'SELECT ' + invoiceFields + invoiceJoin + 'WHERE ' + invoiceScope,
  'i','i.invoice_date','i.invoice_number','i.invoice_status');
const payments = req => page(req, 'SELECT ' + paymentFields + paymentJoin + 'WHERE ' + paymentScope,
  'p','p.payment_date','p.payment_number','p.payment_status');

async function delivery(req) {
  const q = { org: org(req), id: recordId(req.params.id) };
  const batch = await one('SELECT ' + deliveryFields + batchJoin + 'WHERE ' + visibility + ' AND b.id=:id', q);
  const items = await sql('SELECT bi.id,bi.po_allocation_id,bi.quantity_dispatched,a.shop_id,a.allocated_quantity,' +
    ' pi.id AS purchase_order_item_id, p.product_name FROM delivery_batch_items bi' +
    ' JOIN delivery_batches b ON b.id=bi.delivery_batch_id JOIN delivery_schedules s ON s.id=b.delivery_schedule_id' +
    ' JOIN purchase_orders po ON po.id=s.purchase_order_id AND po.supplier_organization_id=s.supplier_organization_id' +
    ' JOIN purchase_order_allocations a ON a.id=bi.po_allocation_id JOIN purchase_order_items pi ON pi.id=a.po_item_id AND pi.purchase_order_id=po.id' +
    ' JOIN products p ON p.id=pi.product_id WHERE ' + visibility + ' AND b.id=:id ORDER BY bi.id', q);
  const receipts = await sql('SELECT ri.id,ri.delivery_batch_item_id,r.receipt_number,r.received_at,r.receipt_status,' +
    ' ri.quantity_delivered,ri.quantity_accepted,ri.quantity_rejected,ri.quantity_damaged,ri.quantity_missing,' +
    ' d.id AS discrepancy_id,d.discrepancy_type,d.status AS discrepancy_status,d.reported_at' +
    batchJoin + 'JOIN shop_receipts r ON r.delivery_batch_id=b.id JOIN shop_receipt_items ri ON ri.shop_receipt_id=r.id' +
    ' JOIN delivery_batch_items bi ON bi.id=ri.delivery_batch_item_id AND bi.delivery_batch_id=b.id AND bi.po_allocation_id=ri.po_allocation_id' +
    ' JOIN purchase_order_allocations a ON a.id=bi.po_allocation_id AND a.shop_id=r.shop_id JOIN purchase_order_items pi ON pi.id=a.po_item_id AND pi.purchase_order_id=po.id' +
    ' LEFT JOIN delivery_discrepancies d ON d.shop_receipt_item_id=ri.id WHERE ' + visibility + ' AND b.id=:id ORDER BY ri.id,d.id', q);
  const exceptions = await sql('SELECT e.id,e.po_allocation_id,e.exception_type,e.expected_quantity,e.actual_quantity,e.status,e.resolved_at' + batchJoin +
    'JOIN delivery_exceptions e ON e.delivery_batch_id=b.id JOIN purchase_order_allocations a ON a.id=e.po_allocation_id' +
    ' JOIN purchase_order_items pi ON pi.id=a.po_item_id AND pi.purchase_order_id=po.id WHERE ' + visibility + ' AND b.id=:id ORDER BY e.id', q);
  let approvals = null;
  const ids = [...new Set(receipts.map(row => String(row.id)))];
  try {
    approvals = ids.length ? await sql('SELECT ap.receipt_item_id,ap.approved_quantity,ap.approved_at' +
      ' FROM supplier_receipt_approvals ap JOIN shop_receipt_items ri ON ri.id=ap.receipt_item_id' +
      ' AND ri.quantity_accepted=ap.approved_quantity WHERE ap.receipt_item_id IN (:ids)', { ids }) : [];
  } catch (error) {
    if ((error.original || error.parent || error).code !== 'ER_NO_SUCH_TABLE') throw error;
  }
  return { batch, items, receipts, exceptions, approvals, proof: null };
}

async function invoice(req) {
  const q = { org: org(req), id: recordId(req.params.id) };
  const header = await one('SELECT ' + invoiceFields + invoiceJoin + 'WHERE ' + invoiceScope + ' AND i.id=:id', q);
  const items = await sql('SELECT li.id,li.purchase_order_item_id,li.invoiced_quantity,li.unit_price,li.line_total' +
    invoiceJoin + 'JOIN supplier_invoice_items li ON li.supplier_invoice_id=i.id JOIN purchase_order_items pi ON pi.id=li.purchase_order_item_id AND pi.purchase_order_id=po.id WHERE ' + invoiceScope + ' AND i.id=:id ORDER BY li.id', q);
  const [version] = await sql('SELECT i.supplier_rejection_code,i.is_current,po.status AS order_status,' +
    ' (SELECT parent.id FROM supplier_invoices parent WHERE parent.id=i.supersedes_invoice_id AND parent.purchase_order_id=i.purchase_order_id AND parent.supplier_organization_id=i.supplier_organization_id) AS supersedes_invoice_id,' +
    ' (SELECT MIN(child.id) FROM supplier_invoices child WHERE child.supersedes_invoice_id=i.id AND child.purchase_order_id=i.purchase_order_id AND child.supplier_organization_id=i.supplier_organization_id) AS replacement_invoice_id,' +
    ' (i.verified_at IS NOT NULL OR i.verified_by IS NOT NULL OR i.verified_total IS NOT NULL OR EXISTS (SELECT 1 FROM supplier_payment_allocations a WHERE a.supplier_invoice_id=i.id)) AS finance_activity' +
    invoiceJoin + 'WHERE ' + invoiceScope + ' AND i.id=:id', q);
  return { invoice: header, items, version: version && {
    rejection_code: header.invoice_status === 'REJECTED' ? version.supplier_rejection_code : null,
    supersedes_invoice_id: version.supersedes_invoice_id,
    replacement_invoice_id: version.replacement_invoice_id,
    can_replace: version.order_status === 'ISSUED' && header.invoice_status === 'REJECTED' && Number(version.is_current) === 1 && !version.replacement_invoice_id && Number(version.finance_activity) === 0
  } };
}

async function payment(req) {
  const q = { org: org(req), id: recordId(req.params.id) };
  return db.sequelize.transaction({ readOnly:true, isolationLevel:Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async transaction => {
    const [published] = await sql('SELECT ' + paymentFields + paymentJoin + 'WHERE ' + paymentScope + ' AND p.id=:id', q, transaction);
    if (!published) fail('Resource not found.',404);
    const linked = await sql('SELECT i.id,i.invoice_number,SUM(a.allocated_amount) AS allocated_amount' + paymentJoin +
      'JOIN supplier_payment_allocations a ON a.supplier_payment_transaction_id=p.id' +
      ' JOIN supplier_invoices i ON i.id=a.supplier_invoice_id AND i.supplier_organization_id=p.supplier_organization_id' +
      ' JOIN purchase_orders po ON po.id=i.purchase_order_id AND po.supplier_organization_id=i.supplier_organization_id' +
      ' WHERE ' + paymentScope + ' AND p.id=:id GROUP BY i.id,i.invoice_number ORDER BY i.id',q,transaction);
    return { ...published, invoices: linked };
  });
}

// A receipt is eligible only when its current accepted quantity matches an explicit officer approval.
const approvedLines = " FROM purchase_order_items pi JOIN purchase_orders po ON po.id=pi.purchase_order_id" +
  " JOIN purchase_order_allocations a ON a.po_item_id=pi.id AND a.status='ACTIVE'" +
  ' JOIN delivery_batch_items bi ON bi.po_allocation_id=a.id JOIN delivery_batches b ON b.id=bi.delivery_batch_id' +
  ' JOIN delivery_schedules s ON s.id=b.delivery_schedule_id AND s.purchase_order_id=po.id AND s.supplier_organization_id=po.supplier_organization_id' +
  ' JOIN shop_receipt_items ri ON ri.delivery_batch_item_id=bi.id AND ri.po_allocation_id=a.id' +
  ' JOIN shop_receipts r ON r.id=ri.shop_receipt_id AND r.delivery_batch_id=b.id AND r.shop_id=a.shop_id' +
  " AND r.receipt_status IN ('CONFIRMED','DISCREPANCY_REPORTED') AND ri.quantity_accepted<=bi.quantity_dispatched ";

function reservingInvoiceLines(rows) {
  const headers = new Map(rows.map(row => [String(row.invoice_id), row]));
  const currentRoots = new Set();
  for (const [id, row] of headers) {
    if (Number(row.is_current) !== 1) continue;
    let root = id;
    const visited = new Set();
    while (headers.get(root)?.supersedes_invoice_id != null) {
      if (visited.has(root)) fail('Invoice version history is inconsistent.',409);
      visited.add(root);
      root = String(headers.get(root).supersedes_invoice_id);
      if (!headers.has(root)) fail('Invoice predecessor is outside this order or missing.',409);
    }
    if (currentRoots.has(root)) fail('Multiple current versions exist for an invoice.',409);
    currentRoots.add(root);
  }
  return rows.filter(row => row.item_id != null && Number(row.is_current) === 1 && row.invoice_status !== 'REJECTED');
}

async function invoiceCapacity(orderId, supplierOrg, transaction) {
  const q = { org: supplierOrg, id: orderId };
  const lines = await sql('SELECT pi.id, pi.ordered_quantity, pi.unit_price, p.product_name FROM purchase_order_items pi' +
    ' JOIN purchase_orders po ON po.id=pi.purchase_order_id JOIN products p ON p.id=pi.product_id WHERE ' +
    visibility + ' AND po.id=:id ORDER BY pi.id', q, transaction);
  const approved = await sql('SELECT pi.id AS item_id,ri.id,bi.id AS batch_item_id,ri.quantity_accepted' + approvedLines +
    ' JOIN supplier_receipt_approvals ap ON ap.receipt_item_id=ri.id AND ap.approved_quantity=ri.quantity_accepted' +
    ' WHERE ' + visibility + ' AND po.id=:id' + (transaction ? ' FOR UPDATE' : ''), q, transaction);
  const used = await sql('SELECT i.id AS invoice_id,i.supersedes_invoice_id,i.is_current,i.invoice_status,li.purchase_order_item_id AS item_id,li.invoiced_quantity' + invoiceJoin +
    ' LEFT JOIN supplier_invoice_items li ON li.supplier_invoice_id=i.id WHERE ' +
    invoiceScope + " AND po.id=:id" + (transaction ? ' FOR UPDATE' : ''), q, transaction);
  const sum = rows => {
    const totals = new Map();
    for (const line of rows) {
      const key = String(line.item_id);
      totals.set(key, (totals.get(key) ?? 0n) + quantity(String(line.quantity_accepted ?? line.invoiced_quantity)));
    }
    return totals;
  };
  // A corrupt or duplicated receipt linkage must not increase eligible quantity.
  const receiptCounts = new Map();
  for (const row of approved) receiptCounts.set(row.batch_item_id, (receiptCounts.get(row.batch_item_id) ?? 0) + 1);
  const earned = sum(approved.filter(row => receiptCounts.get(row.batch_item_id) === 1));
  // The stored current flag is authoritative. Rejection never reactivates a predecessor here.
  const invoiced = sum(reservingInvoiceLines(used));
  return lines.map(line => {
    const key = String(line.id);
    const ordered = quantity(String(line.ordered_quantity));
    const accepted = earned.get(key) ?? 0n;
    const eligible = accepted < ordered ? accepted : ordered;
    const remaining = eligible - (invoiced.get(key) ?? 0n);
    return { purchase_order_item_id: key, product_name: line.product_name, unit_price: line.unit_price,
      eligible_quantity: format(eligible,3), remaining_quantity: format(remaining > 0n ? remaining : 0n,3) };
  });
}

async function eligibility(req) {
  const id = recordId(req.params.id);
  const supplierOrg = org(req);
  await one("SELECT po.id FROM purchase_orders po WHERE " + visibility + ' AND po.id=:id',{ id, org:supplierOrg });
  return invoiceCapacity(id, supplierOrg);
}

function checkInvoiceCapacity(lines, capacity) {
  const byId = new Map(capacity.map(line => [String(line.purchase_order_item_id), line]));
  for (const line of lines) {
    const allowed = byId.get(String(line.purchase_order_item_id));
    const qty = quantity(line.invoiced_quantity);
    if (!allowed || qty > quantity(allowed.remaining_quantity)) fail('Invoice quantity exceeds approved accepted receipts available to invoice.',409);
    const price = money(String(allowed.unit_price));
    if (money(line.unit_price) !== price || money(line.line_total) !== (qty * price + 500n) / 1000n) {
      fail('Invoice price and line total must match the issued purchase order.',409);
    }
  }
}

async function approveReceipt(req) {
  // The operational reconciliation permission is separately provisioned for Purchasing Officers.
  const q = { id: recordId(req.params.id), actor: recordId(req.user.id), association: recordId(req.accessScope.associationId) };
  if (Object.keys(req.body || {}).length) fail('Approval does not accept a request body.');
  return db.sequelize.transaction(async transaction => {
    const [owner] = await sql('SELECT po.id' + approvedLines +
      'JOIN rfqs f ON f.id=po.rfq_id JOIN purchasing_cycles c ON c.id=f.purchasing_cycle_id JOIN areas ar ON ar.id=c.area_id' +
      " WHERE ri.id=:id AND ar.association_id=:association AND po.status='ISSUED'",q,transaction);
    if (!owner) fail('Receipt item not found.',404);
    q.po = owner.id;
    const [locked] = await sql("SELECT id FROM purchase_orders WHERE id=:po AND status='ISSUED' FOR UPDATE",q,transaction);
    if (!locked) fail('Receipt order is no longer issued.',409);
    const [row] = await sql('SELECT ri.id,ri.quantity_accepted' + approvedLines +
      'JOIN rfqs f ON f.id=po.rfq_id JOIN purchasing_cycles c ON c.id=f.purchasing_cycle_id JOIN areas ar ON ar.id=c.area_id' +
      ' WHERE ri.id=:id AND po.id=:po AND ar.association_id=:association FOR UPDATE',q,transaction);
    if (!row || quantity(String(row.quantity_accepted)) === 0n) fail('No accepted receipt quantity to approve.',409);
    const [openDiscrepancy] = await sql(
      "SELECT id FROM delivery_discrepancies WHERE shop_receipt_item_id=:id AND status='OPEN' LIMIT 1 FOR UPDATE",
      q,
      transaction
    );
    if (openDiscrepancy) {
      fail('Open delivery discrepancy must be resolved before approving receipt item for invoice.', 409);
    }
    await db.sequelize.query('INSERT INTO supplier_receipt_approvals (receipt_item_id,approved_by,approved_quantity) VALUES (:id,:actor,:qty)' +
      ' ON DUPLICATE KEY UPDATE approved_at=IF(approved_quantity=VALUES(approved_quantity),approved_at,CURRENT_TIMESTAMP),' +
      ' approved_by=IF(approved_quantity=VALUES(approved_quantity),approved_by,VALUES(approved_by)),approved_quantity=VALUES(approved_quantity)',
      { replacements: { ...q, qty: row.quantity_accepted }, transaction });
    await db.AuditLogs.create({
      user_id: q.actor,
      action: 'SUPPLIER_RECEIPT_INVOICE_APPROVED',
      entity_type: 'shop_receipt_item',
      entity_id: q.id,
      new_values: JSON.stringify({
        purchase_order_id: String(q.po),
        receipt_item_id: String(row.id),
        approved_quantity: String(row.quantity_accepted)
      })
    }, { transaction });
    return { receipt_item_id: String(row.id), approved_quantity: row.quantity_accepted };
  });
}

async function listReceiptItemsForApproval(req) {
  const association = recordId(req.accessScope?.associationId);
  const query = req.query || {};

  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    if (!/^[1-9]\d{0,5}$/.test(String(query.page))) fail('Invalid page parameter.');
    page = Number(query.page);
  }

  let limit = 20;
  if (query.limit !== undefined && query.limit !== '') {
    if (!/^[1-9]\d{0,2}$/.test(String(query.limit)) || Number(query.limit) > 100) {
      fail('Invalid limit parameter.');
    }
    limit = Number(query.limit);
  }

  const replacements = { association, limit, offset: (page - 1) * limit };
  const conditions = [
    'ar.association_id=:association',
    "po.status='ISSUED'",
    'ri.quantity_accepted > 0',
    "NOT EXISTS (SELECT 1 FROM delivery_discrepancies dd WHERE dd.shop_receipt_item_id=ri.id AND dd.status='OPEN')"
  ];

  if (query.purchase_order_id !== undefined && query.purchase_order_id !== '') {
    replacements.purchase_order_id = recordId(query.purchase_order_id);
    conditions.push('po.id=:purchase_order_id');
  }

  if (query.shop_id !== undefined && query.shop_id !== '') {
    replacements.shop_id = recordId(query.shop_id);
    conditions.push('r.shop_id=:shop_id');
  }

  if (query.approval_status !== undefined && query.approval_status !== '') {
    const status = String(query.approval_status).trim();
    if (!['PENDING_APPROVAL', 'APPROVED'].includes(status)) {
      fail('Invalid approval_status filter.');
    }
    if (status === 'APPROVED') {
      conditions.push('ap.receipt_item_id IS NOT NULL AND ap.approved_quantity=ri.quantity_accepted');
    } else {
      conditions.push('(ap.receipt_item_id IS NULL OR ap.approved_quantity<>ri.quantity_accepted)');
    }
  }

  if (query.search !== undefined && query.search !== '') {
    const rawSearch = String(query.search).trim();
    if (rawSearch.length > 100) fail('Search term cannot exceed 100 characters.');
    if (rawSearch) {
      replacements.search = '%' + rawSearch.replace(/[\\%_]/g, '\\$&') + '%';
      conditions.push("(po.po_number LIKE :search ESCAPE '\\\\' OR r.receipt_number LIKE :search ESCAPE '\\\\' OR sh.shop_name LIKE :search ESCAPE '\\\\' OR p.product_name LIKE :search ESCAPE '\\\\')");
    }
  }

  const joins = approvedLines +
    ' JOIN rfqs f ON f.id=po.rfq_id JOIN purchasing_cycles c ON c.id=f.purchasing_cycle_id JOIN areas ar ON ar.id=c.area_id' +
    ' JOIN shops sh ON sh.id=r.shop_id JOIN products p ON p.id=pi.product_id' +
    ' LEFT JOIN supplier_receipt_approvals ap ON ap.receipt_item_id=ri.id';
  const whereClause = ' WHERE ' + conditions.join(' AND ');

  const [countRow] = await sql('SELECT COUNT(*) AS total' + joins + whereClause, replacements);
  const total = Number(countRow?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const rows = await sql(
    'SELECT ri.id AS receipt_item_id, r.id AS shop_receipt_id, r.receipt_number, r.received_at, ' +
    'po.id AS purchase_order_id, po.po_number, b.id AS delivery_batch_id, ' +
    'sh.id AS shop_id, sh.shop_code, sh.shop_name, p.id AS product_id, p.product_code, p.product_name, ' +
    'ri.quantity_expected, ri.quantity_delivered, ri.quantity_accepted, ri.quantity_damaged, ri.quantity_missing, ' +
    "CASE WHEN ap.receipt_item_id IS NOT NULL AND ap.approved_quantity=ri.quantity_accepted THEN 'APPROVED' ELSE 'PENDING_APPROVAL' END AS approval_status, " +
    'ap.approved_quantity, ap.approved_at, ap.approved_by' +
    joins + whereClause + ' ORDER BY ri.id DESC LIMIT :limit OFFSET :offset',
    replacements
  );

  return {
    items: rows.map(row => ({
      receipt_item_id: String(row.receipt_item_id),
      shop_receipt_id: String(row.shop_receipt_id),
      receipt_number: row.receipt_number,
      received_at: row.received_at,
      purchase_order_id: String(row.purchase_order_id),
      po_number: row.po_number,
      delivery_batch_id: String(row.delivery_batch_id),
      shop_id: String(row.shop_id),
      shop_code: row.shop_code,
      shop_name: row.shop_name,
      product_id: String(row.product_id),
      product_code: row.product_code,
      product_name: row.product_name,
      quantity_expected: row.quantity_expected,
      quantity_delivered: row.quantity_delivered,
      quantity_accepted: row.quantity_accepted,
      quantity_damaged: row.quantity_damaged,
      quantity_missing: row.quantity_missing,
      approval_status: row.approval_status,
      approved_quantity: row.approved_quantity ?? null,
      approved_at: row.approved_at ?? null,
      approved_by: row.approved_by != null ? String(row.approved_by) : null,
    })),
    pagination: { page, limit, total, totalPages },
  };
}

module.exports = { sql, org, user, dates, dateWhere, filters, deliveries, delivery, invoices, invoice, payments,
  payment, eligibility, invoiceCapacity, checkInvoiceCapacity, approveReceipt, listReceiptItemsForApproval };
