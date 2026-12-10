import { useEffect, useRef, useState } from 'react'
import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'
import NextCycleDemand from './NextCycleDemand'

import {
  getCycles,
  getCycle,
  createCycle,
  updateCycleStatus,
  getCycleRequests,
  getRequestHistory,
  reviewRequest,
  decideChangeRequest,
  getConsolidation,
  runConsolidation,
} from '../../services/api/purchasingApi'

import { getAreas } from '../../services/api/adminApi'
import { hasPermission, hasRole } from '../../utils/authSession'

function formatDate(value) {
  if (!value) return 'Not available'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-LK', {
        timeZone: 'Asia/Colombo',
      })
}

function cycleTransitions(status) {
  switch (status) {
    case 'DRAFT':
      return ['OPEN', 'CANCELLED']
    case 'OPEN':
      return ['CLOSED', 'CANCELLED']
    default:
      return []
  }
}

function RecordsTable({ title, records, columns, onRefresh, refreshSignal = 0 }) {
  const fields = columns.map(([key, label]) => ({
    key,
    label,
  }))

  return (
    <ManagementPage
      title={title}
      singular="Record"
      records={records}
      columns={fields}
      fields={fields}
      canManage={false}
      onRefresh={onRefresh}
      refreshSignal={refreshSignal}
    />
  )
}

