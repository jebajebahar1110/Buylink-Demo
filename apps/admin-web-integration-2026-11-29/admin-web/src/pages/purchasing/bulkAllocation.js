// Quantities are thousandths, matching the backend's decimal(12,3) contract.
export function quantityMilli(value) {
  const raw = String(value ?? '').trim()
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(raw)) return null
  const [whole, fraction = ''] = raw.split('.')
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'))
}

export function formatMilli(value) {
  const n = BigInt(value)
  return `${n / 1000n}.${String(n % 1000n).padStart(3, '0')}`
}

export function allocationPlan(order, runs, quantities = {}) {
  const items = order?.items || []
  const existingSources = new Set(items.flatMap(item => (item.allocations || [])
    .map(row => String(row.consolidation_allocation_id))))
  const sourceIds = new Set()
  const errors = []
  const rows = []
  const products = items.map(item => {
    const ordered = quantityMilli(item.ordered_quantity)
    const active = (item.allocations || []).filter(a => a.status === 'ACTIVE')
    let allocated = 0n
    for (const a of active) {
      const value = quantityMilli(a.allocated_quantity)
      if (value === null) errors.push(`Invalid existing allocation for product ${item.product_id}.`)
      else allocated += value
    }
    if (ordered === null || allocated > ordered) errors.push(`Invalid order balance for product ${item.product_id}.`)
    const remaining = ordered === null || allocated > ordered ? 0n : ordered - allocated
    const matches = runs.filter(r => r.status === 'COMPLETED').flatMap(r => r.items || [])
      .filter(ci => String(ci.id) === String(item.rfqItem?.consolidation_item_id))
    if (matches.length !== 1 || String(matches[0]?.product_id) !== String(item.product_id)) {
      errors.push(`Consolidation product mapping unavailable or invalid for product ${item.product_id}.`)
    }
    const candidates = matches.length === 1 && String(matches[0].product_id) === String(item.product_id)
      ? (matches[0].allocations || []).filter(a => a.allocation_status === 'ELIGIBLE' && quantityMilli(a.eligible_quantity) > 0n)
      : []
    let proposed = 0n
    for (const source of candidates) {
      const key = String(source.id)
      if (sourceIds.has(key)) errors.push(`Duplicate consolidation allocation ${key}.`)
      sourceIds.add(key)
      if (!source.shop_id) { errors.push(`Missing shop for consolidation allocation ${key}.`); continue }
      const eligible = quantityMilli(source.eligible_quantity)
      const linked = existingSources.has(key) || source.linked_to_purchase_order === true
      const unavailable = linked || source.linked_to_purchase_order !== false
      const raw = unavailable ? '0' : (quantities[key] ?? String(source.eligible_quantity))
      const qty = quantityMilli(raw)
      if (qty === null) errors.push(`Invalid quantity for allocation ${key}; use up to 3 decimal places.`)
      else if (qty > eligible) errors.push(`Proposed quantity exceeds eligible quantity for allocation ${key}.`)
      if (qty !== null) proposed += qty
      rows.push({ key, poItemId: item.id, sourceId: source.id, shopId: source.shop_id,
        shopName: source.shop?.shop_name || `Shop #${source.shop_id}`, productId: item.product_id,
        productName: item.product?.product_name || `Product #${item.product_id}`,
        eligible, raw, qty, linked, unavailable })
    }
    if (proposed > remaining) errors.push(`Proposed quantity exceeds remaining order quantity for product ${item.product_id}.`)
    return { id: item.id, productId: item.product_id, name: item.product?.product_name || `Product #${item.product_id}`,
      ordered: ordered ?? 0n, allocated, remaining, proposed, hasCandidates: candidates.length > 0 }
  })
  const selected = rows.filter(row => !row.unavailable && row.qty !== null && row.qty > 0n)
  if (!selected.length) errors.push('Enter at least one positive allocation.')
  return { products, rows, selected, errors }
}
