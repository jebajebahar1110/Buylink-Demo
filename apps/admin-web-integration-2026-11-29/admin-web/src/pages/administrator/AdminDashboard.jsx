
function AdminDashboard({
  dashboard = null,
  association = null,
}) {
  const statistics = [
    {
      title: 'Registered Shops',
      value: dashboard?.shops?.total ?? '—',
      icon: '▣',
      description: 'Registered shop records',
    },
    {
      title: 'Active Shops',
      value: dashboard?.shops?.active ?? '—',
      icon: '✓',
      description: 'Active association shops',
    },
    {
      title: 'Registered Users',
      value: dashboard?.users?.total ?? '—',
      icon: '♙',
      description: 'Association user accounts',
    },
    {
      title: 'Registered Areas',
      value: dashboard?.areas?.total ?? '—',
      icon: '◎',
      description: 'Association operational areas',
    },
  ]

  return (
    <div className="admin-dashboard">

      <section className="welcome-section">
        <div>
          <span className="welcome-label">
            ADMINISTRATION OVERVIEW
          </span>

          <h1>Welcome to BuyLink!</h1>

          <p>
            Manage your cooperative retail purchasing
            platform from one place.
          </p>
        </div>

        <div className="welcome-decoration">B</div>
      </section>

      <section className="statistics-section">
        <div className="section-heading">
          <div>
            <h2>Association Overview</h2>
            <p>Summary of your association information</p>
          </div>
        </div>

        <div className="statistics-grid">
          {statistics.map((item) => (
            <div className="stat-card" key={item.title}>
              <div className="stat-card-top">
                <span>{item.title}</span>
                <div className="stat-icon">
                  {item.icon}
                </div>
              </div>

              <h3>{item.value}</h3>
              <p>{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="dashboard-bottom-grid">

        <div className="dashboard-panel association-panel">
          <div className="panel-heading">
            <div>
              <h2>Association Overview</h2>
              <p>Association information</p>
            </div>

            <span className="panel-icon">▣</span>
          </div>

          <div className="association-details">

            <div className="detail-row">
              <span>Association Name</span>
              <strong>
                {association?.name || 'Not available'}
              </strong>
            </div>

            <div className="detail-row">
              <span>Registration Number</span>
              <strong>
                {association?.registrationNumber ||
                  'Not available'}
              </strong>
            </div>

            <div className="detail-row">
              <span>Association Status</span>
              <strong>
                {association?.status || 'Not available'}
              </strong>
            </div>

          </div>
        </div>

        <div className="dashboard-panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent Activities</h2>
              <p>Latest association activities</p>
            </div>

            <span className="panel-icon">◷</span>
          </div>

          <div className="empty-activity">
            <div className="empty-icon">◷</div>

            <h3>Activity data unavailable</h3>

            <p>
              Recent activity data is not currently
              provided by the backend.
            </p>
          </div>
        </div>

      </section>
    </div>
  )
}

export default AdminDashboard
