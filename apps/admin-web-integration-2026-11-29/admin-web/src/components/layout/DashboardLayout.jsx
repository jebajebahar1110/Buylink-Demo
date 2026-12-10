import { getLiveModules } from '../../utils/liveAccess.js'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { getModules, roles } from '../../utils/access'

function DashboardLayout({
  children,
  title = 'Dashboard',
  user,
  onLogout,
  preview = false,
  basePath = '',
}) {
  const [menuOpen, setMenuOpen] = useState(false)

  const navigation = preview
    ? getModules(user.role)
    : getLiveModules(user)

  const groups = [
    ...new Set(navigation.map(item => item.group)),
  ]

  function handleLogout() {
    const message = preview
      ? 'Exit the local UI preview?'
      : 'Are you sure you want to sign out?'

    if (window.confirm(message)) {
      onLogout?.()
    }
  }

  return (
    <div className="dashboard-layout bl-shell">
      <a
        className="bl-skip-link"
        href="#workspace-main-content"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('workspace-main-content')?.focus()
        }}
      >
        Skip to main content
      </a>

      {menuOpen && (
        <button
          className="bl-mobile-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        id="workspace-navigation"
        className={`dashboard-sidebar bl-sidebar ${
          menuOpen ? 'bl-sidebar-open' : ''
        }`}
      >

        <div className="sidebar-brand">
          <div className="sidebar-logo bl-official-logo">
            <img
              src={`${import.meta.env.BASE_URL}buylink-logo.png`}
              alt=""
              width="64"
              height="52"
            />
          </div>

          <div>
            <h2>BuyLink</h2>
            <span>Administration</span>
          </div>
        </div>

        <div className="bl-sidebar-role">
          {roles[user.role]}
        </div>

        <nav
          className="sidebar-menu"
          aria-label="Workspace navigation"
        >

          {groups.map(group => (
            <div className="menu-group" key={group}>

              <p className="menu-heading">{group}</p>

              {navigation
                .filter(item => item.group === group)
                .map(item => (
                  <NavLink
                    key={item.path}
                    to={`${basePath}${item.path}`}
                    end
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `sidebar-link ${isActive ? 'active' : ''}`
                    }
                  >
                    <span
                      className="menu-icon"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>

                    <span>{item.title}</span>
                  </NavLink>
                ))}

            </div>
          ))}

        </nav>

        <div className="bl-sidebar-bottom">

          <div className="sidebar-footer">
            <div className="sidebar-avatar">
              {user.name?.charAt(0) || 'B'}
            </div>

            <div>
              <strong>{user.name || roles[user.role]}</strong>
              <span>{roles[user.role]}</span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <span aria-hidden="true">↪</span>
            {preview ? 'Exit Preview' : 'Sign Out'}
          </button>

        </div>

      </aside>

      <div className="dashboard-main">

        <header className="dashboard-header">

          <div className="bl-header-start">

            <button
              className="bl-mobile-menu"
              type="button"
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
              aria-controls="workspace-navigation"
              onClick={() => setMenuOpen(value => !value)}
            >
              ☰
            </button>

            <div>
              <h3>{title}</h3>
              <p>{roles[user.role]} Workspace</p>
            </div>

          </div>

          <div className="header-user">

            <NavLink
              className="bl-header-profile"
              to={`${basePath}/profile`}

            >

              <div className="header-avatar">
                {user.name?.charAt(0) || 'B'}
              </div>

              <div className="header-user-info">
                <strong>{user.name || roles[user.role]}</strong>
                <span>{roles[user.role]}</span>
              </div>

            </NavLink>

            <button
              type="button"
              className="header-logout"
              onClick={handleLogout}
            >
              <span aria-hidden="true">↪</span>
              {preview ? 'Exit' : 'Sign Out'}
            </button>

          </div>

        </header>

        <main
          id="workspace-main-content"
          className="dashboard-content"
          tabIndex={-1}
        >

          {preview && (
            <div className="development-notice" role="status">
              <strong>Local UI Preview</strong>
              <span>
                Backend is not connected.
                No live account or database access.
              </span>
            </div>
          )}

          {user.role === 'committee' && !user.roleCodes?.some(code => ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER', 'FINANCE_OFFICER'].includes(code)) && (
            <div className="bl-governance-notice">
              <div>
                <strong>Committee Governance Workspace</strong>
                <p>
                  Available authorised records are
                  accessible according to backend permissions.
                </p>
              </div>

              <span className="bl-readonly-badge">
                Read Only
              </span>
            </div>
          )}

          {children}

        </main>

      </div>

    </div>
  )
}

export default DashboardLayout
