import { useCallback, useEffect, useRef, useState } from 'react'
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/common/SearchFilterBar'
import { productProposalApi as api } from '../../services/api/productProposalApi.js'
import { hasPermission } from '../../utils/authSession.js'

const statuses = { PENDING_REVIEW: 'Pending review', APPROVED: 'Approved', REJECTED: 'Rejected' }

export default function ProductApprovalWorkspace({ user, onLogout }) {
  const loggedOutRef = useRef(false)
  const [status, setStatus] = useState('PENDING_REVIEW')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [results, setResults] = useState(null)
  const [record, setRecord] = useState(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const handleUnauthorized = useCallback(err => {
    if (err?.status === 401) {
      if (!loggedOutRef.current) {
        loggedOutRef.current = true
        onLogout?.()
      }
      return true
    }
    return false
  }, [onLogout])

  useEffect(() => {
    let active = true
    api.list({ page, status, search }).then(data => {
      if (active) setResults(data)
    }).catch(error => {
      if (!active || handleUnauthorized(error)) return
      setListError(error.message)
    })
    return () => { active = false }
  }, [page, status, search, refresh, handleUnauthorized])

  function reload() {
    setResults(null)
    setListError('')
    setRefresh(value => value + 1)
  }

  async function open(id) {
    setBusy(true)
    setRecord(null)
    setReason('')
    setError('')
    setNotice('')
    try {
      setRecord(await api.detail(id))
    } catch (error) {
      if (handleUnauthorized(error)) return
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function decide(event) {
    event.preventDefault()
    const reject = event.nativeEvent.submitter?.value !== 'approve'
    if (!record || busy || record.status !== 'PENDING_REVIEW' ||
      !hasPermission(user, reject ? 'product_proposals.reject' : 'product_proposals.approve')) return
    if (reject && (reason.match(/[\p{L}\p{N}]/gu) || []).length < 3) {
      setError('Enter a meaningful rejection reason.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const decision = reject ? api.reject(record.id, record.revision, reason.trim()) : api.approve(record.id, record.revision)
      const updated = await decision
      setRecord({ ...record, ...updated })
      setNotice(reject ? 'Proposal rejected.' : 'Proposal approved.')
      setReason('')
      reload()
      setRecord(await api.detail(record.id))
    } catch (error) {
      if (handleUnauthorized(error)) return
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const canApprove = hasPermission(user, 'product_proposals.approve')
  const canReject = hasPermission(user, 'product_proposals.reject')
  const details = record && [
    ['Supplier', [record.supplier?.organization_name, record.supplier?.supplier_code].filter(Boolean).join(' · ')],
    ['Category', record.category?.category_name], ['Brand', record.brand?.brand_name],
    ['Unit', record.unit?.unit_name], ['Size or variant', record.size_or_variant],
    ['Packaging', record.packaging_description], ['Description', record.description],
    ['Master product', record.masterProduct?.product_code || record.master_product_id],
  ]

  const hasAppliedSearch = search.trim().length > 0
  const hasDraftSearch = searchInput.trim().length > 0
  const hasStatusFilter = status !== 'PENDING_REVIEW'

  function handleClearSearch() {
    setSearchInput('')
    if (search !== '') {
      setSearch('')
      setPage(1)
    }
  }

  function handleResetFilters() {
    setSearchInput('')
    setSearch('')
    setStatus('PENDING_REVIEW')
    setPage(1)
  }

  function handleRefresh() {
    handleResetFilters()
    reload()
  }

  const activeFilters = [
    ...(hasAppliedSearch
      ? [{ key: 'search', label: `Search: "${search.trim()}"`, onRemove: handleClearSearch }]
      : []),
    ...(hasStatusFilter
      ? [{
          key: 'status',
          label: `Status: ${statuses[status] || 'All submitted proposals'}`,
          onRemove: () => {
            setStatus('PENDING_REVIEW')
            setPage(1)
          },
        }]
      : []),
  ]

  return (
    <section className="management-card">
      <h2>Product Approvals</h2>
      <form
        className="management-toolbar"
        onSubmit={event => {
          event.preventDefault()
          setPage(1)
          setSearch(searchInput.trim())
          reload()
        }}
      >
        <ClearableSearchInput
          ariaLabel="Product name"
          placeholder="Search product name..."
          value={searchInput}
          onChange={event => setSearchInput(event.target.value)}
          onClear={handleClearSearch}
          maxLength={180}
        />
        <label>Status <select value={status} onChange={event => {
          setPage(1)
          setStatus(event.target.value)
        }}>
          <option value="">All submitted proposals</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="submit" className="secondary-button">Search</button>
        <button type="button" className="secondary-button" onClick={handleRefresh} disabled={busy}>Refresh</button>
      </form>
      <ActiveFilterChips filters={activeFilters} onResetAll={handleResetFilters} />
      {!results && !listError && <p role="status">Loading product proposals…</p>}
      {listError && <p role="alert">{listError} <button type="button" onClick={reload}>Retry</button></p>}
      {results && <>
        {!results.items.length && (
          <div className="bl-empty-filter-state">
            <p>No proposals match this view.</p>
            {(hasAppliedSearch || hasDraftSearch || hasStatusFilter) && (
              <EmptyFilterActions
                hasSearch={hasAppliedSearch || hasDraftSearch}
                hasFilters={hasStatusFilter}
                onClearSearch={handleClearSearch}
                onResetFilters={handleResetFilters}
              />
            )}
          </div>
        )}
        <ul>{results.items.map(row => <li key={row.id}>
          <button type="button" disabled={busy} onClick={() => open(row.id)}>{row.product_name}</button>{' '}
          {row.supplier?.organization_name} · {statuses[row.status]}
        </li>)}</ul>
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>{' '}
        <button type="button" disabled={page >= results.totalPages} onClick={() => setPage(page + 1)}>Next</button>
      </>}
      {busy && <p role="status">Working…</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {record && <section>
        <h3>{record.product_name} · {statuses[record.status]}</h3>
        <dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        {record.status === 'PENDING_REVIEW' && (canApprove || canReject) && <form onSubmit={decide}>
          <fieldset disabled={busy}>
            {canReject && <p><label>Rejection reason <textarea value={reason} maxLength={1000}
              onChange={event => setReason(event.target.value)} /></label></p>}
            {canReject && <button type="submit" value="reject">Reject</button>}{' '}
            {canApprove && <button type="submit" value="approve">Approve and create master product</button>}
          </fieldset>
        </form>}
        <h4>Review history</h4>
        <ul>{record.history?.map(review => <li key={review.revision}>
          Revision {review.revision} · {statuses[review.decision || 'PENDING_REVIEW']} ·{' '}
          {new Date(review.reviewed_at || review.submitted_at).toLocaleString()}
          {review.reviewed_by && <span> · Reviewer {review.reviewed_by}</span>}
          {review.rejection_reason && <p>{review.rejection_reason}</p>}
          <details>
            <summary>Submitted details</summary>
            <pre>{JSON.stringify(typeof review.submitted_product === 'string'
              ? JSON.parse(review.submitted_product) : review.submitted_product, null, 2)}</pre>
          </details>
        </li>)}</ul>
      </section>}
    </section>
  )
}
