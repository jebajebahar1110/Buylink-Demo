import { useEffect, useState } from 'react'

import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/common/SearchFilterBar'
import { governanceApi } from '../../services/api/governanceApi'
import { hasPermission, hasRole } from '../../utils/authSession'

function canViewPath(user, path) {
  if (!user?.accessScope?.associationId) return false
  if (path === '/settings') {
    return hasRole(user, 'ASSOCIATION_ADMIN') && hasPermission(user, 'settings.view')
  }
  if (path === '/audit') {
    return (
      hasRole(user, 'ASSOCIATION_ADMIN') ||
      hasRole(user, 'ASSOCIATION_COMMITTEE')
    )
  }
  return false
}

function GovernanceLiveWorkspace({ user, path, onLogout, api = governanceApi }) {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Settings state
  const [settingsData, setSettingsData] = useState(null)
  const [settingKey, setSettingKey] = useState('')
  const [settingValue, setSettingValue] = useState('')
  const [settingDescription, setSettingDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveNotice, setSaveNotice] = useState('')

  // Audit logs state
  const [auditData, setAuditData] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } })
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [actionInput, setActionInput] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [entityTypeInput, setEntityTypeInput] = useState('')
  const [entityTypeFilter, setEntityTypeFilter] = useState('')

  const canView = canViewPath(user, path)
  const canManageSettings =
    path === '/settings' &&
    canView &&
    hasPermission(user, 'settings.manage')

  useEffect(() => {
    let active = true

    async function load() {
      if (!canView) {
        if (active) {
          setLoadError('You do not have permission to view this module.')
          setLoading(false)
        }
        return
      }

      setLoading(true)

      try {
        if (path === '/settings') {
          const data = await api.getSettings()
          if (active) {
            setSettingsData(data)
            setLoadError('')
          }
        } else if (path === '/audit') {
          const data = await api.listAuditLogs({
            page,
            limit,
            search,
            action: actionFilter,
            entityType: entityTypeFilter,
          })
          if (active) {
            setAuditData(
              data || { items: [], pagination: { page: 1, total: 0, totalPages: 1 } }
            )
            setLoadError('')
          }
        }
      } catch (error) {
        if (!active) return
        if (error.status === 401) {
          onLogout?.()
          return
        }
        setLoadError(error.message || 'Unable to load governance records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [path, user, canView, onLogout, api, reloadKey, page, limit, search, actionFilter, entityTypeFilter])

  async function handleSettingSubmit(event) {
    event.preventDefault()
    if (!canManageSettings || saving) return

    setSaving(true)
    setSaveError('')
    setSaveNotice('')

    try {
      await api.updateSetting({
        settingKey,
        settingValue,
        description: settingDescription || null,
      })
      setSaveNotice(`Saved setting "${settingKey.trim()}".`)
      setSettingKey('')
      setSettingValue('')
      setSettingDescription('')
      setReloadKey(value => value + 1)
    } catch (error) {
      if (error.status === 401) {
        onLogout?.()
        return
      }
      setSaveError(error.message || 'Unable to save setting.')
    } finally {
      setSaving(false)
    }
  }

  if (path === '/settings') {
    const association = settingsData?.association
    const items = Array.isArray(settingsData?.items) ? settingsData.items : []

    return (
      <div className="management-page">
        <div className="management-heading">
          <div>
            <h1>System Settings</h1>
            <p>Review and manage approved association configuration keys.</p>
          </div>
        </div>

        {loadError && (
          <div className="form-error" role="alert">
            {loadError}{' '}
            <button
              type="button"
              className="secondary-button"
              onClick={() => setReloadKey(value => value + 1)}
            >
              Retry
            </button>
          </div>
        )}

        <section className="management-card settings-section">
          <h2>Association Details</h2>
          {loading ? (
            <p>Loading settings...</p>
          ) : (
            <div className="settings-values">
              {[
                ['Association Name', association?.associationName],
                ['Registration Number', association?.registrationNumber],
                ['Contact Email', association?.email],
                ['Contact Number', association?.phone],
                ['Status', association?.status],
              ].map(([label, value]) => (
                <div className="settings-row" key={label}>
                  <span>{label}</span>
                  <strong>{value || 'Not available'}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="management-card">
          <h2>Configured Keys ({items.length})</h2>
          <div className="table-wrapper" role="region" aria-label="Association settings">
            <table className="management-table">
              <thead>
                <tr>
                  <th scope="col">Setting Key</th>
                  <th scope="col">Value</th>
                  <th scope="col">Description</th>
                  <th scope="col">Updated At</th>
                  {canManageSettings && <th scope="col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={canManageSettings ? 5 : 4}>Loading settings...</td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td className="table-empty" colSpan={canManageSettings ? 5 : 4}>
                      {loadError ? 'Data unavailable.' : 'No association settings configured.'}
                    </td>
                  </tr>
                ) : (
                  items.map(item => (
                    <tr key={item.id ?? item.settingKey}>
                      <td>{item.settingKey}</td>
                      <td>{item.settingValue ?? '—'}</td>
                      <td>{item.description ?? '—'}</td>
                      <td>{item.updatedAt ? String(item.updatedAt).slice(0, 19).replace('T', ' ') : '—'}</td>
                      {canManageSettings && (
                        <td>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              setSettingKey(item.settingKey)
                              setSettingValue(item.settingValue ?? '')
                              setSettingDescription(item.description ?? '')
                              setSaveError('')
                              setSaveNotice('')
                            }}
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {canManageSettings && (
          <section className="management-card">
            <h2>Update Association Setting</h2>
            {saveError && <div className="form-error" role="alert">{saveError}</div>}
            {saveNotice && <div className="form-success" role="status">{saveNotice}</div>}
            <form className="management-form" onSubmit={handleSettingSubmit}>
              <div className="form-group">
                <label htmlFor="setting-key">Setting Key</label>
                <input
                  id="setting-key"
                  value={settingKey}
                  required
                  disabled={saving}
                  onChange={event => setSettingKey(event.target.value)}
                  placeholder="e.g. default_currency"
                />
              </div>
              <div className="form-group">
                <label htmlFor="setting-value">Setting Value</label>
                <input
                  id="setting-value"
                  value={settingValue}
                  disabled={saving}
                  onChange={event => setSettingValue(event.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="setting-description">Description</label>
                <input
                  id="setting-description"
                  value={settingDescription}
                  disabled={saving}
                  onChange={event => setSettingDescription(event.target.value)}
                />
              </div>
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Setting'}
              </button>
            </form>
          </section>
        )}
      </div>
    )
  }

  // /audit (read-only)
  const logs = Array.isArray(auditData?.items) ? auditData.items : []
  const pagination = auditData?.pagination || { page: 1, total: 0, totalPages: 1 }

  function clearAuditFilters(reload = false) {
    setPage(1)
    setLimit(20)
    setSearchInput('')
    setSearch('')
    setActionInput('')
    setActionFilter('')
    setEntityTypeInput('')
    setEntityTypeFilter('')
    if (reload) {
      setReloadKey(value => value + 1)
    }
  }

  function clearAuditSearch() {
    setSearchInput('')
    if (search !== '') {
      setSearch('')
      setPage(1)
    }
  }

  function clearActionFilter() {
    setActionInput('')
    if (actionFilter !== '') {
      setActionFilter('')
      setPage(1)
    }
  }

  function clearEntityTypeFilter() {
    setEntityTypeInput('')
    if (entityTypeFilter !== '') {
      setEntityTypeFilter('')
      setPage(1)
    }
  }

  const auditFilters = [
    ...(search ? [{ key: 'search', label: `Search: "${search}"`, onRemove: clearAuditSearch }] : []),
    ...(actionFilter ? [{
      key: 'action',
      label: `Action: ${actionFilter}`,
      onRemove: clearActionFilter,
    }] : []),
    ...(entityTypeFilter ? [{
      key: 'entityType',
      label: `Entity: ${entityTypeFilter}`,
      onRemove: clearEntityTypeFilter,
    }] : []),
    ...(limit !== 20 ? [{
      key: 'limit',
      label: `Rows: ${limit}`,
      onRemove: () => {
        setLimit(20)
        setPage(1)
      },
    }] : []),
  ]

  const hasAuditSearch = Boolean(search || searchInput.trim())
  const hasAuditOtherFilters = Boolean(
    actionFilter || actionInput.trim() || entityTypeFilter || entityTypeInput.trim() || limit !== 20
  )

  return (
    <div className="management-page">
      <div className="management-heading">
        <div>
          <h1>Audit Logs</h1>
          <p>Read-only association activity and governance trail.</p>
        </div>
      </div>

      <section className="management-card">
        <form
          className="management-toolbar"
          onSubmit={event => {
            event.preventDefault()
            setPage(1)
            setSearch(searchInput.trim())
            setActionFilter(actionInput.trim())
            setEntityTypeFilter(entityTypeInput.trim())
          }}
        >
          <ClearableSearchInput
            ariaLabel="Search audit logs"
            placeholder="Search action or entity type..."
            value={searchInput}
            onChange={event => setSearchInput(event.target.value)}
            onClear={clearAuditSearch}
          />
          <ClearableSearchInput
            type="text"
            className=""
            wrapClassName="bl-search-wrap-compact"
            ariaLabel="Filter by action"
            clearAriaLabel="Clear action filter"
            placeholder="Action filter"
            value={actionInput}
            onChange={event => setActionInput(event.target.value)}
            onClear={clearActionFilter}
          />
          <ClearableSearchInput
            type="text"
            className=""
            wrapClassName="bl-search-wrap-compact"
            ariaLabel="Filter by entity type"
            clearAriaLabel="Clear entity type filter"
            placeholder="Entity type filter"
            value={entityTypeInput}
            onChange={event => setEntityTypeInput(event.target.value)}
            onClear={clearEntityTypeFilter}
          />
          <select
            aria-label="Rows per page"
            value={limit}
            onChange={event => {
              setPage(1)
              setLimit(Number(event.target.value))
            }}
          >
            <option value={10}>10 / page</option>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>
          <button type="submit" className="secondary-button">Search</button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => clearAuditFilters(false)}
          >
            Clear Filters
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => clearAuditFilters(true)}
          >
            Refresh
          </button>
          <span className="record-count" role="status" aria-live="polite">
            {loadError ? 'Records unavailable' : `${pagination.total} records`}
          </span>
        </form>

        <ActiveFilterChips
          filters={auditFilters}
          onResetAll={() => clearAuditFilters(false)}
        />

        {loadError && (
          <div className="form-error" role="alert">
            {loadError}{' '}
            <button
              type="button"
              className="secondary-button"
              onClick={() => setReloadKey(value => value + 1)}
            >
              Retry
            </button>
          </div>
        )}

        <div className="table-wrapper" role="region" aria-label="Audit log records">
          <table className="management-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Entity Type</th>
                <th scope="col">Entity ID</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>Loading audit logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td className="table-empty" colSpan={6}>
                    <div>
                      {loadError ? 'Data unavailable.' : 'No audit logs found.'}
                    </div>
                    {!loadError && (hasAuditSearch || hasAuditOtherFilters) && (
                      <EmptyFilterActions
                        hasSearch={hasAuditSearch}
                        hasFilters={hasAuditOtherFilters}
                        onClearSearch={clearAuditSearch}
                        onResetFilters={() => clearAuditFilters(false)}
                      />
                    )}
                  </td>
                </tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id}>
                    <td>{log.createdAt ? String(log.createdAt).slice(0, 19).replace('T', ' ') : '—'}</td>
                    <td>{log.actorName || log.actorEmail || log.userId || 'System'}</td>
                    <td>{log.action}</td>
                    <td>{log.entityType}</td>
                    <td>{log.entityId ?? '—'}</td>
                    <td>{log.newValues || log.oldValues || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-pagination">
          <button
            type="button"
            className="secondary-button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <button
            type="button"
            className="secondary-button"
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage(p => p + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  )
}

export default GovernanceLiveWorkspace
