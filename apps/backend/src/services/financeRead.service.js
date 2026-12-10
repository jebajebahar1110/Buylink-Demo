'use strict';

const db = require('../../models');
const { fail, recordId, money, format } = require('./financeValues');
const { findLedgerCohorts, readEnrolledLedger } = require('./supplierFinanceLedgerRead.service');

function parsePaging(query = {}) {
  const { limit = '50', offset = '0' } = query;
  if (
    typeof limit !== 'string' ||
    typeof offset !== 'string' ||
    !/^[1-9]\d{0,2}$/.test(limit) ||
    Number(limit) > 100 ||
    !/^\d{1,9}$/.test(offset)
  ) {
    fail('Invalid limit or offset.');
  }
  return { limit: Number(limit), offset: Number(offset) };
}

function serializeAdvancePayment(payment) {
  return {
    id: String(payment.id),
    shop_advance_id: String(payment.shop_advance_id),
    payment_reference_number: payment.payment_reference_number,
    payment_method: payment.payment_method,
    evidence_reference: payment.evidence_reference,
    evidence_notes: payment.evidence_notes ?? null,
    payment_amount: payment.payment_amount != null ? String(payment.payment_amount) : '0.00',
    payment_date: payment.payment_date ?? null,
    verification_status: payment.verification_status,
    escalation_notified_at: payment.escalation_notified_at ?? null,
    verified_by: payment.verified_by != null ? String(payment.verified_by) : null,
    verified_at: payment.verified_at ?? null,
    verification_remarks: payment.verification_remarks ?? null,
    created_at: payment.created_at ?? null
  };
}

function serializeShopAdvance(row, payments = []) {
  const shop = row.Shop || row.shop || null;
  const area = shop?.area || shop?.Area || null;
  const po = row.PurchaseOrder || row.purchaseOrder || null;

  return {
    id: String(row.id),
    po_allocation_id: String(row.po_allocation_id),
    shop_id: String(row.shop_id),
    shop_code: shop?.shop_code ?? null,
    shop_name: shop?.shop_name ?? null,
    area_name: area?.area_name ?? null,
    purchase_order_id: String(row.purchase_order_id),
    po_number: po?.po_number ?? null,
    po_status: po?.status ?? null,
    eligible_goods_value: row.eligible_goods_value != null ? String(row.eligible_goods_value) : '0.00',
    advance_percentage: row.advance_percentage != null ? String(row.advance_percentage) : '30.00',
    required_advance_amount: row.required_advance_amount != null ? String(row.required_advance_amount) : '0.00',
    verified_paid_amount: row.verified_paid_amount != null ? String(row.verified_paid_amount) : '0.00',
    outstanding_advance_amount: row.outstanding_advance_amount != null ? String(row.outstanding_advance_amount) : '0.00',
    currency: 'LKR',
    status: row.status,
    calculated_at: row.calculated_at ?? null,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null,
    payments: payments.map(serializeAdvancePayment)
  };
}

async function listShopAdvances(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const { limit, offset } = parsePaging(req.query || {});
  const where = {};

  if (req.query?.status !== undefined && req.query.status !== '') {
    const status = String(req.query.status).trim().toUpperCase();
    if (!/^[A-Z_]{1,30}$/.test(status)) {
      fail('Invalid status filter.');
    }
    where.status = status;
  }

  const { count, rows } = await db.ShopAdvances.findAndCountAll({
    where,
    attributes: [
      'id',
      'po_allocation_id',
      'shop_id',
      'purchase_order_id',
      'eligible_goods_value',
      'advance_percentage',
      'required_advance_amount',
      'verified_paid_amount',
      'outstanding_advance_amount',
      'status',
      'calculated_at',
      'created_at',
      'updated_at'
    ],
    include: [
      {
        model: db.Shops,
        required: true,
        attributes: ['id', 'shop_code', 'shop_name', 'area_id'],
        include: [
          {
            model: db.Areas,
            as: 'area',
            required: true,
            attributes: ['id', 'area_code', 'area_name', 'association_id'],
            where: { association_id: associationId }
          }
        ]
      },
      {
        model: db.PurchaseOrders,
        required: true,
        attributes: ['id', 'po_number', 'po_date', 'status']
      }
    ],
    order: [['id', 'DESC']],
    limit,
    offset,
    distinct: true
  });

  const paymentsByAdvanceId = new Map();
  if (rows.length && db.ShopAdvancePayments?.findAll) {
    const advancePayments = await db.ShopAdvancePayments.findAll({
      where: { shop_advance_id: rows.map(row => row.id) },
      order: [['id', 'DESC']]
    });
    for (const payment of advancePayments) {
      const key = String(payment.shop_advance_id);
      if (!paymentsByAdvanceId.has(key)) paymentsByAdvanceId.set(key, []);
      paymentsByAdvanceId.get(key).push(payment);
    }
  }

  return {
    items: rows.map(row => serializeShopAdvance(row, paymentsByAdvanceId.get(String(row.id)) || [])),
    pagination: {
      total: Number(count || 0),
      limit,
      offset
    }
  };
}

