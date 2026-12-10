import { useMemo, useState } from 'react'
import { compareQuotations, comparableTotals, formatMoney } from './quotationComparison.js'
import './QuotationComparison.css'

const name = supplier => supplier.quote.invitation?.supplierOrganization?.organization_name || `Supplier ${supplier.quote.invitation?.supplier_organization_id ?? 'unavailable'}`
const value = x => x == null || x === '' ? 'Unavailable' : String(x)
const date = x => x ? String(x).slice(0, 10) : 'Unavailable'

export default function QuotationComparison({ detail, quotations, onRefresh, busy }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [selected, setSelected] = useState(null)
  const comparison = useMemo(() => compareQuotations(detail, quotations), [detail, quotations])
  const statuses = [...new Set(comparison.suppliers.map(s => s.quote.status))]
  const suppliers = comparison.suppliers.filter(s => status === 'ALL' || s.quote.status === status)
  const products = comparison.products.filter(p => String(p.product?.product_name || p.product_id || '').toLowerCase().includes(search.toLowerCase()))
  const summary = comparableTotals(suppliers)
  const delivery = s => {
    const days = [...s.lines.values()].map(l => l.item.estimated_delivery_days)
    return days.length && days.every(d => Number.isInteger(Number(d)) && Number(d) > 0) ? Math.max(...days.map(Number)) : null
  }
  const fastest = suppliers.map(delivery).filter(v => v != null).sort((a, b) => a - b)[0]
  return <section className="qc-dashboard" aria-label="Supplier quotation comparison">
    <header className="qc-header"><div><h2>Supplier Quotation Comparison</h2><p>Compare supplier offers and identify the best purchasing option.</p></div><button type="button" onClick={onRefresh} disabled={busy}>Refresh</button></header>
    <p className="qc-note">RFQ: {value(detail?.rfq_number)}. Use the RFQ selector above. Lowest price is decision support, not an automatic supplier selection. Only the latest submitted or accepted revision per invitation is shown.</p>
    <div className="qc-controls"><label>Product search<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products" /></label><label>Status filter<select value={status} onChange={e => setStatus(e.target.value)}><option value="ALL">All current statuses</option>{statuses.map(s => <option key={s} value={s}>{s}</option>)}</select></label></div>
    <div className="qc-cards">{[['Total Suppliers', suppliers.length], ['Total Products', comparison.products.length], ['Lowest Comparable Total Quotation', formatMoney(summary.low, summary.currency)], ['Potential Savings', formatMoney(summary.savings, summary.currency)], ['Cost Reduction Percentage', summary.percentage == null ? 'Unavailable' : `${summary.percentage.toFixed(2)}%`]].map(([label, result]) => <div className="qc-card" key={label}><span>{label}</span><strong>{result}</strong></div>)}</div>
    <p className="qc-note">Comparable totals require complete exact quantities, submitted status, unexpired validity and LKR. Missing, mixed-currency, partial or expired offers are excluded. No currency conversion is applied. Delivery shows the maximum item delivery days where all items provide them.</p>
    {!suppliers.length ? <p>No submitted or accepted supplier quotations available for this filter.</p> : <div className="qc-scroll"><table className="qc-table"><thead><tr><th>Product</th>{suppliers.map(s => <th key={s.quote.id}>{name(s)}<small>{value(s.quote.quotation_number)} · revision {value(s.quote.revision_number)}</small></th>)}</tr></thead><tbody>
      {products.map(product => {
        const valid = suppliers.filter(s => s.eligible).map(s => s.lines.get(String(product.id))).filter(l => l?.price != null && l.qty != null && l.required != null && l.required > 0n && l.qty >= l.required && l.item.currency_code)
        const currencySet = new Set(valid.map(l => l.item.currency_code))
        const lowest = valid.length && currencySet.size === 1 ? valid.reduce((a, l) => a < l.price ? a : l.price, valid[0].price) : null
        return <tr key={product.id}><th>{value(product.product?.product_name ?? product.product_id)}<small>Required: {value(product.requested_quantity)} {value(product.unit?.abbreviation ?? product.unit?.unit_code)}</small></th>{suppliers.map(s => { const l = s.lines.get(String(product.id)); if (!l) return <td key={s.quote.id}>Not Offered</td>; const coverage = l.qty != null && l.required > 0n ? Number(l.qty * 10000n / l.required) / 100 : null; const low = s.eligible && lowest != null && l.price === lowest && l.item.currency_code === valid[0].item.currency_code; return <td key={s.quote.id} className={low ? 'qc-low' : ''}><strong>{formatMoney(l.price, l.item.currency_code || '')} / unit</strong><small>Offered: {value(l.item.offered_quantity)} · {coverage == null ? 'Coverage unavailable' : `${coverage.toFixed(2)}% coverage`}</small><small>{coverage == null ? '' : coverage < 100 ? 'Partial coverage' : 'Full coverage'}{low ? ' · Lowest comparable price' : ''}</small></td> })}</tr>
      })}
      {!products.length && <tr><td colSpan={suppliers.length + 1}>No products match your search.</td></tr>}
      <tr><th>Total quotation</th>{suppliers.map(s => <td key={s.quote.id} className={s.eligible && summary.low != null && s.total === summary.low && s.currency === summary.currency ? 'qc-low' : ''}>{s.complete ? `${formatMoney(s.total, s.currency)}${s.eligible ? '' : ' · Not eligible for comparison'}` : 'Not comparable (incomplete or mixed currency)'}</td>)}</tr>
      <tr><th>Delivery days</th>{suppliers.map(s => <td key={s.quote.id}>{delivery(s) == null ? 'Unavailable' : `${delivery(s)} days${delivery(s) === fastest ? ' · Fastest' : ''}`}</td>)}</tr>
      <tr><th>Valid until</th>{suppliers.map(s => <td key={s.quote.id}>{date(s.quote.valid_until)}</td>)}</tr>
      <tr><th>Quotation status</th>{suppliers.map(s => <td key={s.quote.id}>{value(s.quote.status)}</td>)}</tr>
      <tr><th>Details</th>{suppliers.map(s => <td key={s.quote.id}><button type="button" onClick={() => setSelected(s)}>View Details</button></td>)}</tr>
    </tbody></table></div>}
    {selected && <div className="qc-overlay" onClick={() => setSelected(null)}><div role="dialog" aria-modal="true" aria-labelledby="qc-dialog-title" className="qc-dialog" onClick={e => e.stopPropagation()}><header><h3 id="qc-dialog-title">Quotation details</h3><button type="button" onClick={() => setSelected(null)} aria-label="Close quotation details">Close</button></header><p>Quotation ID: {value(selected.quote.id)} · {value(selected.quote.quotation_number)} · {name(selected)}</p><p>Status: {value(selected.quote.status)} · Revision: {value(selected.quote.revision_number)} · Valid until: {date(selected.quote.valid_until)}</p><p>Submitted: {value(selected.quote.submitted_at)} · Supplier ID: {value(selected.quote.invitation?.supplier_organization_id)}</p>{comparison.products.map(product => { const line = selected.lines.get(String(product.id)); return <div className="qc-detail" key={product.id}><strong>{value(product.product?.product_name ?? product.product_id)}</strong><p>Requested: {value(product.requested_quantity)} {value(product.unit?.abbreviation ?? product.unit?.unit_code)} · Offered: {value(line?.item.offered_quantity)} · Unit price: {line ? formatMoney(line.price, line.item.currency_code || '') : 'Unavailable'}</p><p>Line total: {line ? formatMoney(line.lineTotal, line.item.currency_code || '') : 'Unavailable'} · Currency: {value(line?.item.currency_code)} · Delivery days: {value(line?.item.estimated_delivery_days)} · Remarks: {value(line?.item.remarks)}</p></div> })}</div></div>}
  </section>
}
