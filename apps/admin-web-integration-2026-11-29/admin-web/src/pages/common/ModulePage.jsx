
function ModulePage({ title, description }) {
    return (
      <div className="admin-dashboard">
        <section className="welcome-section">
          <div>
            <span className="welcome-label">
              ASSOCIATION ADMINISTRATION
            </span>
  
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
        </section>
  
        <section className="dashboard-panel">
          <div className="empty-activity">
            <h3>{title}</h3>
            <p>This module is under development.</p>
          </div>
        </section>
      </div>
    )
  }
  
  export default ModulePage
  