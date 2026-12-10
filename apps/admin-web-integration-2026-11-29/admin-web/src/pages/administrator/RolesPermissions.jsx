
const permissionMatrix = [
    ['User Management', 'Manage', 'No', 'No', 'View'],
    ['Supplier Approval', 'Manage', 'View', 'View', 'View'],
    ['Product Catalogue', 'Manage', 'View', 'View', 'View'],
    ['Purchase Requests', 'View', 'Manage', 'View', 'View'],
    ['Consolidation', 'View', 'Manage', 'View', 'View'],
    ['RFQ Creation', 'No', 'Manage', 'View', 'View'],
    ['Supplier Selection', 'No', 'Manage', 'View', 'View'],
    ['Purchase Orders', 'View', 'Manage', 'View', 'View'],
    ['Delivery Updates', 'Monitor', 'Monitor', 'View', 'View'],
    ['Receipt Confirmation', 'View', 'Monitor', 'View', 'View'],
    [
      'Discrepancy Verification',
      'View',
      'Manage',
      'Financial Review',
      'View',
    ],
    ['Invoice Verification', 'No', 'View', 'Manage', 'View'],
    ['Supplier Payments', 'No', 'View', 'Manage', 'View'],
    ['Financial Reports', 'View', 'View', 'Manage', 'View'],
  ]
  
  function RolesPermissions() {
    return (
      <div className="management-page">
        <div className="management-heading">
          <div>
            <h1>Roles & Permissions</h1>
            <p>
              Review approved role-based access permissions.
            </p>
          </div>
        </div>
  
        <section className="management-card">
          <div className="role-summary-grid">
            {[
              'Association Administrator',
              'Purchasing Officer',
              'Finance Officer',
              'Committee Member',
            ].map((role) => (
              <div className="role-summary-card" key={role}>
                <span>System Role</span>
                <h3>{role}</h3>
              </div>
            ))}
          </div>
        </section>
  
        <section className="management-card">
          <div className="panel-heading">
            <div>
              <h2>Permission Matrix</h2>
              <p>Approved baseline access permissions</p>
            </div>
          </div>
  
          <div className="table-wrapper" role="region" aria-label="Role permission matrix" tabIndex={0}>
            <table className="management-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Administrator</th>
                  <th>Purchasing</th>
                  <th>Finance</th>
                  <th>Committee</th>
                </tr>
              </thead>
  
              <tbody>
                {permissionMatrix.map(([module, ...values]) => (
                  <tr key={module}>
                    <td>{module}</td>
  
                    {values.map((value, index) => (
                      <td key={index}>
                        <span
                          className={
                            `permission-badge permission-${
                              value === 'No'
                                ? 'denied'
                                : value === 'Manage'
                                  ? 'manage'
                                  : 'view'
                            }`
                          }
                        >
                          {value}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
  
        <div className="readonly-notice">
          Permissions must be enforced by the central backend.
          Committee access remains read-only.
        </div>
      </div>
    )
  }
  
  export default RolesPermissions

  