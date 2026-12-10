'use strict';

const db = require('../../models');
const { fail, recordId, format, money } = require('./financeValues');

const ALLOWED_METHODS = new Set(['BANK_TRANSFER', 'CHEQUE', 'CASH']);
const SUBMIT_FIELDS = new Set([
  'transaction_number',
  'payment_amount',
  'payment_method',
  'payment_reference',
  'payment_date',
  'remarks',
  'allocations'
]);

function parseSubmissionBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Invalid payment payload.');
  }
  if (Object.keys(body).some(k => !SUBMIT_FIELDS.has(k))) {
    fail('Unexpected payment fields.');
  }

  const {
    transaction_number: txNumber,
    payment_amount: amountStr,
    payment_method: method,
    payment_reference: reference,
    payment_date: dateStr,
    remarks,
    allocations
  } = body;

  if (typeof txNumber !== 'string' || !/^[A-Za-z0-9-]{1,60}$/.test(txNumber)) {
    fail('Invalid transaction_number.');
  }
  if (!ALLOWED_METHODS.has(method)) {
    fail('Invalid payment_method. Supported methods: BANK_TRANSFER, CHEQUE, CASH.');
  }
  if (reference !== undefined && reference !== null && (typeof reference !== 'string' || reference.length > 120)) {
    fail('Invalid payment_reference.');
  }
  if (remarks !== undefined && remarks !== null && (typeof remarks !== 'string' || remarks.length > 2000)) {
    fail('Invalid remarks.');
  }
  if (
    typeof dateStr !== 'string' ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(dateStr) ||
    !Number.isFinite(Date.parse(dateStr)) ||
    new Date(dateStr).toISOString().slice(0, 10) !== dateStr
  ) {
    fail('payment_date must be a valid YYYY-MM-DD date.');
  }

  const totalAmount = money(amountStr);
  if (totalAmount <= 0n) {
    fail('payment_amount must be greater than zero.');
  }

  if (!Array.isArray(allocations) || allocations.length < 1 || allocations.length > 50) {
    fail('At least one liability allocation is required.');
  }

  const lines = allocations.map(line => {
    if (!line || typeof line !== 'object') fail('Invalid allocation entry.');
    const liabilityId = recordId(line.shop_po_liability_id);
    const allocatedAmount = money(line.allocated_amount);
    if (allocatedAmount <= 0n) fail('Allocation amount must be greater than zero.');
    return { shop_po_liability_id: liabilityId, allocatedAmount };
  });

  if (new Set(lines.map(l => l.shop_po_liability_id)).size !== lines.length) {
    fail('Duplicate shop_po_liability_id in allocations.');
  }

  const allocatedSum = lines.reduce((sum, l) => sum + l.allocatedAmount, 0n);
  if (allocatedSum !== totalAmount) {
    fail('Allocations must sum exactly to payment_amount.');
  }

  return {
    txNumber,
    totalAmount,
    method,
    reference: reference ?? null,
    date: new Date(dateStr),
    remarks: remarks ?? null,
    lines
  };
}

/**
 * Shop Owner submits Shop-to-Association payment evidence (PENDING verification).
 * Shop scope is derived strictly from req.accessScope.shopIds.
 */
