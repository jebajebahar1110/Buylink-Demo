import { useState } from 'react'
import { allocationPlan, formatMilli } from './bulkAllocation'

export function AllocationModes({ order, runs, onSubmit, busy, children }) {
  const [mode, setMode] = useState('bulk')
  return <section aria-label="Allocation mode">
    <div role="group" aria-label="Allocation mode">
      <button type="button" aria-pressed={mode === 'bulk'} onClick={() => setMode('bulk')}>Bulk Allocation</button>
      <button type="button" aria-pressed={mode === 'manual'} onClick={() => setMode('manual')}>Manual Allocation</button>
    </div>
    {mode === 'bulk' ? <BulkShopAllocation order={order} runs={runs} onSubmit={onSubmit} busy={busy} /> : children}
  </section>
}

export default function BulkShopAllocation({ order, runs, onSubmit, busy }) {
  const [quantities, setQuantities] = useState({})
  const [preview, setPreview] = useState(false)
  const plan = allocationPlan(order, runs, quantities)
  const shops = [...new Map(plan.rows.map(row => [String(row.shopId), row.shopName])).entries()]
  const update = (key, value) => { setQuantities(current => ({ ...current, [key]: value })); setPreview(false) }
  return <section className="management-card" aria-label="Bulk shop allocation">
    <h2>Bulk Shop Allocation</h2>
    <p>Order {order.po_number || `#${order.id}`} · {order.status} · {plan.products.length} products · {plan.selected.length} proposed rows</p>
    <p>Ordered {formatMilli(plan.products.reduce((n, p) => n + p.ordered, 0n))} · Already allocated {formatMilli(plan.products.reduce((n, p) => n + p.allocated, 0n))} · Remaining {formatMilli(plan.products.reduce((n, p) => n + p.remaining, 0n))}</p>
    <p>Totals across products may use different units; product balances below are authoritative.</p>
    {plan.errors.length > 0 ? <div role="alert"><strong>Validation required</strong><ul>{plan.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div> : <p role="status">Ready to preview</p>}
    <div style={{ overflowX: 'auto' }}><table>
      <thead><tr><th scope="col">Product</th>{shops.map(([id, name]) => <th key={id} scope="col">{name}</th>)}<th scope="col">PO balance</th></tr></thead>
      <tbody>{plan.products.map(product => <tr key={product.id}>
        <th scope="row">{product.name}{!product.hasCandidates && <div>No eligible shop allocations</div>}</th>
        {shops.map(([shopId]) => <td key={shopId}>{plan.rows.filter(row => String(row.poItemId) === String(product.id) && String(row.shopId) === shopId).map(row => <div key={row.key}>
          <label>Source #{row.sourceId} · Eligible {formatMilli(row.eligible)}{row.linked ? ' · Already linked' : row.unavailable ? ' · Availability unknown' : ''}
            <input aria-label={`${product.name}, ${row.shopName}, source ${row.sourceId}`} type="text" inputMode="decimal" value={row.raw} disabled={row.unavailable || busy} onChange={e => update(row.key, e.target.value)} />
          </label></div>)}</td>)}
        <td>Ordered {formatMilli(product.ordered)}<br />Allocated {formatMilli(product.allocated)}<br />Remaining {formatMilli(product.remaining)}<br />Proposed {formatMilli(product.proposed)}</td>
      </tr>)}</tbody>
    </table></div>
    <button type="button" disabled={busy || plan.errors.length > 0} onClick={() => setPreview(true)}>Preview Bulk Allocation</button>
    {preview && plan.errors.length === 0 && <div role="region" aria-label="Bulk allocation preview">
      <h3>Review proposed allocations</h3>
      <ul>{plan.selected.map(row => <li key={row.key}>{row.productName} → {row.shopName}: {formatMilli(row.qty)} (source #{row.sourceId})</li>)}</ul>
      <h4>Product totals and remaining</h4><ul>{plan.products.map(p => <li key={p.id}>{p.name}: proposed {formatMilli(p.proposed)}; remaining after save {formatMilli(p.remaining - p.proposed)}</li>)}</ul>
      <h4>Shop totals</h4><ul>{shops.map(([id, name]) => <li key={id}>{name}: {formatMilli(plan.selected.filter(r => String(r.shopId) === id).reduce((n, r) => n + r.qty, 0n))} (across products; units may differ)</li>)}</ul>
      <p>Saving submits all displayed rows together. The server revalidates balances and concurrent changes.</p>
      <button type="button" disabled={busy} onClick={() => onSubmit(plan.selected.map(row => ({ poItemId: row.poItemId, consolidationAllocationId: row.sourceId, allocatedQuantity: row.raw })))}>Confirm Bulk Allocation</button>
      <button type="button" disabled={busy} onClick={() => setPreview(false)}>Back to edit</button>
    </div>}
  </section>
}
