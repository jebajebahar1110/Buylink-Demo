import { useState } from 'react'
import {
  ActiveFilterChips,
  ClearableSearchInput,
  EmptyFilterActions,
} from '../../components/common/SearchFilterBar'

function SupplierApplications({
  records = [],
  canManage = false,
  onReview,
  loading = false,
  loadError = '',
  onRefresh,
  refreshSignal = 0,
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [prevRefreshSignal, setPrevRefreshSignal] = useState(refreshSignal)
  const [selected, setSelected] = useState(null)
  const [decision, setDecision] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (refreshSignal !== prevRefreshSignal) {
    setPrevRefreshSignal(refreshSignal)
    setSearch('')
    setStatus('all')
  }

  const statuses = [
    ...new Set(records.map(item => item.status).filter(Boolean)),
  ]

  const hasSearch = search.trim().length > 0
  const hasStatusFilter = status !== 'all'

  const filtered = records.filter(item => {
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || [
      item.name,
      item.registrationNumber,
      item.status,
      item.submittedDate,
    ].some(value => String(value ?? '').toLowerCase().includes(query))

    return matchesSearch && (status === 'all' || String(item.status) === status)
  })

  function clearSearch() {
    setSearch('')
  }

  function resetAllFilters() {
    setSearch('')
    setStatus('all')
  }

  function handleRefresh() {
    resetAllFilters()
    if (onRefresh) onRefresh()
  }

  const activeFilters = [
    ...(hasSearch
      ? [{ key: 'search', label: `Search: "${search.trim()}"`, onRemove: clearSearch }]
      : []),
    ...(hasStatusFilter
      ? [{ key: 'status', label: `Status: ${status}`, onRemove: () => setStatus('all') }]
      : []),
  ]

  function openApplication(item) {
    setSelected(item)
    setDecision('')
    setRemarks('')
    setError('')
  }

  async function handleReview(event) {
    event.preventDefault()
    setError('')

    if (!canManage || !selected?.reviewAllowed) {
      setError('This action is not permitted.')
      return
    }

    if (!decision) {
      setError('Select a review decision.')
      return
    }

    if (!onReview) {
      setError('Backend is not connected. No decision has been saved.')
      return
    }

    if (!window.confirm(`Confirm ${decision} decision?`)) return

    setSaving(true)

    try {
      await onReview({
        id: selected.id,
        decision,
        remarks,
      })

      setSelected(null)
    } catch (error) {
      setError(error.message || 'Unable to process the application.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="management-page">

      <div className="management-heading">
        <div>
          <h1>Supplier Applications</h1>
          <p>Review supplier registration applications.</p>
        </div>
      </div>

      <section className="management-card">

        <div className="management-toolbar">
          <ClearableSearchInput
            ariaLabel="Search applications"
            placeholder="Search suppliers..."
            value={search}
            onChange={event => setSearch(event.target.value)}
            onClear={clearSearch}
          />

          {statuses.length > 0 && (
            <select
              className="bl-status-filter"
              aria-label="Filter applications by status"
              value={status}
              onChange={event => setStatus(event.target.value)}
            >
              <option value="all">All Statuses</option>
              {statuses.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          )}

          {onRefresh && (
            <button
              type="button"
              className="secondary-button"
              onClick={handleRefresh}
            >
              Refresh
            </button>
          )}

          <span className="record-count" role="status" aria-live="polite">
            {loadError ? 'Records unavailable' : `${filtered.length} applications`}
          </span>
        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} />

        {loadError && (
          <div className="form-error" role="alert">{loadError}</div>
        )}

        <div className="table-wrapper" role="region" aria-label="Supplier application records" tabIndex={0}>
          <table className="management-table">
            <thead>
              <tr>
                <th>Supplier Name</th>
                <th>Registration No.</th>
                <th>Submitted Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>Loading applications...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    <div>
                      {loadError ? 'Data unavailable' : (hasSearch || hasStatusFilter) ? 'No applications match the current search or filters.' : 'No applications found'}
                    </div>
                    {!loadError && (hasSearch || hasStatusFilter) && (
                      <EmptyFilterActions
                        hasSearch={hasSearch}
                        hasFilters={hasStatusFilter}
                        onClearSearch={clearSearch}
                        onResetFilters={resetAllFilters}
                      />
                    )}
                  </td>
                </tr>
              ) : filtered.map(item => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.registrationNumber || '-'}</td>
                  <td>{item.submittedDate || '-'}</td>
                  <td>{item.status}</td>
                  <td>
                    <button
                      className="secondary-button"
                      onClick={() => openApplication(item)}
                    >
                      {canManage ? 'Review' : 'View'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <div className="modal-overlay">
          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="application-title"
          >
            <div className="modal-heading">
              <h2 id="application-title">Supplier Details</h2>
              <button
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>

            <div className="association-details">
              {[
                ['Supplier', selected.name],
                ['Registration No.', selected.registrationNumber],
                ['Contact Person', selected.contactPerson],
                ['Email', selected.email],
                ['Phone', selected.phone],
                ['Address', selected.address],
                ['Status', selected.status],
              ].map(([label, value]) => (
                <div className="detail-row" key={label}>
                  <span>{label}</span>
                  <strong>{value || 'Not available'}</strong>
                </div>
              ))}
            </div>

            {error && (
              <div className="form-error" role="alert">{error}</div>
            )}

            {canManage && selected.reviewAllowed === true && (
              <form className="management-form" onSubmit={handleReview}>

                <div className="form-group">
                  <label htmlFor="decision">Review Decision</label>
                  <select
                    id="decision"
                    value={decision}
                    required
                    disabled={saving}
                    onChange={event => setDecision(event.target.value)}
                  >
                    <option value="">Select Decision</option>
                    <option value="approve">Approve</option>
                    <option value="reject">Reject</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="remarks">Remarks</label>
                  <textarea
                    id="remarks"
                    value={remarks}
                    disabled={saving}
                    onChange={event => setRemarks(event.target.value)}
                    rows={4}
                  />
                </div>

                <button
                  className={decision === 'reject' ? 'danger-button' : 'primary-button'}
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Processing...' : 'Confirm Decision'}
                </button>

              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

export default SupplierApplications