function RequestReview({
  request,
  canReview,
  canDecideChanges,
  onReview,
  onDecideChange,
}) {
  const [quantities, setQuantities] = useState({})
  const [remarks, setRemarks] = useState({})
  const [changeRemarks, setChangeRemarks] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const items = request.items || []
  const changeRequests = request.changeRequests || []

  async function submit(event) {
    event.preventDefault()
    setError('')

    if (!canReview || saving || !items.length) return

    const decisions = []

    for (const item of items) {
      const raw = quantities[item.id]

      if (raw == null || String(raw).trim() === '') {
        setError('Enter an approved quantity for every item.')
        return
      }

      const approved = Number(raw)
      const requested = Number(item.requested_quantity)

      if (!Number.isFinite(approved) ||
          !Number.isFinite(requested) ||
          approved < 0 ||
          approved > requested ||
          !/^\d+(\.\d{1,3})?$/.test(String(raw))) {
        setError('Approved quantities must be valid and within the requested amount.')
        return
      }

      decisions.push({
        item_id: Number(item.id),
        approved_quantity: approved,
        remarks: remarks[item.id]?.trim() || null,
      })
    }

    if (!window.confirm('Submit the complete request review?')) {
      return
    }

    setSaving(true)

    try {
      await onReview(request.id, decisions)
    } catch (error) {
      setError(error.message || 'Review failed.')
    } finally {
      setSaving(false)
    }
  }

  async function handleChangeDecision(changeId, decision) {
    if (!canDecideChanges || saving) return
    setError('')
    const verb = decision === 'APPROVE' ? 'Approve' : 'Reject'
    if (!window.confirm(`${verb} change request #${changeId}?`)) return
    setSaving(true)
    try {
      await onDecideChange(changeId, decision, changeRemarks[changeId])
    } catch (err) {
      setError(err.message || 'Change request decision failed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="management-card">
      <h2>Request #{request.id}</h2>

      <p>
        Shop: {request.shop?.shop_name || request.shop_id}
        {' | '}
        Status: {request.status}
        {request.remarks ? ` | Notes: ${request.remarks}` : ''}
      </p>

      <form onSubmit={submit}>
        <div className="table-wrapper" role="region" aria-label="Purchase request items" tabIndex={0}>
          <table className="management-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Unit</th>
                <th>Requested</th>
                <th>Approved</th>
                <th>Status</th>
                <th>Remarks</th>
              </tr>
            </thead>

            <tbody>
              {items.map(item => (
                <tr key={item.id}>
                  <td>
                    {item.product?.product_name || item.product_id}
                    {item.product?.product_code ? ` (${item.product.product_code})` : ''}
                  </td>

                  <td>{item.product?.unit?.abbreviation || item.product?.unit?.unit_code || '-'}</td>

                  <td>{item.requested_quantity}</td>

                  <td>
                    {canReview ? (
                      <input
                        aria-label={`Approved quantity for item ${item.id}`}
                        type="number"
                        min="0"
                        max={item.requested_quantity}
                        step="0.001"
                        required
                        disabled={saving}
                        value={quantities[item.id] ?? ''}
                        onChange={event =>
                          setQuantities(previous => ({
                            ...previous,
                            [item.id]: event.target.value,
                          }))
                        }
                      />
                    ) : (
                      item.approved_quantity ?? 'Pending'
                    )}
                  </td>

                  <td>{item.item_status}</td>

                  <td>
                    {canReview ? (
                      <input
                        aria-label={`Remarks for item ${item.id}`}
                        value={remarks[item.id] || ''}
                        disabled={saving}
                        onChange={event =>
                          setRemarks(previous => ({
                            ...previous,
                            [item.id]: event.target.value,
                          }))
                        }
                      />
                    ) : (
                      item.remarks || '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {changeRequests.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <h3>Submitted Change Requests</h3>
            {changeRequests.map(cr => (
              <div key={cr.id} className="readonly-notice" style={{ marginBottom: '0.75rem' }}>
                <p>
                  <strong>Change Request #{cr.id}</strong> — Status: {cr.status} | Reason: {cr.change_reason}
                  {cr.review_remarks ? ` | Review Note: ${cr.review_remarks}` : ''}
                </p>
                <ul>
                  {(cr.items || []).map(ci => (
                    <li key={ci.id}>
                      {ci.action_type}: {ci.product?.product_name || `Product #${ci.product_id}`}
                      {ci.previous_quantity != null ? ` (Prev: ${ci.previous_quantity})` : ''}
                      {ci.requested_quantity != null ? ` -> Requested: ${ci.requested_quantity}` : ''}
                      {ci.remarks ? ` — ${ci.remarks}` : ''}
                    </li>
                  ))}
                </ul>
                {canDecideChanges && cr.status === 'SUBMITTED' && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder="Optional review remarks"
                      aria-label={`Change request ${cr.id} review remarks`}
                      value={changeRemarks[cr.id] || ''}
                      disabled={saving}
                      onChange={event =>
                        setChangeRemarks(prev => ({ ...prev, [cr.id]: event.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="primary-button"
                      disabled={saving}
                      onClick={() => handleChangeDecision(cr.id, 'APPROVE')}
                    >
                      Approve Change
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={saving}
                      onClick={() => handleChangeDecision(cr.id, 'REJECT')}
                    >
                      Reject Change
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {canReview && (
          <>
            <p className="readonly-notice">
              Enter zero to reject an item. Enter a lower
              quantity for partial approval.
              Every item must be reviewed.
            </p>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={saving || !items.length}
            >
              {saving ? 'Submitting...' : 'Submit Review'}
            </button>
          </>
        )}
      </form>
    </section>
  )
}

function PurchasingLiveWorkspace({
  user,
  path,
  onLogout,
}) {
  const [cycles, setCycles] = useState([])
  const [areas, setAreas] = useState([])
  const [cycleId, setCycleId] = useState('')
  const [cycleDetail, setCycleDetail] = useState(null)
  const [requests, setRequests] = useState([])
  const [runs, setRuns] = useState([])
  const [requestId, setRequestId] = useState('')
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [detailError, setDetailError] = useState('')
  const [areaError, setAreaError] = useState('')
  const [success, setSuccess] = useState('')
  const [version, setVersion] = useState(0)
  const [shopFilter, setShopFilter] = useState('all')
  const [productFilter, setProductFilter] = useState('all')
  const [dateFromFilter, setDateFromFilter] = useState('')
  const [dateToFilter, setDateToFilter] = useState('')

  const busy = useRef(false)
  const historySequence = useRef(0)

  const isOfficer = hasRole(user, 'PURCHASING_OFFICER')
  const isCommittee = hasRole(user, 'ASSOCIATION_COMMITTEE')

  const canList =
    isOfficer ||
    hasPermission(user, 'purchase_requests.view') ||
    hasPermission(user, 'shop.requests.read')

  const canMonitor = isOfficer || isCommittee

  const canManageCycles =
    isOfficer && hasPermission(user, 'consolidation.manage')

  const canReview =
    isOfficer && hasPermission(user, 'purchase_requests.review')

  const canDecideChanges =
    isOfficer && hasPermission(user, 'purchase_requests.decide')

  const selectedCycle = cycles.find(
    item => String(item.id) === cycleId
  )

  const selectedRequest = requests.find(
    item => String(item.id) === requestId
  )

  useEffect(() => {
    let active = true

    async function load() {
      if (!canList) return

      try {
        const records = await getCycles()

        if (!active) return

        setCycles(records)
        setError('')

        if (path === '/cycles' && canManageCycles &&
            hasPermission(user, 'areas.view')) {
          try {
            const areaRecords = await getAreas()

            if (active) {
              setAreas(areaRecords)
              setAreaError('')
            }
          } catch (error) {
            if (!active) return

            if (error.status === 401) {
              onLogout()
              return
            }

            setAreas([])
            setAreaError(error.message)
          }
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) {
          onLogout()
          return
        }

        setError(error.message || 'Unable to load cycles.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [
    canList,
    canManageCycles,
    path,
    user,
    onLogout,
    version,
  ])

  useEffect(() => {
    let active = true

    async function loadDetail() {
      if (!cycleId || !canMonitor) return

      try {
        const detail = await getCycle(cycleId)

        let nextRequests = []
        let nextRuns = []

        if (path === '/requests') {
          nextRequests = await getCycleRequests(cycleId)
        }

        if (path === '/consolidation') {
          nextRuns = await getConsolidation(cycleId)
        }

        if (active) {
          setCycleDetail(detail)
          setRequests(nextRequests)
          setRuns(nextRuns)
          setDetailError('')
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) {
          onLogout()
          return
        }

        setDetailError(error.message)
      } finally {
        if (active) setDetailLoading(false)
      }
    }

    loadDetail()

    return () => {
      active = false
    }
  }, [cycleId, path, canMonitor, onLogout, version])

  function selectCycle(id) {
    historySequence.current += 1

    setCycleId(id)
    setCycleDetail(null)
    setRequests([])
    setRuns([])
    setRequestId('')
    setHistory(null)
    setHistoryError('')
    setHistoryLoading(false)
    setDetailError('')
    setDetailLoading(Boolean(id))
    setSuccess('')
  }

  async function selectRequest(id) {
    const sequence = ++historySequence.current

    setRequestId(id)
    setHistory(null)
    setHistoryError('')
    setHistoryLoading(Boolean(id))

    if (!id) return

    try {
      const records = await getRequestHistory(id)

      if (sequence === historySequence.current) {
        setHistory(records)
      }
    } catch (error) {
      if (sequence !== historySequence.current) return

      if (error.status === 401) {
        onLogout()
        return
      }

      setHistoryError(error.message)
    } finally {
      if (sequence === historySequence.current) {
        setHistoryLoading(false)
      }
    }
  }

  function refresh() {
    historySequence.current += 1

    setLoading(true)
    setDetailLoading(Boolean(cycleId && canMonitor))
    setDetailError('')
    setError('')
    setRequestId('')
    setHistory(null)
    setHistoryError('')
    setHistoryLoading(false)
    setVersion(value => value + 1)
  }

  async function execute(operation, message, allowed) {
    if (!allowed || busy.current || loading ||
        detailLoading || error || detailError) {
      throw new Error('Operation is not authorised or available.')
    }

    busy.current = true
    setSuccess('')

    try {
      await operation()
      setSuccess(message)
      refresh()
    } catch (error) {
      if (error.status === 401) onLogout()
      throw error
    } finally {
      busy.current = false
    }
  }

  const cycleRows = cycles.map(item => ({
    id: item.id,
    code: item.cycle_code,
    name: item.cycle_name,
    area: item.area?.area_name,
    opening: formatDate(item.request_open_at),
    closing: formatDate(item.request_close_at),
    status: item.status,
  }))

  const areaOptions = areas
    .filter(item =>
      item.status === 'ACTIVE' &&
      (
        user.accessScope?.isAssociationWide ||
        user.accessScope?.representativeAreaIds?.some(
          id => String(id) === String(item.id)
        )
      )
    )
    .map(item => ({
      value: item.id,
      label: item.name,
    }))

  const scopedCycle = Boolean(
    selectedCycle &&
    (
      user.accessScope?.isAssociationWide ||
      user.accessScope?.representativeAreaIds?.some(
        id => String(id) === String(selectedCycle.area_id)
      )
    )
  )

  if (!canList || (path !== '/cycles' && !canMonitor)) {
    return (
      <section className="dashboard-panel">
        <h2>Access Denied</h2>
        <p>This purchasing operation requires backend authorisation.</p>
      </section>
    )
  }

  if (loading) {
    return <p role="status">Loading purchasing records...</p>
  }

  if (error) {
    return (
      <section className="dashboard-panel">
        <div className="form-error" role="alert">{error}</div>
        <button
          className="secondary-button"
          onClick={refresh}
        >
          Retry
        </button>
      </section>
    )
  }

  const filteredRequests = requests.filter(reqItem => {
    if (shopFilter !== 'all' && String(reqItem.shop_id) !== shopFilter) return false
    if (productFilter !== 'all' && !(reqItem.items || []).some(i => String(i.product_id) === productFilter)) {
      return false
    }
    const stamp = reqItem.submitted_at || reqItem.updated_at || reqItem.created_at
    const day = stamp ? new Date(stamp).toISOString().slice(0, 10) : ''
    if (dateFromFilter && (!day || day < dateFromFilter)) return false
    if (dateToFilter && (!day || day > dateToFilter)) return false
    return true
  })

  const uniqueShops = Array.from(
    new Map(requests.map(r => [String(r.shop_id), { id: String(r.shop_id), name: r.shop?.shop_name || `Shop #${r.shop_id}` }])).values()
  )
  const uniqueProducts = Array.from(
    new Map(
      requests.flatMap(r => r.items || []).map(i => [String(i.product_id), { id: String(i.product_id), name: i.product?.product_name || `Product #${i.product_id}` }])
    ).values()
  )

  return (
    <div className="management-page">
      {success && (
        <div className="readonly-notice" role="status">
          {success}
        </div>
      )}

      <button
        className="secondary-button"
        onClick={refresh}
      >
        Refresh Records
      </button>

      {path === '/cycles' && (
        <>
          {canManageCycles && <NextCycleDemand refreshSignal={version} />}
          <RecordsTable
            title="Purchasing Cycles"
            records={cycleRows}
            onRefresh={refresh}
            refreshSignal={version}
            columns={[
              ['code', 'Cycle Code'],
              ['name', 'Cycle Name'],
              ['area', 'Area'],
              ['opening', 'Opening Time'],
              ['closing', 'Closing Time'],
              ['status', 'Status'],
            ]}
          />

          {canManageCycles && areaOptions.length > 0 && (
            <WorkflowForm
              title="Create Purchasing Cycle"
              buttonLabel="+ Create Cycle"
              description="Open a purchasing cycle for an authorised area. Pending demand from that area will be linked and the shops notified. Times use the device local time."
              fields={[
                {
                  key: 'areaId',
                  label: 'Area',
                  type: 'select',
                  options: areaOptions,
                  required: true,
                },
                {
                  key: 'code',
                  label: 'Cycle Code',
                  required: true,
                },
                {
                  key: 'name',
                  label: 'Cycle Name',
                  required: true,
                },
                {
                  key: 'openAt',
                  label: 'Request Opening Time',
                  type: 'datetime-local',
                  required: true,
                },
                {
                  key: 'closeAt',
                  label: 'Request Closing Time',
                  type: 'datetime-local',
                  required: true,
                },
                {
                  key: 'description',
                  label: 'Description',
                  type: 'textarea',
                },
              ]}
              onSubmit={form => {
                if (!areaOptions.some(
                  item => String(item.value) === String(form.areaId)
                )) {
                  throw new Error('Select an authorised area.')
                }

                return execute(
                  () => createCycle(form),
                  'Purchasing cycle created.',
                  canManageCycles
                )
              }}
            />
          )}

          {canManageCycles && !areaOptions.length && (
            <div className="readonly-notice">
              Cycle creation unavailable: authorised area
              records could not be obtained.
              {areaError && ` ${areaError}`}
            </div>
          )}
        </>
      )}

      {canMonitor && (
        <section className="management-card">
          <h2>Select Purchasing Cycle</h2>

          <div className="form-group">
            <label htmlFor="live-cycle">Purchasing Cycle</label>

            <select
              id="live-cycle"
              value={cycleId}
              onChange={event => selectCycle(event.target.value)}
            >
              <option value="">Select Cycle</option>

              {cycles.map(item => (
                <option key={item.id} value={item.id}>
                  {item.cycle_code} - {item.cycle_name}
                  {' '}({item.status})
                </option>
              ))}
            </select>
          </div>

          {cycleDetail && !detailLoading && !detailError && (
            <p>
              Status: {cycleDetail.status}
              {' | '}
              Requests: {cycleDetail.request_count ?? '-'}
              {' | '}
              Consolidation runs: {cycleDetail.consolidation_run_count ?? '-'}
            </p>
          )}
        </section>
      )}

      {detailLoading && (
        <p role="status">Loading cycle details...</p>
      )}

      {detailError && (
        <div className="form-error" role="alert">
          {detailError}
        </div>
      )}

      {path === '/cycles' &&
        selectedCycle &&
        cycleDetail &&
        canManageCycles &&
        scopedCycle &&
        !detailLoading &&
        !detailError &&
        cycleTransitions(cycleDetail.status).length > 0 && (
          <WorkflowForm
            key={`${cycleId}:${cycleDetail.status}`}
            title="Cycle Status Management"
            buttonLabel="Change Cycle Status"
            description="Change the selected cycle using permitted backend transitions."
            fields={[
              {
                key: 'status',
                label: 'New Status',
                type: 'select',
                required: true,
                options: cycleTransitions(cycleDetail.status)
                  .map(status => ({
                    value: status,
                    label: status,
                  })),
              },
            ]}
            onSubmit={form => {
              if (!cycleTransitions(cycleDetail.status)
                .includes(form.status)) {
                throw new Error('Invalid cycle transition.')
              }

              return execute(
                () => updateCycleStatus(cycleId, form.status),
                'Cycle status updated.',
                canManageCycles && scopedCycle
              )
            }}
          />
        )}

      {path === '/requests' && cycleDetail &&
        !detailLoading && !detailError && (
          <>
            <section className="management-card">
              <h2>Filter Purchase Requests</h2>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="form-group">
                  <label htmlFor="filter-req-shop">Shop</label>
                  <select id="filter-req-shop" value={shopFilter} onChange={e => setShopFilter(e.target.value)}>
                    <option value="all">All Shops</option>
                    {uniqueShops.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="filter-req-product">Product</label>
                  <select id="filter-req-product" value={productFilter} onChange={e => setProductFilter(e.target.value)}>
                    <option value="all">All Products</option>
                    {uniqueProducts.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="filter-req-from">From Date</label>
                  <input id="filter-req-from" type="date" value={dateFromFilter} onChange={e => setDateFromFilter(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="filter-req-to">To Date</label>
                  <input id="filter-req-to" type="date" value={dateToFilter} onChange={e => setDateToFilter(e.target.value)} />
                </div>
                {(shopFilter !== 'all' || productFilter !== 'all' || dateFromFilter || dateToFilter) && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setShopFilter('all')
                      setProductFilter('all')
                      setDateFromFilter('')
                      setDateToFilter('')
                    }}
                  >
                    Reset Inbox Filters
                  </button>
                )}
              </div>
            </section>

            <RecordsTable
              title="Purchase Requests"
              onRefresh={refresh}
              refreshSignal={version}
              records={filteredRequests.map(item => ({
                id: item.id,
                shop: item.shop?.shop_name || item.shop_id,
                submitted: formatDate(item.submitted_at),
                itemCount: item.items?.length ?? '-',
                productsSummary: (item.items || []).map(i => `${i.product?.product_name || i.product_id} (${i.requested_quantity} ${i.product?.unit?.abbreviation || i.product?.unit?.unit_code || ''})`.trim()).join(', '),
                pendingChanges: (item.changeRequests || []).filter(cr => cr.status === 'SUBMITTED').length,
                status: item.status,
              }))}
              columns={[
                ['id', 'Request ID'],
                ['shop', 'Shop'],
                ['submitted', 'Submitted At'],
                ['itemCount', 'Items'],
                ['productsSummary', 'Products & Quantities'],
                ['pendingChanges', 'Pending Changes'],
                ['status', 'Status'],
              ]}
            />

            <section className="management-card">
              <h2>Review Purchase Request</h2>

              <div className="form-group">
                <label htmlFor="live-request">Purchase Request</label>

                <select
                  id="live-request"
                  value={requestId}
                  onChange={event => selectRequest(event.target.value)}
                >
                  <option value="">Select Request</option>

                  {filteredRequests.map(item => (
                    <option key={item.id} value={item.id}>
                      #{item.id} - {item.shop?.shop_name || item.shop_id}
                      {' '}({item.status})
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {selectedRequest && (
              <RequestReview
                key={`${selectedRequest.id}:${version}`}
                request={selectedRequest}
                canReview={
                  canReview &&
                  scopedCycle &&
                  ['SUBMITTED', 'UNDER_REVIEW'].includes(
                    selectedRequest.status
                  )
                }
                canDecideChanges={canDecideChanges && scopedCycle}
                onReview={(id, items) => execute(
                  () => reviewRequest(id, items),
                  'Purchase request reviewed.',
                  canReview && scopedCycle
                )}
                onDecideChange={(changeId, decision, reviewRemarks) => execute(
                  () => decideChangeRequest(changeId, decision, reviewRemarks),
                  `Change request ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`,
                  canDecideChanges && scopedCycle
                )}
              />
            )}

            {historyLoading && (
              <p role="status">Loading request history...</p>
            )}

            {historyError && (
              <div className="form-error" role="alert">
                {historyError}
              </div>
            )}

            {history !== null && (
              <RecordsTable
                title="Purchase Request History"
                records={history.map(item => ({
                  id: item.id,
                  action: item.action_type,
                  previous: item.previous_status,
                  current: item.new_status,
                  summary: item.change_summary,
                  changedBy: item.changed_by,
                  date: formatDate(item.changed_at),
                }))}
                columns={[
                  ['action', 'Action'],
                  ['previous', 'Previous Status'],
                  ['current', 'New Status'],
                  ['summary', 'Change Summary'],
                  ['changedBy', 'Changed By'],
                  ['date', 'Date and Time'],
                ]}
              />
            )}
          </>
        )}

      {path === '/consolidation' && cycleDetail &&
        !detailLoading && !detailError && (
          <>
            {canManageCycles &&
              scopedCycle &&
              cycleDetail.status === 'CLOSED' && (
                <WorkflowForm
                  key={cycleId}
                  title="Run Demand Consolidation"
                  description="Consolidate approved shop quantities for this closed cycle."
                  buttonLabel="Run Consolidation"
                  fields={[
                    {
                      key: 'remarks',
                      label: 'Remarks',
                      type: 'textarea',
                    },
                  ]}
                  onSubmit={form => execute(
                    () => runConsolidation(cycleId, form.remarks),
                    'Demand consolidation completed.',
                    canManageCycles && scopedCycle
                  )}
                />
              )}

            {!runs.length && (
              <div className="readonly-notice">
                No consolidation runs are available for this cycle.
              </div>
            )}

            {runs.map(run => (
              <section
                className="management-card"
                key={run.id}
              >
                <h2>Consolidation Run #{run.run_number}</h2>

                <p>
                  {run.status}
                  {' | '}
                  {formatDate(run.completed_at)}
                </p>

                <RecordsTable
                  title="Consolidated Products"
                  onRefresh={refresh}
                  refreshSignal={version}
                  records={(run.items || []).map(item => ({
                    id: item.id,
                    product: item.product?.product_name || item.product_id,
                    unit: item.product?.unit?.abbreviation || item.product?.unit?.unit_code || '-',
                    requested: item.total_requested_quantity,
                    eligible: item.eligible_quantity,
                    rejected: item.rejected_quantity,
                    status: item.status,
                  }))}
                  columns={[
                    ['product', 'Product'],
                    ['unit', 'Unit'],
                    ['requested', 'Requested Quantity'],
                    ['eligible', 'Eligible Quantity'],
                    ['rejected', 'Rejected Quantity'],
                    ['status', 'Status'],
                  ]}
                />

                <RecordsTable
                  title="Shop Demand Allocations"
                  onRefresh={refresh}
                  refreshSignal={version}
                  records={(run.items || []).flatMap(item =>
                    (item.allocations || []).map(alloc => ({
                      id: alloc.id,
                      shop: alloc.shop?.shop_name || `Shop #${alloc.shop_id}`,
                      product: item.product?.product_name || item.product_id,
                      unit: item.product?.unit?.abbreviation || item.product?.unit?.unit_code || '-',
                      requested: alloc.requested_quantity,
                      eligible: alloc.eligible_quantity,
                      rejected: alloc.rejected_quantity,
                      status: alloc.allocation_status,
                      reason: alloc.rejection_reason || '-',
                    }))
                  )}
                  columns={[
                    ['shop', 'Shop'],
                    ['product', 'Product'],
                    ['unit', 'Unit'],
                    ['requested', 'Requested'],
                    ['eligible', 'Eligible'],
                    ['rejected', 'Rejected'],
                    ['status', 'Status'],
                    ['reason', 'Notes'],
                  ]}
                />

                <RecordsTable
                  title="Supplier-wise MOQ Evaluations"
                  onRefresh={refresh}
                  refreshSignal={version}
                  records={(run.items || []).flatMap(item =>
                    (item.moqEvaluations || []).map(evaluation => ({
                      id: evaluation.id,
                      product: item.product?.product_name || item.product_id,
                      supplierName: evaluation.supplierAvailability?.supplierOrganization?.organization_name || `Supplier #${evaluation.supplierAvailability?.supplier_organization_id ?? '-'}`,
                      indicativePrice: evaluation.supplierAvailability?.indicative_unit_price != null
                        ? `${evaluation.supplierAvailability.currency_code || 'LKR'} ${evaluation.supplierAvailability.indicative_unit_price}`
                        : '-',
                      demand: evaluation.evaluated_demand_quantity,
                      moq: evaluation.applicable_moq,
                      version: evaluation.evaluation_version,
                      status: evaluation.evaluation_result,
                    }))
                  )}
                  columns={[
                    ['product', 'Product'],
                    ['supplierName', 'Supplier'],
                    ['indicativePrice', 'Indicative Price'],
                    ['demand', 'Evaluated Demand'],
                    ['moq', 'Applicable MOQ'],
                    ['version', 'Evaluation Version'],
                    ['status', 'Backend Result'],
                  ]}
                />
              </section>
            ))}
          </>
        )}
    </div>
  )
}

export default PurchasingLiveWorkspace
