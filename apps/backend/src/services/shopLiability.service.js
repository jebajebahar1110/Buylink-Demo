'use strict';

const db = require('../../models');
const { fail, recordId, format, money } = require('./financeValues');

/**
 * Derive and upsert shop_po_liabilities rows for each shop with active
 * allocations on an ISSUED purchase order within the caller's association.
 */
async function calculateShopLiabilitiesForOrder(req) {
  const orderId = recordId(req.params.purchaseOrderId);
  const associationId = recordId(req.accessScope?.associationId);
  const actorId = recordId(req.user?.id);

  return db.sequelize.transaction(async transaction => {
    const order = await db.PurchaseOrders.findOne({
      where: { id: orderId, status: 'ISSUED' },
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
      }],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!order) fail('Issued purchase order not found.', 404);

    const poItems = await db.PurchaseOrderItems.findAll({
      where: { purchase_order_id: order.id },
      attributes: ['id'],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!poItems.length) return [];

    const allocations = await db.PurchaseOrderAllocations.findAll({
      where: { po_item_id: poItems.map(item => item.id), status: 'ACTIVE' },
      attributes: ['id', 'shop_id', 'allocated_goods_value'],
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    const goodsByShop = new Map();
    const allocIdsByShop = new Map();
    for (const alloc of allocations) {
      const sId = recordId(alloc.shop_id);
      goodsByShop.set(sId, (goodsByShop.get(sId) ?? 0n) + money(String(alloc.allocated_goods_value)));
      if (!allocIdsByShop.has(sId)) allocIdsByShop.set(sId, []);
      allocIdsByShop.get(sId).push(alloc.id);
    }

    const results = [];
    const now = new Date();
    const sortedShopIds = [...goodsByShop.keys()].sort((a, b) => Number(a) - Number(b));

    for (const shopId of sortedShopIds) {
      const goodsTotal = goodsByShop.get(shopId);
      const transportRows = await db.TransportChargeAllocations.findAll({
        where: { po_allocation_id: allocIdsByShop.get(shopId) },
        attributes: ['allocated_transport_amount'],
        transaction
      });
      const transportTotal = transportRows.reduce(
        (sum, r) => sum + money(String(r.allocated_transport_amount)),
        0n
      );

      const advanceRows = await db.ShopAdvances.findAll({
        where: {
          shop_id: shopId,
          purchase_order_id: order.id,
          status: { [db.Sequelize.Op.in]: ['VERIFIED', 'PARTIALLY_PAID'] }
        },
        attributes: ['required_advance_amount', 'verified_paid_amount'],
        transaction
      });
      const verifiedAdvance = advanceRows.reduce((sum, r) => {
        const paid = money(String(r.verified_paid_amount));
        const capped = r.required_advance_amount != null
          ? (paid < money(String(r.required_advance_amount)) ? paid : money(String(r.required_advance_amount)))
          : paid;
        return sum + capped;
      }, 0n);

      let liability = await db.ShopPOLiabilities.findOne({
        where: { shop_id: shopId, purchase_order_id: order.id },
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      const otherCharges = liability ? money(String(liability.other_charges)) : 0n;
      const totalPaid = liability ? money(String(liability.total_paid_amount)) : 0n;
      const totalLiability = goodsTotal + transportTotal + otherCharges;
      const outstanding = totalLiability - verifiedAdvance - totalPaid;
      const status = outstanding <= 0n ? 'SETTLED' : totalPaid > 0n ? 'PARTIALLY_PAID' : 'OPEN';

      const payload = {
        allocated_goods_value: format(goodsTotal, 2),
        allocated_transport_amount: format(transportTotal, 2),
        other_charges: format(otherCharges, 2),
        total_liability: format(totalLiability, 2),
        verified_advance_amount: format(verifiedAdvance, 2),
        total_paid_amount: format(totalPaid, 2),
        outstanding_amount: format(outstanding > 0n ? outstanding : 0n, 2),
        status,
        last_calculated_at: now,
        updated_at: now
      };

      if (liability) {
        await liability.update(payload, { transaction });
      } else {
        liability = await db.ShopPOLiabilities.create({
          shop_id: shopId,
          purchase_order_id: order.id,
          ...payload,
          created_at: now
        }, { transaction });
      }

      await db.AuditLogs.create({
        user_id: actorId,
        action: 'SHOP_PO_LIABILITY_CALCULATED',
        entity_type: 'shop_po_liability',
        entity_id: liability.id,
        new_values: JSON.stringify({ shop_id: shopId, purchase_order_id: String(order.id), ...payload })
      }, { transaction });

      results.push(liability);
    }

    return results;
  });
}

module.exports = { calculateShopLiabilitiesForOrder };
