import { useEffect, useState } from 'react'
import { getNextCycleDemand } from '../../services/api/purchasingApi'

const labels = {
  PENDING: 'Pending',
  SCHEDULED: 'Scheduled',
  CYCLE_OPENED: 'Cycle opened',
  SUBMITTED: 'Submitted',
  CYCLE_CLOSED: 'Cycle closed',
}

export default function NextCycleDemand({ refreshSignal }) {
  const [result, setResult] = useState(null)
  const loading = result?.refreshSignal !== refreshSignal
  const rows = loading ? [] : result?.rows ?? []
  const error = loading ? '' : result?.error

  useEffect(() => {
    let active = true
    getNextCycleDemand().then(rows => {
      if (active) setResult({ refreshSignal, rows })
    }).catch(failure => {
      if (active) setResult({ refreshSignal, error: failure.message || 'Could not load next-cycle demand.' })
    })
    return () => { active = false }
  }, [refreshSignal])

  const totals = new Map()
  for (const row of rows.filter(row => row.status === 'PENDING')) {
    for (const item of row.items) {
      const key = `${row.area_id}:${item.product_id}`
      const total = totals.get(key) ?? { area: row.area_name, name: item.product_name, quantity: 0 }
      total.quantity += Math.round(Number(item.requested_quantity) * 1000)
      totals.set(key, total)
    }
  }

  return (
    <section className="management-card">
      <h2>Next-cycle demand</h2>
      {loading && <p role="status">Loading next-cycle demand…</p>}
      {error && <p role="alert">{error} Use Refresh Records to try again.</p>}
      {!loading && !error && (rows.length ? (
        <>
          {totals.size > 0 && (
            <>
              <h3>Pending totals by area and product</h3>
              <ul>{[...totals].map(([key, total]) => (
                <li key={key}>{total.area} · {total.name} · {total.quantity / 1000}</li>
              ))}</ul>
            </>
          )}
          <h3>Demand by shop</h3>
          <table>
            <thead><tr><th scope="col">Area</th><th scope="col">Shop</th><th scope="col">Products and quantities</th><th scope="col">Status</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.id}>
                <td>{row.area_name}</td>
                <td>{row.shop_name}</td>
                <td><ul>{row.items.map(item => (
                  <li key={item.product_id}>{item.product_name} × {item.requested_quantity}</li>
                ))}</ul></td>
                <td>{labels[row.status]}{row.purchasing_cycle_id && ` · Cycle #${row.purchasing_cycle_id}`}</td>
              </tr>
            ))}</tbody>
          </table>
        </>
      ) : <p>No shops have requested the next cycle.</p>)}
    </section>
  )
}
