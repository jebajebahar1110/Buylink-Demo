// Pure quotation validation and calculation helpers.
export function createQuotationDraft(products = []) {
  return {
    prices: {},
    offeredQuantities: Object.fromEntries(products.map(item => [item.id, String(item.quantity ?? '')])),
    deliveryDays: {},
    itemRemarks: {},
    validUntil: '',
  };
}

function numberFromInput(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return NaN;
  if (String(value).trim() === '') return NaN;
  return Number(value);
}

function fixedBigInt(value, scale, maxWholeDigits) {
  const text = String(value ?? '').trim();
  const match = new RegExp(`^(\\d{1,${maxWholeDigits}})(?:\\.(\\d{1,${scale}}))?$`).exec(text);
  if (!match) return null;
  return BigInt(match[1] + (match[2] || '').padEnd(scale, '0'));
}

export function quotationLineCents(quantityValue, priceValue) {
  const qty = fixedBigInt(quantityValue, 3, 9);
  const cents = fixedBigInt(priceValue, 2, 13);
  if (qty === null || cents === null || qty <= 0n) return null;
  return (qty * cents + 500n) / 1000n;
}

export function roundQuotationLineAmount(quantityValue, priceValue) {
  const cents = quotationLineCents(quantityValue, priceValue);
  if (cents !== null) return Number(cents) / 100;
  const quantity = numberFromInput(quantityValue);
  const price = numberFromInput(priceValue);
  const total = quantity * price;
  if (!Number.isFinite(total) || quantity <= 0 || price < 0) return 0;
  return Math.round(total * 100) / 100;
}

export function sumRoundedQuotationTotals(lines) {
  let centsSum = 0n;
  for (const line of lines || []) {
    const cents = quotationLineCents(line.offered_quantity ?? line.quantity, line.unit_price ?? line.unitPrice);
    if (cents === null) {
      return (lines || []).reduce(
        (sum, entry) => sum + roundQuotationLineAmount(entry.offered_quantity ?? entry.quantity, entry.unit_price ?? entry.unitPrice),
        0
      );
    }
    centsSum += cents;
  }
  return Number(centsSum) / 100;
}

export function previewQuotationItems(products, draft) {
  if (!Array.isArray(products) || products.length === 0) throw new Error('No RFQ items.');
  const items = products.map(item => {
    const quantity = numberFromInput(draft.offeredQuantities[item.id]);
    const requested = numberFromInput(item.quantity);
    const price = numberFromInput(draft.prices[item.id]);
    const rawDays = draft.deliveryDays[item.id] ?? '';
    const days = rawDays === '' ? null : numberFromInput(rawDays);
    const remarks = draft.itemRemarks[item.id] ?? '';
    if (!Number.isFinite(quantity) || !Number.isFinite(requested) || quantity <= 0 || quantity > requested) {
      throw new Error('Offered quantity must be positive and no greater than requested quantity.');
    }
    if (!Number.isFinite(price) || price < 0) throw new Error('Invalid price.');
    if (days !== null && (!Number.isSafeInteger(days) || days <= 0 || days > 4294967295)) throw new Error('Invalid estimated delivery days.');
    if (typeof remarks !== 'string' || !Number.isFinite(quantity * price)) throw new Error('Invalid quotation item.');
    return {
      rfq_item_id: item.id,
      offered_quantity: quantity,
      unit_price: price,
      estimated_delivery_days: days,
      ...(remarks === '' ? {} : { remarks }),
    };
  });
  if (!Number.isFinite(sumRoundedQuotationTotals(items))) throw new Error('Invalid quotation total.');
  return items;
}

export function quotationLineTotal(draft, itemId) {
  return roundQuotationLineAmount(draft.offeredQuantities[itemId], draft.prices[itemId]);
}