async function submitShopPayment(req) {
  const scope = req.accessScope;
  if (!scope || scope.shopOwnerStatus !== 'OPERATIONAL' || !Array.isArray(scope.shopIds) || scope.shopIds.length !== 1) {
    fail('One active purchasing shop is required.', 403);
  }
  const shopId = recordId(scope.shopIds[0]);
  const actorId = recordId(req.user?.id);
  const parsed = parseSubmissionBody(req.body);
  const liabilityIds = parsed.lines.map(l => l.shop_po_liability_id).sort((a, b) => Number(a) - Number(b));

  try {
    return await db.sequelize.transaction(async transaction => {
      const liabilities = await db.ShopPOLiabilities.findAll({
        where: { id: liabilityIds, shop_id: shopId },
        order: [['id', 'ASC']],
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      if (liabilities.length !== liabilityIds.length) {
        fail('Shop liability not found.', 404);
      }

      const existingAllocations = await db.ShopPaymentAllocations.findAll({
        where: { shop_po_liability_id: liabilityIds },
        include: [{
          model: db.ShopPaymentTransactions,
          required: true,
          where: { shop_id: shopId, verification_status: ['PENDING', 'VERIFIED'] },
          attributes: ['id', 'verification_status']
        }],
        attributes: ['id', 'shop_po_liability_id', 'allocated_amount'],
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      const reversals = existingAllocations.length
        ? await db.ShopPaymentAllocationReversals.findAll({
            where: { shop_payment_allocation_id: existingAllocations.map(a => a.id) },
            attributes: ['shop_payment_allocation_id', 'reversal_amount'],
            transaction
          })
        : [];

      const reversedByAlloc = new Map();
      for (const rev of reversals) {
        const key = String(rev.shop_payment_allocation_id);
        reversedByAlloc.set(key, (reversedByAlloc.get(key) ?? 0n) + money(String(rev.reversal_amount)));
      }

      const reservedByLiability = new Map();
      for (const alloc of existingAllocations) {
        const key = String(alloc.shop_po_liability_id);
        const net = money(String(alloc.allocated_amount)) - (reversedByAlloc.get(String(alloc.id)) ?? 0n);
        reservedByLiability.set(key, (reservedByLiability.get(key) ?? 0n) + (net > 0n ? net : 0n));
      }

      for (const line of parsed.lines) {
        const liability = liabilities.find(l => String(l.id) === line.shop_po_liability_id);
        if (liability.status === 'SETTLED') {
          fail('Liability is already settled.', 409);
        }
        const netDue = money(String(liability.total_liability)) - money(String(liability.verified_advance_amount));
        const reserved = reservedByLiability.get(line.shop_po_liability_id) ?? 0n;
        if (reserved + line.allocatedAmount > netDue) {
          fail('Allocation exceeds remaining shop liability balance.', 409);
        }
      }

      const now = new Date();
      const payment = await db.ShopPaymentTransactions.create({
        shop_id: shopId,
        transaction_number: parsed.txNumber,
        payment_amount: format(parsed.totalAmount, 2),
        payment_method: parsed.method,
        payment_reference: parsed.reference,
        payment_date: parsed.date,
        verification_status: 'PENDING',
        verified_by: null,
        verified_at: null,
        recorded_by: actorId,
        remarks: parsed.remarks,
        created_at: now,
        updated_at: now
      }, { transaction });

      await db.ShopPaymentAllocations.bulkCreate(
        parsed.lines.map(line => ({
          shop_payment_transaction_id: payment.id,
          shop_po_liability_id: line.shop_po_liability_id,
          allocation_purpose: 'GENERAL_LIABILITY',
          allocated_amount: format(line.allocatedAmount, 2),
          allocation_date: now,
          allocated_by: actorId,
          created_at: now,
          updated_at: now
        })),
        { transaction }
      );

      await db.AuditLogs.create({
        user_id: actorId,
        action: 'SHOP_PAYMENT_SUBMITTED',
        entity_type: 'shop_payment',
        entity_id: payment.id,
        new_values: JSON.stringify({
          shop_id: shopId,
          transaction_number: parsed.txNumber,
          payment_amount: format(parsed.totalAmount, 2),
          allocations: parsed.lines.map(l => ({
            shop_po_liability_id: l.shop_po_liability_id,
            allocated_amount: format(l.allocatedAmount, 2)
          }))
        })
      }, { transaction });

      return {
        id: String(payment.id),
        transaction_number: payment.transaction_number,
        payment_amount: format(parsed.totalAmount, 2),
        verification_status: 'PENDING'
      };
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      fail('Transaction number already exists.', 409);
    }
    throw error;
  }
}

/**
 * Finance Officer verifies or rejects a PENDING Shop-to-Association payment.
 * Atomically updates payment status, shop_po_liabilities balances, and shop_account_transactions.
 */
async function verifyShopPayment(req) {
  const paymentId = recordId(req.params.id);
  const associationId = recordId(req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);
  const body = req.body || {};

  if (Object.keys(body).some(k => !['decision', 'remarks'].includes(k)) || !['VERIFY', 'REJECT'].includes(body.decision)) {
    fail('Provide a valid Finance decision (VERIFY or REJECT).');
  }
  if (body.remarks !== undefined && body.remarks !== null && (typeof body.remarks !== 'string' || body.remarks.length > 2000)) {
    fail('Invalid remarks.');
  }

  return db.sequelize.transaction(async transaction => {
    const payment = await db.ShopPaymentTransactions.findOne({
      where: { id: paymentId },
      include: [{
        model: db.Shops,
        required: true,
        attributes: ['id', 'area_id'],
        include: [{
          model: db.Areas,
          as: 'area',
          required: true,
          attributes: ['id', 'association_id'],
          where: { association_id: associationId }
        }]
      }],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!payment) fail('Shop payment not found.', 404);
    if (payment.verification_status !== 'PENDING') {
      fail('Shop payment is not pending verification.', 409);
    }

    const now = new Date();
    const newStatus = body.decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED';

    if (newStatus === 'REJECTED') {
      await payment.update({
        verification_status: 'REJECTED',
        verified_by: actorId,
        verified_at: now,
        ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
        updated_at: now
      }, { transaction });

      await db.AuditLogs.create({
        user_id: actorId,
        action: 'SHOP_PAYMENT_REJECTED',
        entity_type: 'shop_payment',
        entity_id: payment.id,
        new_values: JSON.stringify({ verification_status: 'REJECTED', remarks: body.remarks ?? null })
      }, { transaction });

      return { id: String(payment.id), verification_status: 'REJECTED' };
    }

    const allocations = await db.ShopPaymentAllocations.findAll({
      where: { shop_payment_transaction_id: payment.id },
      order: [['shop_po_liability_id', 'ASC']],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    const paymentAmount = money(String(payment.payment_amount));
    const allocatedSum = allocations.reduce((sum, a) => sum + money(String(a.allocated_amount)), 0n);
    if (!allocations.length || allocatedSum !== paymentAmount) {
      fail('Shop payment allocations are inconsistent.', 409);
    }

    const liabilityIds = allocations.map(a => a.shop_po_liability_id);
    const liabilities = await db.ShopPOLiabilities.findAll({
      where: { id: liabilityIds, shop_id: payment.shop_id },
      order: [['id', 'ASC']],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (liabilities.length !== allocations.length) {
      fail('Associated shop liabilities not found.', 409);
    }

    await payment.update({
      verification_status: 'VERIFIED',
      verified_by: actorId,
      verified_at: now,
      ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
      updated_at: now
    }, { transaction });

    for (const alloc of allocations) {
      const liability = liabilities.find(l => String(l.id) === String(alloc.shop_po_liability_id));
      const allocAmount = money(String(alloc.allocated_amount));
      const totalLiability = money(String(liability.total_liability));
      const verifiedAdvance = money(String(liability.verified_advance_amount));
      const newPaid = money(String(liability.total_paid_amount)) + allocAmount;
      const newOutstanding = totalLiability - verifiedAdvance - newPaid;

      if (newOutstanding < 0n) {
        fail('Verified payment exceeds shop liability balance.', 409);
      }

      const nextLiabilityStatus = newOutstanding === 0n ? 'SETTLED' : 'PARTIALLY_PAID';

      await liability.update({
        total_paid_amount: format(newPaid, 2),
        outstanding_amount: format(newOutstanding, 2),
        status: nextLiabilityStatus,
        updated_at: now
      }, { transaction });

      await db.ShopAccountTransactions.create({
        shop_id: payment.shop_id,
        shop_payment_transaction_id: payment.id,
        shop_po_liability_id: liability.id,
        transaction_type: 'SHOP_PAYMENT_VERIFIED',
        direction: 'CREDIT',
        amount: format(allocAmount, 2),
        balance_after: format(newOutstanding, 2),
        transfer_reference: payment.payment_reference || payment.transaction_number,
        description: `Verified shop payment ${payment.transaction_number}`,
        transaction_at: now,
        recorded_by: actorId,
        created_at: now,
        updated_at: now
      }, { transaction });
    }

    await db.AuditLogs.create({
      user_id: actorId,
      action: 'SHOP_PAYMENT_VERIFIED',
      entity_type: 'shop_payment',
      entity_id: payment.id,
      new_values: JSON.stringify({
        shop_id: String(payment.shop_id),
        transaction_number: payment.transaction_number,
        payment_amount: format(paymentAmount, 2),
        verification_status: 'VERIFIED'
      })
    }, { transaction });

    return { id: String(payment.id), verification_status: 'VERIFIED' };
  });
}

module.exports = { submitShopPayment, verifyShopPayment };
