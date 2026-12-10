import { OperationTable } from '../purchasing/PurchasingWorkspace'
import { analyticsModules } from './analyticsModules'
import AnalyticsChart from './AnalyticsChart'

function formatMetric(value, type) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value))
  ) {
    return 'Not available'
  }

  const number = Number(value)

  if (type === 'currency') {
    return new Intl.NumberFormat('en-LK', {
      style: 'currency',
      currency: 'LKR',
    }).format(number)
  }

  if (type === 'percent') {
    return `${number.toLocaleString('en-LK', {
      maximumFractionDigits: 2,
    })}%`
  }

  return number.toLocaleString('en-LK')
}

function AnalyticsWorkspace({
  path,
  records = [],
  summary = null,
  loading = false,
  loadError = '',
  onRefresh,
  refreshSignal = 0,
}) {
  const config = analyticsModules[path]

  if (!config) {
    return (
      <div className="management-card">
        Analytics module unavailable.
      </div>
    )
  }

  return (
    <div className="analytics-workspace">

      <div className="governance-banner">
        <div>
          <strong>Governance and Monitoring</strong>
          <p>
            Review verified association records and
            performance information.
          </p>
        </div>

        <span className="operation-status">
          Read Only
        </span>
      </div>

      {config.metrics.length > 0 && (
        <div className="analytics-summary-grid">
          {config.metrics.map(([key, label, type]) => (
            <section
              className="finance-summary-card"
              key={key}
            >
              <span className="finance-summary-label">
                {label}
              </span>

              <strong className="finance-summary-value">
                {loading
                  ? 'Loading...'
                  : formatMetric(summary?.[key], type)}
              </strong>

              <small>Verified association data</small>
            </section>
          ))}
        </div>
      )}

      <AnalyticsChart
        path={path}
        records={records}
        loading={loading}
        loadError={loadError}
      />

      <OperationTable
        key={path}
        config={config}
        records={records}
        loading={loading}
        loadError={loadError}
        canManage={false}
        onRefresh={onRefresh}
        refreshSignal={refreshSignal}
      />

      {path === '/savings' && (
        <div className="finance-security-note">
          Savings are based on the approved reference
          price methodology. No estimated or invented
          savings are displayed.
        </div>
      )}

      {path === '/audit' && (
        <div className="finance-security-note">
          Audit records cannot be edited or deleted
          through this workspace.
        </div>
      )}

    </div>
  )
}

export default AnalyticsWorkspace