async function getScopedOrder(req, transaction) {
  const orderId = String(req.params.purchaseOrderId);
  if (!/^[1-9]\d{0,19}$/.test(orderId) || BigInt(orderId) > 18446744073709551615n) {
    throw Object.assign(new Error('Invalid purchase order ID.'), { statusCode: 400 });
  }
  const order = await db.PurchaseOrders.findOne({
    where: { id: orderId }, transaction,
    attributes: ['id', 'supplier_organization_id'],
    include: [{
      model: db.RFQs, as: 'rfq', required: true, attributes: [],
      include: [{
        model: db.PurchasingCycles, as: 'purchasingCycle', required: true, attributes: [],
        include: [{
          model: db.Areas, as: 'area', required: true, attributes: [],
          where: { association_id: req.accessScope.associationId }
        }]
      }]
    }]
  });
  if (!order) throw Object.assign(new Error('Purchase order not found.'), { statusCode: 404 });
  return order;
}

async function listInvoices(req) {
  return db.sequelize.transaction({
    isolationLevel: db.Sequelize.Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true
  }, async transaction => {
    const order = await getScopedOrder(req, transaction);
    const invoices = await db.SupplierInvoices.findAll({
      where: { purchase_order_id: order.id, supplier_organization_id: order.supplier_organization_id },
      include: [{ model: db.SupplierInvoiceItems }],
      order: [['id', 'ASC']], transaction
    });
    const cohorts = await findLedgerCohorts(invoices, transaction);
    const result = [];
    for (const invoice of invoices) {
      const membership = cohorts.get(String(invoice.id));
      if (membership) {
        const row = invoice.toJSON();
        result.push({ ...row, ledger_balances: await readEnrolledLedger(
          row, membership, row.SupplierInvoiceItems ?? [], transaction
        ) });
      } else {
        result.push(invoice);
      }
    }
    return result;
  });
}

async function listReconciliations(req) {
  const order = await getScopedOrder(req);
  return db.POFinancialReconciliations.findAll({
    where: { purchase_order_id: order.id, supplier_organization_id: order.supplier_organization_id },
    order: [['reconciliation_number', 'ASC']]
  });
}

const ALLOWED_VERIFICATION_STATUSES = new Set(['PENDING', 'VERIFIED', 'REJECTED']);

function parsePaymentListFilters(query = {}) {
  const paging = parsePaging(query);
  const filters = { ...paging };
  const rawStatus = query.verification_status ?? query.payment_status;
  if (rawStatus !== undefined && rawStatus !== '') {
    const normalized = String(rawStatus).trim().toUpperCase();
    if (!ALLOWED_VERIFICATION_STATUSES.has(normalized)) {
      fail('Invalid verification_status filter. Supported values: PENDING, VERIFIED, REJECTED.');
    }
    filters.verificationStatus = normalized;
  }
  if (query.purchase_order_id !== undefined && query.purchase_order_id !== '') {
    filters.purchaseOrderId = recordId(query.purchase_order_id);
  }
  return filters;
}

