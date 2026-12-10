// Comparison is decision support only. Values are never written back to the API.
const decimal = (value, scale) => {
  const match = String(value ?? '').match(/^(\d+)(?:\.(\d+))?$/)
  if (!match || (match[2] || '').length > scale) return null
  return BigInt(match[1]) * (10n ** BigInt(scale)) + BigInt((match[2] || '').padEnd(scale, '0') || '0')
}
export const formatMoney = (cents, currency) => cents == null ? 'Unavailable' : `${currency} ${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`

export function compareQuotations(detail, quotations) {
  const products = detail?.items || []
  // One current offer per invitation; drafts and superseded revisions are not comparable.
  const current = new Map()
  for (const quote of quotations || []) {
    if (!['SUBMITTED', 'ACCEPTED'].includes(String(quote.status).toUpperCase())) continue
    const key = String(quote.invitation_id ?? quote.invitation?.id ?? quote.id)
    const previous = current.get(key)
    if (!previous || Number(quote.revision_number || 0) > Number(previous.revision_number || 0)) current.set(key, quote)
  }
  const suppliers = [...current.values()].map(quote => {
    const items = quote.items || []
    const currencies = [...new Set(items.map(item => item.currency_code).filter(Boolean))]
    let total = 0n
    let complete = items.length === products.length && products.length > 0 && currencies.length === 1
    const lines = new Map()
    for (const item of items) {
      const key = String(item.rfq_item_id)
      const rfqItem = products.find(product => String(product.id) === key)
      const qty = decimal(item.offered_quantity, 3)
      const required = decimal(rfqItem?.requested_quantity, 3)
      const price = decimal(item.unit_price, 2)
      if (lines.has(key) || !rfqItem || qty == null || price == null || required == null || required <= 0n || qty !== required || !item.currency_code) complete = false
      const lineTotal = qty != null && price != null ? (qty * price + 500n) / 1000n : null
      if (lineTotal == null) complete = false
      else total += lineTotal
      lines.set(key, { item, qty, required, price, lineTotal })
    }
    if (products.some(product => !lines.has(String(product.id)))) complete = false
    const currency = currencies.length === 1 ? currencies[0] : null
    const expired = Boolean(quote.valid_until && String(quote.valid_until).slice(0, 10) < new Date().toISOString().slice(0, 10))
    // The selection endpoint accepts unexpired SUBMITTED quotations with LKR lines.
    const eligible = complete && currency === 'LKR' && String(quote.status).toUpperCase() === 'SUBMITTED' && !expired
    return { quote, lines, currency, total: complete ? total : null, complete, eligible, expired }
  })
  return { products, suppliers }
}

export function comparableTotals(suppliers) {
  const eligible = suppliers.filter(s => s.eligible && s.total != null)
  const currencies = new Set(eligible.map(s => s.currency))
  if (!eligible.length || currencies.size !== 1) return { low: null, high: null, savings: null, percentage: null, currency: null }
  const values = eligible.map(s => s.total)
  const low = values.reduce((a, b) => a < b ? a : b)
  const high = values.reduce((a, b) => a > b ? a : b)
  return { low, high, savings: high - low, percentage: high > 0n ? Number((high - low) * 10000n / high) / 100 : 0, currency: eligible[0].currency }
}
