import { Link } from 'react-router-dom'
import { roles, getModules } from '../../utils/access'

const dashboardConfig = {
  purchasing: {
    title: 'Purchasing Dashboard',
    description: 'Manage cooperative purchasing operations from one workspace.',
    metrics: [
      ['Active Purchasing Cycles', 'cycles', '/cycles', '◷'],
      ['Purchase Requests', 'requests', '/requests', '▤'],
      ['Active RFQs', 'rfqs', '/rfq', '◇'],
      ['Purchase Orders', 'orders', '/orders', '▣'],
    ],
  },

  finance: {
    title: 'Finance Dashboard',
    description: 'Monitor association payments and financial obligations.',
    metrics: [
      ['Shop Advances', 'shopAdvances', '/shop-advances', 'Rs'],
      ['Supplier Advances', 'supplierAdvances', '/supplier-advances', 'Rs'],
      ['Pending Invoices', 'pendingInvoices', '/invoices', '▤'],
      ['Supplier Balances', 'supplierBalances', '/payments', 'Rs'],
    ],
  },

  committee: {
    title: 'Executive Dashboard',
    description: 'Review association performance and purchasing intelligence.',
    metrics: [
      ['Total Purchasing Value', 'purchaseValue', '/purchasing-analytics', 'Rs'],
      ['Total Savings', 'savings', '/savings', '↗'],
      ['Active Suppliers', 'suppliers', '/supplier-performance', '♙'],
      ['Purchase Orders', 'orders', '/orders', '▣'],
    ],
  },
}

function RoleDashboard({
  role,
  user,
  basePath = '',
  summary = null,
  activities = [],
}) {
  const activeRole = role || user?.role
  const config = dashboardConfig[activeRole]

  if (!config) {
    return (
      <section className="management-card">
        Dashboard configuration is unavailable.
      </section>
    )
  }

  const modules = getModules(activeRole).filter(
    item =>
      item.path !== '/dashboard' &&
      item.path !== '/profile'
  )

  const moneyKeys = [
    'shopAdvances',
    'supplierAdvances',
    'supplierBalances',
    'purchaseValue',
    'savings',
  ]

  function formatMetric(key) {
    const value = summary?.[key]

    if (value == null || value === '') return '—'

    const number = Number(value)

    if (!Number.isFinite(number)) return '—'

    return moneyKeys.includes(key)
      ? new Intl.NumberFormat('en-LK', {
          style: 'currency',
          currency: 'LKR',
        }).format(number)
      : number.toLocaleString('en-LK')
  }

  return (
    <div className="bl-dashboard">

      <section className="bl-welcome">
        <div>
          <span className="bl-welcome-role">
            {roles[activeRole]}
          </span>

          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>

        <div className="bl-welcome-brand" aria-hidden="true">
          B
        </div>
      </section>

      <section className="bl-dashboard-section">
        <div className="bl-section-heading">
          <h2>Workspace Overview</h2>
          <p>Key information for your assigned role</p>
        </div>

        <div className="bl-metrics-grid">
          {config.metrics.map(([label, key, path, icon]) => (
            <Link
              className="bl-metric-card"
              key={key}
              to={`${basePath}${path}`}
            >
              <div className="bl-metric-heading">
                <span>{label}</span>
                <span className="bl-metric-icon">{icon}</span>
              </div>

              <strong>{formatMetric(key)}</strong>

              <small>
                {summary?.[key] == null
                  ? 'Data unavailable'
                  : 'Association records'}
              </small>
            </Link>
          ))}
        </div>
      </section>

      <section className="management-card bl-quick-section">
        <div className="bl-section-heading">
          <h2>Quick Access</h2>
          <p>Open your authorised workspace modules</p>
        </div>

        <div className="bl-quick-grid">
          {modules.map(item => (
            <Link
              className="bl-quick-link"
              to={`${basePath}${item.path}`}
              key={item.path}
            >
              <span className="bl-quick-icon" aria-hidden="true">
                {item.icon || '◇'}
              </span>

              <span className="bl-quick-label">
                {item.title}
              </span>

              <span className="bl-quick-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="management-card">
        <div className="bl-section-heading">
          <h2>Recent Activities</h2>
          <p>Latest authorised association activities</p>
        </div>

        {activities.length > 0 ? (
          <div className="bl-activity-list">
            {activities.map((item, index) => (
              <div
                className="bl-activity-row"
                key={item.id ?? index}
              >
                <span>{item.description}</span>
                <small>{item.timestamp}</small>
              </div>
            ))}
          </div>
        ) : (
          <div className="bl-empty-state">
            <span className="bl-empty-icon">◷</span>
            <strong>No activity data available</strong>
            <p>
              Recent activities will appear when
              association records are connected.
            </p>
          </div>
        )}
      </section>

    </div>
  )
}

export default RoleDashboard
