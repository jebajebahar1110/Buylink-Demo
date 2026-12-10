import { useState } from 'react'

function toCents(value) {
  if (value == null || value === '') return null

  const text = String(value).trim()

  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null
  }

  const [whole, fraction = ''] = text.split('.')

  const cents =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'))

  return Number.isSafeInteger(cents) ? cents : null
}

function formatMoney(cents) {
  if (cents == null) return 'Not available'

  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
  }).format(cents / 100)
}

export function FinancialReconciliation({
  records = [],
}) {
  const [selectedId, setSelectedId] = useState('')

  const selected = records.find(
    item => String(item.id) === selectedId
  )

  const verified = toCents(selected?.verifiedAmount)
  const paid = toCents(selected?.paidAmount)
  const recordedBalance = toCents(selected?.balanceAmount)

  const expectedBalance =
    verified != null && paid != null
      ? verified - paid
      : null

  const difference =
    expectedBalance != null && recordedBalance != null
      ? expectedBalance - recordedBalance
      : null

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>Financial Reconciliation</h2>
          <p>
            Compare verified amounts, total payments
            and recorded outstanding balances.
          </p>
        </div>
      </div>

      <div className="workflow-form">
        <div className="form-group">
          <label htmlFor="reconciliation-record">
            Supplier Payment Record
          </label>

          <select
            id="reconciliation-record"
            value={selectedId}
            onChange={event => setSelectedId(event.target.value)}
          >
            <option value="">Select Payment Record</option>

            {records.map(item => (
              <option key={item.id} value={item.id}>
                {item.supplierName || 'Supplier'} -
                {' '}{item.invoiceNumber || item.reference || item.id}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="operation-detail-grid">
        {[
          ['Verified Invoice Amount', verified],
          ['Total Payments Recorded', paid],
          ['Expected Balance', expectedBalance],
          ['Recorded Outstanding Balance', recordedBalance],
          ['Balance Difference', difference],
        ].map(([label, value]) => (
          <div className="operation-detail" key={label}>
            <span>{label}</span>
            <strong>{formatMoney(value)}</strong>
          </div>
        ))}
      </div>

      {difference != null && (
        <div className={
          difference === 0 && expectedBalance >= 0
            ? 'workflow-valid'
            : 'workflow-warning'
        }>
          {expectedBalance < 0
            ? 'Possible overpayment. Review required.'
            : difference === 0
              ? 'Displayed balances match'
              : 'Balance difference requires review'}
        </div>
      )}

      <div className="readonly-notice">
        This is a preliminary arithmetic comparison only.
        Total paid must include all applicable confirmed
        advances and payments. Final reconciliation,
        adjustments and payment eligibility require
        backend validation.
      </div>

    </section>
  )
}

function escapeCsv(value) {
  let text = value == null ? '' : String(value)

  // Prevent spreadsheet formula injection.
  if (
    typeof value === 'string' &&
    /^\s*[=+\-@]/.test(text)
  ) {
    text = "'" + text
  }

  if (/^[\t\r\n]/.test(text)) {
    text = "'" + text
  }

  return '"' + text.replace(/"/g, '""') + '"'
}

export function FinancialReportExport({
  records = [],
  columns = [],
  loading = false,
  loadError = '',
}) {
  function exportCsv() {
    if (!records.length || loading || loadError) return

    const header = columns.map(
      ([, label]) => escapeCsv(label)
    ).join(',')

    const rows = records.map(record =>
      columns.map(
        ([key]) => escapeCsv(record[key])
      ).join(',')
    )

    const csv = [header, ...rows].join('\r\n')

    const blob = new Blob(
      ['\uFEFF', csv],
      { type: 'text/csv;charset=utf-8;' }
    )

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'buylink-financial-report.csv'

    document.body.appendChild(link)
    link.click()
    link.remove()

    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>Export Financial Report</h2>
          <p>
            Download currently loaded and authorised
            financial report records in CSV format.
          </p>
        </div>

        <button
          className="primary-button"
          type="button"
          disabled={!records.length || loading || Boolean(loadError)}
          onClick={exportCsv}
        >
          Export CSV
        </button>
      </div>

      <span className="workflow-muted">
        {loadError
          ? 'Report data unavailable.'
          : loading
            ? 'Loading report records...'
            : `${records.length} loaded records available for export.`}
      </span>

    </section>
  )
}