async function listSupplierPayments(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const { limit, offset, verificationStatus, purchaseOrderId } = parsePaymentListFilters(req.query || {});

  const scopedAllocations = await db.SupplierPaymentAllocations.findAll({
    attributes: ['id', 'supplier_payment_transaction_id', 'supplier_invoice_id', 'allocated_amount', 'allocation_date'],
    include: [{
      model: db.SupplierInvoices,
      required: true,
      attributes: ['id', 'purchase_order_id', 'invoice_number', 'invoice_total', 'invoice_status'],
      ...(purchaseOrderId ? { where: { purchase_order_id: purchaseOrderId } } : {}),
      include: [{
        model: db.PurchaseOrders,
        required: true,
        attributes: ['id', 'po_number', 'status'],
        include: [{
          model: db.RFQs,
          as: 'rfq',
          required: true,
          attributes: [],
          include: [{
            model: db.PurchasingCycles,
            as: 'purchasingCycle',
            required: true,
            attributes: [],
            include: [{
              model: db.Areas,
              as: 'area',
              required: true,
              attributes: [],
              where: { association_id: associationId }
            }]
          }]
        }]
      }]
    }],
    order: [['id', 'ASC']]
  });

  const scopedTxIds = [...new Set(
    (scopedAllocations || []).map(a => String(a.supplier_payment_transaction_id)).filter(Boolean)
  )];
  if (!scopedTxIds.length) {
    return { items: [], pagination: { total: 0, limit, offset } };
  }

  const where = { id: scopedTxIds };
  if (verificationStatus) where.payment_status = verificationStatus;

  const { count, rows } = await db.SupplierPaymentTransactions.findAndCountAll({
    where,
    attributes: [
      'id', 'supplier_organization_id', 'payment_number', 'payment_amount',
      'payment_method', 'payment_reference', 'payment_date', 'payment_status',
      'recorded_by', 'verified_by', 'verified_at', 'remarks', 'created_at'
    ],
    include: [{
      model: db.SupplierOrganizations,
      required: false,
      attributes: ['id', 'supplier_code', 'organization_name']
    }],
    order: [['id', 'DESC']],
    limit,
    offset
  });

  const pageTxIds = new Set((rows || []).map(r => String(r.id)));
  const allPageAllocations = pageTxIds.size && !purchaseOrderId
    ? scopedAllocations
    : pageTxIds.size
      ? await db.SupplierPaymentAllocations.findAll({
          where: { supplier_payment_transaction_id: [...pageTxIds] },
          attributes: ['id', 'supplier_payment_transaction_id', 'supplier_invoice_id', 'allocated_amount', 'allocation_date'],
          include: [{
            model: db.SupplierInvoices,
            required: true,
            attributes: ['id', 'purchase_order_id', 'invoice_number', 'invoice_total', 'invoice_status'],
            include: [{ model: db.PurchaseOrders, required: true, attributes: ['id', 'po_number', 'status'] }]
          }],
          order: [['id', 'ASC']]
        })
      : [];

  const pageAllocations = (allPageAllocations || []).filter(alloc =>
    pageTxIds.has(String(alloc.supplier_payment_transaction_id))
  );
  const pageAllocationIds = pageAllocations.map(alloc => String(alloc.id)).filter(Boolean);

  const reversalRows = pageAllocationIds.length && db.SupplierPaymentAllocationReversals?.findAll
    ? await db.SupplierPaymentAllocationReversals.findAll({
        where: { supplier_payment_allocation_id: pageAllocationIds },
        attributes: ['id', 'supplier_payment_allocation_id', 'reversal_amount', 'reversal_reason', 'reversed_by', 'reversed_at'],
        order: [['id', 'ASC']]
      })
    : [];

  const reversalsByAllocId = new Map();
  for (const rev of reversalRows || []) {
    const allocKey = String(rev.supplier_payment_allocation_id);
    if (!reversalsByAllocId.has(allocKey)) reversalsByAllocId.set(allocKey, []);
    reversalsByAllocId.get(allocKey).push({
      id: String(rev.id),
      supplier_payment_allocation_id: allocKey,
      reversal_amount: rev.reversal_amount != null ? String(rev.reversal_amount) : '0.00',
      reversal_reason: rev.reversal_reason ?? null,
      reversed_by: rev.reversed_by != null ? String(rev.reversed_by) : null,
      reversed_at: rev.reversed_at ?? null
    });
  }

  const allocsByTx = new Map();
  for (const alloc of pageAllocations) {
    const key = String(alloc.supplier_payment_transaction_id);
    if (!allocsByTx.has(key)) allocsByTx.set(key, []);
    const inv = alloc.SupplierInvoice || alloc.supplierInvoice || null;
    const po = inv?.PurchaseOrder || inv?.purchaseOrder || null;
    const allocId = String(alloc.id);
    const grossStr = alloc.allocated_amount != null ? String(alloc.allocated_amount) : '0.00';
    const grossCents = money(grossStr);
    const reversals = reversalsByAllocId.get(allocId) ?? [];
    const reversedCents = reversals.reduce((sum, r) => sum + money(r.reversal_amount), 0n);
    const netCents = grossCents - reversedCents;
    allocsByTx.get(key).push({
      id: allocId,
      supplier_invoice_id: String(alloc.supplier_invoice_id),
      invoice_number: inv?.invoice_number ?? null,
      invoice_status: inv?.invoice_status ?? null,
      purchase_order_id: inv?.purchase_order_id != null ? String(inv.purchase_order_id) : null,
      po_number: po?.po_number ?? null,
      allocated_amount: grossStr,
      reversed_amount: format(reversedCents, 2),
      net_allocated_amount: format(netCents > 0n ? netCents : 0n, 2),
      reversals,
      allocation_date: alloc.allocation_date ?? null
    });
  }

  const items = (rows || []).map(row => {
    const supplier = row.SupplierOrganization || row.supplierOrganization || null;
    const allocs = allocsByTx.get(String(row.id)) ?? [];
    const poIds = [...new Set(allocs.map(a => a.purchase_order_id).filter(Boolean))];
    const totalReversedCents = allocs.reduce((sum, a) => sum + money(a.reversed_amount), 0n);
    const totalNetAllocatedCents = allocs.reduce((sum, a) => sum + money(a.net_allocated_amount), 0n);
    return {
      id: String(row.id),
      supplier_organization_id: String(row.supplier_organization_id),
      supplier_code: supplier?.supplier_code ?? null,
      supplier_name: supplier?.organization_name ?? null,
      payment_number: row.payment_number,
      payment_amount: row.payment_amount != null ? String(row.payment_amount) : '0.00',
      payment_method: row.payment_method,
      payment_reference: row.payment_reference ?? null,
      payment_date: row.payment_date ?? null,
      payment_status: row.payment_status,
      verification_status: row.payment_status,
      recorded_by: row.recorded_by != null ? String(row.recorded_by) : null,
      verified_by: row.verified_by != null ? String(row.verified_by) : null,
      verified_at: row.verified_at ?? null,
      remarks: row.remarks ?? null,
      created_at: row.created_at ?? null,
      purchase_order_id: poIds[0] ?? null,
      purchase_order_ids: poIds,
      reversed_amount: format(totalReversedCents, 2),
      net_allocated_amount: format(totalNetAllocatedCents, 2),
      allocations: allocs
    };
  });

  return {
    items,
    pagination: { total: Number(count || 0), limit, offset }
  };
}

