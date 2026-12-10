function LiveRolesPermissions({ records = [] }) {
  const permissions = Array.from(
    new Map(
      records.flatMap(role =>
        (role.permissions || []).map(permission => [
          permission.permission_code,
          permission,
        ])
      )
    ).values()
  ).sort((a, b) =>
    a.permission_code.localeCompare(b.permission_code)
  )

  return (
    <div className="management-page">
      <div className="management-heading">
        <div>
          <h1>Roles & Permissions</h1>
          <p>Permissions returned by the BuyLink backend.</p>
        </div>
      </div>

      <section className="management-card">
        <div className="role-summary-grid">
          {records.map(role => (
            <div className="role-summary-card" key={role.id}>
              <span>{role.role_code}</span>
              <h3>{role.role_name}</h3>
              <p>{role.permissions?.length || 0} permissions</p>
            </div>
          ))}
        </div>
      </section>

      <section className="management-card">
        <h2>Backend Permission Matrix</h2>

        {records.length === 0 ? (
          <p>No roles available.</p>
        ) : (
          <div className="table-wrapper" role="region" aria-label="Backend permission matrix" tabIndex={0}>
            <table className="management-table">
              <thead>
                <tr>
                  <th>Permission</th>
                  {records.map(role => (
                    <th key={role.id}>{role.role_name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map(permission => (
                  <tr key={permission.permission_code}>
                    <td>{permission.permission_code}</td>
                    {records.map(role => {
                      const granted = role.permissions?.some(
                        item =>
                          item.permission_code ===
                          permission.permission_code
                      )

                      return (
                        <td key={role.id}>
                          <span className={
                            granted
                              ? 'permission-badge permission-manage'
                              : 'permission-badge permission-denied'
                          }>
                            {granted ? 'Granted' : 'Not granted'}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="readonly-notice">
        Backend role and permission guards remain authoritative.
      </div>
    </div>
  )
}

export default LiveRolesPermissions