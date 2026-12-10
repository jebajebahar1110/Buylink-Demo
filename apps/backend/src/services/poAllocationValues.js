'use strict';

const fixed = require('./financeValues');

function manualReview() {
  fixed.fail('Allocation cannot be reconciled to the PO line. Manual review is required.', 409);
}

function compareIds(a, b) {
  const left = BigInt(a);
  const right = BigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function apportionLine(line, allocations) {
  const ordered = fixed.quantity(String(line.ordered_quantity));
  const price = fixed.money(String(line.unit_price));
  const lineCents = fixed.money(String(line.line_total));
  if (ordered === 0n || lineCents !== (ordered * price + 500n) / 1000n) manualReview();

  let quantity = 0n;
  let floors = 0n;
  const keys = new Set();
  const shares = allocations.map(row => {
    const key = fixed.recordId(row.consolidation_allocation_id);
    const shop = fixed.recordId(row.shop_id);
    const qty = fixed.quantity(String(row.allocated_quantity));
    if (keys.has(key) || qty === 0n) manualReview();
    keys.add(key);
    const exact = qty * price;
    const cents = exact / 1000n;
    floors += cents;
    quantity += qty;
    return { row, key, shop, cents, remainder: exact % 1000n };
  });
  if (quantity > ordered) fixed.fail('Shop allocations cannot exceed the purchase-order quantity.', 409);

  const target = (quantity * price + 500n) / 1000n;
  let residual = target - floors;
  const ranked = shares.filter(share => share.remainder !== 0n).sort((a, b) =>
    (a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : 0) ||
    compareIds(a.shop, b.shop) || compareIds(a.key, b.key)
  );
  if (target > lineCents || residual < 0n || residual > BigInt(ranked.length)) manualReview();
  for (const share of ranked) {
    if (residual === 0n) break;
    share.cents++;
    residual--;
  }

  return {
    amounts: shares.map(({ row, cents }) => ({ row, amount: fixed.format(cents, 2) })),
    balance: {
      po_item_id: String(line.id),
      allocated_quantity: fixed.format(quantity, 3),
      allocated_goods_value: fixed.format(target, 2),
      unallocated_quantity: fixed.format(ordered - quantity, 3),
      unallocated_goods_value: fixed.format(lineCents - target, 2)
    }
  };
}

module.exports = { apportionLine };
