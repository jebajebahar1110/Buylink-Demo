const chartSettings = {
  '/purchasing-analytics': {
    title: 'Purchase Value by Cycle',
    labelKey: 'cycleName',
    valueKey: 'purchaseValue',
    unit: 'LKR',
  },
  '/demand-analysis': {
    title: 'Requested Quantity by Product',
    labelKey: 'productName',
    valueKey: 'requestedQuantity',
    unit: '',
    requiresUnit: true,
  },
  '/supplier-performance': {
    title: 'Completed Orders by Supplier',
    labelKey: 'supplierName',
    valueKey: 'completedOrders',
    unit: 'orders',
  },
  '/savings': {
    title: 'Savings by Product',
    labelKey: 'productName',
    valueKey: 'savingsAmount',
    unit: 'LKR',
  },
}

function AnalyticsChart({
  path,
  records = [],
  loading = false,
  loadError = '',
}) {
  const config = chartSettings[path]

  if (!config) return null

  const chartRecords = records.filter(item => {
    const value = item[config.valueKey]

    return (
      value != null &&
      String(value).trim() !== '' &&
      Number.isFinite(Number(value)) &&
      Boolean(item[config.labelKey])
    )
  })

  const units = new Set(
    chartRecords.map(item => item.unit).filter(Boolean)
  )

  const comparableUnits =
    !config.requiresUnit ||
    (
      units.size === 1 &&
      chartRecords.every(item => Boolean(item.unit))
    )

  const rows = comparableUnits
    ? chartRecords
        .map((item, index) => ({
          id: `${item.id ?? 'record'}-${index}`,
          label: item[config.labelKey],
          value: Number(item[config.valueKey]),
        }))
        .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
        .slice(0, 10)
    : []

  const maximum = Math.max(
    1,
    ...rows.map(item => Math.abs(item.value))
  )

  const unit = config.requiresUnit
    ? [...units][0] || ''
    : config.unit

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>{config.title}</h2>
          <p>Up to 10 loaded records by magnitude.</p>
        </div>
      </div>

      {loading || loadError || !rows.length ? (
        <div className="analytics-chart-empty">

          <div className="chart-empty-symbol">
            <span />
            <span />
            <span />
            <span />
          </div>

          <strong>
            {loading
              ? 'Loading analytics...'
              : 'Chart data unavailable'}
          </strong>

          <p>
            {!comparableUnits
              ? 'Quantity records require a common unit for comparison.'
              : 'Charts will appear when verified records are available.'}
          </p>
        </div>
      ) : (
        <div className="analytics-bar-chart">

          {rows.map(item => (
            <div className="analytics-bar-row" key={item.id}>

              <div className="analytics-bar-label">
                <strong>{item.label}</strong>

                <span>
                  {item.value.toLocaleString('en-LK')}
                  {unit ? ` ${unit}` : ''}
                </span>
              </div>

              <div className="analytics-bar-track">
                <div
                  className={
                    item.value < 0
                      ? 'analytics-bar-fill negative'
                      : 'analytics-bar-fill'
                  }
                  style={{
                    width: `${Math.abs(item.value) / maximum * 100}%`,
                  }}
                />
              </div>

            </div>
          ))}

        </div>
      )}

    </section>
  )
}

export default AnalyticsChart
