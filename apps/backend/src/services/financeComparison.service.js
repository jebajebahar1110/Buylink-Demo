'use strict';

const db = require('../../models');
const { getScopedOrder } = require('./financeRead.service');
const { findLedgerCohorts, readEnrolledLedger } = require('./supplierFinanceLedgerRead.service');
const { fail, format, money, quantity } = require('./financeValues');

const sameId = (a, b) => String(a) === String(b);
const sum = (rows, field, parse) => rows.reduce((total, row) => total + parse(String(row[field])), 0n);

function compareLine(orderLine, receiptLines, invoiceLines) {
  const ordered = quantity(String(orderLine.ordered_quantity));
  const accepted = sum(receiptLines, 'quantity_accepted', quantity);
  const invoiced = sum(invoiceLines, 'invoiced_quantity', quantity);
  const orderPrice = money(String(orderLine.unit_price));
  return {
    purchase_order_item_id: orderLine.id,
    ordered_quantity: format(ordered, 3),
    received_quantity: format(sum(receiptLines, 'quantity_delivered', quantity), 3),
    accepted_quantity: format(accepted, 3),
    ordered_less_accepted: format(ordered - accepted, 3),
    invoiced_quantity: format(invoiced, 3),
    accepted_less_invoiced: format(accepted - invoiced, 3),
    purchase_order_unit_price: format(orderPrice, 2),
    receipts: receiptLines.map(row => ({
      shop_receipt_id: row.shop_receipt_id, shop_receipt_item_id: row.id,
      delivery_batch_item_id: row.delivery_batch_item_id, po_allocation_id: row.po_allocation_id,
      quantity_accepted: row.quantity_accepted, quantity_delivered: row.quantity_delivered
    })),
    invoice_items: invoiceLines.map(row => ({
      supplier_invoice_item_id: row.id, invoiced_quantity: row.invoiced_quantity,
      unit_price: row.unit_price, declared_line_total: row.line_total,
      unit_price_difference: format(money(String(row.unit_price)) - orderPrice, 2)
    }))
  };
}

function comparePayment(invoice, allocations, reversals) {
  const allocated = sum(allocations, 'allocated_amount', money);
  const reversed = sum(reversals, 'reversal_amount', money);
  const net = allocated - reversed;
  const verified = invoice.verified_total == null ? null : money(String(invoice.verified_total));
  return {
    verified_invoice_total: verified === null ? null : format(verified, 2),
    verified_allocated_amount: format(allocated, 2),
    reversed_allocated_amount: format(reversed, 2),
    net_verified_allocations: format(net, 2),
    verified_invoice_less_net_allocations: verified === null ? null : format(verified - net, 2),
    allocations,
    reversals
  };
}

async function compareInvoice(req) {
  const { recordId } = require('./financeValues');
  const invoiceId = recordId(req.params.invoiceId);
  return db.sequelize.transaction({
    isolationLevel: db.Sequelize.Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true
  }, async transaction => {
    const order = await getScopedOrder(req, transaction);
    const scope = { purchase_order_id: order.id, supplier_organization_id: order.supplier_organization_id };
    const invoice = await db.SupplierInvoices.findOne({ where: { ...scope, id: invoiceId }, transaction });
    if (!invoice) fail('Supplier invoice not found.', 404);
    const [orderLines, invoiceLines, snapshots] = await Promise.all([
      db.PurchaseOrderItems.findAll({ where: { purchase_order_id: order.id }, order: [['id', 'ASC']], transaction }),
      db.SupplierInvoiceItems.findAll({ where: { supplier_invoice_id: invoice.id }, order: [['id', 'ASC']], transaction }),
      db.POFinancialReconciliations.findAll({
        where: { ...scope, supplier_invoice_id: invoice.id }, order: [['reconciliation_number', 'ASC']], transaction
      })
    ]);
    const allocations = await db.PurchaseOrderAllocations.findAll({
      where: { po_item_id: orderLines.map(line => line.id) }, transaction
    });
    const byAllocation = new Map(allocations.map(row => [String(row.id), row]));
    const receipts = await db.ShopReceiptItems.findAll({
      where: { po_allocation_id: allocations.map(row => row.id) },
      include: [{
        association: 'deliveryBatchItem', required: true,
        include: [{ association: 'deliveryBatch', required: true,
          include: [{ association: 'deliverySchedule', where: scope, required: true }] }]
      }, { association: 'shopReceipt', required: true }],
      order: [['id', 'ASC']], transaction
    });
    const receiptLines = receipts.filter(row => {
      const allocation = byAllocation.get(String(row.po_allocation_id));
      return sameId(row.shopReceipt.shop_id, allocation.shop_id) &&
        sameId(row.deliveryBatchItem.po_allocation_id, allocation.id) &&
        sameId(row.shopReceipt.delivery_batch_id, row.deliveryBatchItem.delivery_batch_id);
    });
    const membership = (await findLedgerCohorts([invoice], transaction)).get(invoiceId);
    const ledgerBalances = membership && await readEnrolledLedger(invoice, membership, invoiceLines, transaction);
    let paymentComparison;
    if (ledgerBalances) {
      paymentComparison = {
        verified_invoice_total: ledgerBalances.authorized_amount,
        verified_allocated_amount: ledgerBalances.gross_verified_amount,
        reversed_allocated_amount: ledgerBalances.effective_reversals,
        net_verified_allocations: ledgerBalances.net_recorded_verified_payment,
        verified_invoice_less_net_allocations: format(
          money(ledgerBalances.authorized_amount) - money(ledgerBalances.net_recorded_verified_payment), 2
        )
      };
    } else {
      const recordedPayments = await db.SupplierPaymentAllocations.findAll({
        where: { supplier_invoice_id: invoice.id },
        include: [{ model: db.SupplierPaymentTransactions, required: true,
          where: { supplier_organization_id: order.supplier_organization_id, payment_status: 'VERIFIED',
            verified_at: { [db.Sequelize.Op.ne]: null }, verified_by: { [db.Sequelize.Op.ne]: null } },
          attributes: ['id', 'payment_number', 'payment_status', 'verified_at'] }],
        order: [['id', 'ASC']], transaction
      });
      const reversals = await db.SupplierPaymentAllocationReversals.findAll({
        where: { supplier_payment_allocation_id: recordedPayments.map(row => row.id) },
        attributes: ['id', 'supplier_payment_allocation_id', 'reversal_amount', 'reversed_at'],
        order: [['id', 'ASC']], transaction
      });
      paymentComparison = comparePayment(invoice, recordedPayments, reversals);
    }
    const lineIds = new Set(orderLines.map(line => String(line.id)));
    return {
      purchase_order_id: order.id, supplier_invoice_id: invoice.id, invoice_status: invoice.invoice_status,
      is_current: invoice.is_current, declared_invoice_total: invoice.invoice_total,
      items: orderLines.map(line => compareLine(
        line, receiptLines.filter(row => sameId(byAllocation.get(String(row.po_allocation_id)).po_item_id, line.id)),
        invoiceLines.filter(row => sameId(row.purchase_order_item_id, line.id))
      )),
      unmatched_invoice_item_ids: invoiceLines.filter(row => !lineIds.has(String(row.purchase_order_item_id))).map(row => row.id),
      payments: paymentComparison,
      ...(ledgerBalances && { ledger_balances: ledgerBalances }),
      recorded_reconciliations: snapshots
    };
  });
}

module.exports = { compareInvoice };