async function listShopPayments(req) {
  const associationId = recordId(req.accessScope?.associationId);
  const { limit, offset, verificationStatus, purchaseOrderId } = parsePaymentListFilters(req.query || {});

  const where = {};
  if (verificationStatus) where.verification_status = verificationStatus;

  if (purchaseOrderId) {
    const matchingAllocs = await db.ShopPaymentAllocations.findAll({
      attributes: ['shop_payment_transaction_id'],
      include: [{
        model: db.ShopPOLiabilities,
        required: true,
        where: { purchase_order_id: purchaseOrderId },
        attributes: [],
        include: [{
          model: db.Shops,
          required: true,
          attributes: [],
          include: [{
            model: db.Areas,
            as: 'area',
            required: true,
            attributes: [],
            where: { association_id: associationId }
          }]
        }]
      }]
    });
    const matchedIds = [...new Set((matchingAllocs || []).map(a => String(a.shop_payment_transaction_id)).filter(Boolean))];
    if (!matchedIds.length) {
      return { items: [], pagination: { total: 0, limit, offset } };
    }
    where.id = matchedIds;
  }

  const { count, rows } = await db.ShopPaymentTransactions.findAndCountAll({
    where,
    attributes: [
      'id', 'shop_id', 'transaction_number', 'payment_amount', 'payment_method',
      'payment_reference', 'payment_date', 'verification_status', 'recorded_by',
      'verified_by', 'verified_at', 'remarks', 'created_at'
    ],
    include: [{
      model: db.Shops,
      required: true,
      attributes: ['id', 'shop_code', 'shop_name', 'area_id'],
      include: [{
        model: db.Areas,
        as: 'area',
        required: true,
        attributes: ['id', 'area_code', 'area_name', 'association_id'],
        where: { association_id: associationId }
      }]
    }],
    order: [['id', 'DESC']],
    limit,
    offset
  });

  const txIds = (rows || []).map(r => String(r.id));
  const allocRows = txIds.length
    ? await db.ShopPaymentAllocations.findAll({
        where: { shop_payment_transaction_id: txIds },
        attributes: ['id', 'shop_payment_transaction_id', 'shop_po_liability_id', 'allocation_purpose', 'allocated_amount', 'allocation_date'],
        include: [{
          model: db.ShopPOLiabilities,
          required: true,
          attributes: ['id', 'purchase_order_id', 'total_liability', 'outstanding_amount', 'status'],
          include: [{
            model: db.PurchaseOrders,
            required: false,
            attributes: ['id', 'po_number', 'status']
          }]
        }],
        order: [['id', 'ASC']]
      })
    : [];

  const allocsByTx = new Map();
  for (const alloc of allocRows || []) {
    const key = String(alloc.shop_payment_transaction_id);
    if (!allocsByTx.has(key)) allocsByTx.set(key, []);
    const liab = alloc.ShopPOLiability || alloc.shopPOLiability || null;
    const po = liab?.PurchaseOrder || liab?.purchaseOrder || null;
    const poId = liab?.purchase_order_id;
    allocsByTx.get(key).push({
      id: String(alloc.id),
      shop_po_liability_id: String(alloc.shop_po_liability_id),
      purchase_order_id: poId != null ? String(poId) : null,
      po_number: po?.po_number ?? null,
      allocation_purpose: alloc.allocation_purpose,
      allocated_amount: alloc.allocated_amount != null ? String(alloc.allocated_amount) : '0.00',
      allocation_date: alloc.allocation_date ?? null
    });
  }

  const items = (rows || []).map(row => {
    const shop = row.Shop || row.shop || null;
    const area = shop?.area || shop?.Area || null;
    const allocs = allocsByTx.get(String(row.id)) ?? [];
    const poIds = [...new Set(allocs.map(a => a.purchase_order_id).filter(Boolean))];
    return {
      id: String(row.id),
      shop_id: String(row.shop_id),
      shop_code: shop?.shop_code ?? null,
      shop_name: shop?.shop_name ?? null,
      area_name: area?.area_name ?? null,
      transaction_number: row.transaction_number,
      payment_amount: row.payment_amount != null ? String(row.payment_amount) : '0.00',
      payment_method: row.payment_method,
      payment_reference: row.payment_reference ?? null,
      payment_date: row.payment_date ?? null,
      verification_status: row.verification_status,
      recorded_by: row.recorded_by != null ? String(row.recorded_by) : null,
      verified_by: row.verified_by != null ? String(row.verified_by) : null,
      verified_at: row.verified_at ?? null,
      remarks: row.remarks ?? null,
      created_at: row.created_at ?? null,
      purchase_order_id: poIds[0] ?? null,
      purchase_order_ids: poIds,
      allocations: allocs
    };
  });

  return {
    items,
    pagination: { total: Number(count || 0), limit, offset }
  };
}

module.exports = { getScopedOrder, listInvoices, listReconciliations, listShopAdvances, listSupplierPayments, listShopPayments };
