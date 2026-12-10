import { useEffect, useRef, useState } from 'react'

import ManagementPage from '../../components/common/ManagementPage'
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/common/SearchFilterBar'
import WorkflowForm from '../../components/common/WorkflowForm'
import {
  getDiscrepancies,
  resolveDiscrepancy,
  getDeliveryNotifications,
  downloadDeliveryProof,
  getReceiptItems,
  approveReceiptItemForInvoice,
} from '../../services/api/deliveryApi'
import { hasRole, hasPermission } from '../../utils/authSession'

const RESOLUTION_OUTCOMES = [
  { value: 'REPLACEMENT_REQUIRED', label: 'Replacement Required' },
  { value: 'SHORTAGE_ACCEPTED', label: 'Shortage Accepted' },
  { value: 'SUPPLIER_DEDUCTION_RECOMMENDED', label: 'Supplier Deduction Recommended' },
]

function Records({ title, rows, columns, onRefresh, refreshSignal = 0 }) {
  const fields = columns.map(([key, label]) => ({
    key,
    label,
  }))

  return (
    <ManagementPage
      title={title}
      singular="Record"
      records={rows}
      columns={fields}
      fields={fields}
      canManage={false}
      onRefresh={onRefresh}
      refreshSignal={refreshSignal}
    />
  )
}

function DeliveryLiveWorkspace({ user, path, onLogout }) {
  const [discrepancies, setDiscrepancies] = useState([])
  const [discrepancyStatusFilter, setDiscrepancyStatusFilter] = useState('ALL')
  const [notifications, setNotifications] = useState([])
  const [notificationsError, setNotificationsError] = useState('')
  const [receiptData, setReceiptData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } })
  const [receiptsError, setReceiptsError] = useState('')
  const [receiptPage, setReceiptPage] = useState(1)
  const [receiptStatus, setReceiptStatus] = useState('')
  const [receiptPoInput, setReceiptPoInput] = useState('')
  const [receiptPoId, setReceiptPoId] = useState('')
  const [receiptSearchInput, setReceiptSearchInput] = useState('')
  const [receiptSearch, setReceiptSearch] = useState('')
  const [selectedReceiptId, setSelectedReceiptId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [proofBatchId, setProofBatchId] = useState('')
  const [proofPreview, setProofPreview] = useState(null)
  const [proofBusy, setProofBusy] = useState(false)
  const [proofError, setProofError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const pending = useRef(false)
  const loggedOutRef = useRef(false)
  const onLogoutRef = useRef(onLogout)

  useEffect(() => {
    onLogoutRef.current = onLogout
  }, [onLogout])

  function handleUnauthorized() {
    if (loggedOutRef.current) return
    loggedOutRef.current = true
    onLogoutRef.current?.()
  }

  const isPurchasing = hasRole(user, 'PURCHASING_OFFICER')
  const canViewDiscrepancies = isPurchasing && hasPermission(user, 'discrepancies.view')
  const canResolveDiscrepancies = isPurchasing && hasPermission(user, 'discrepancies.review')
  const canDownloadProof = isPurchasing && hasPermission(user, 'supplier_delivery_proof.read')
  const canApproveReceiptInvoice = isPurchasing && hasPermission(user, 'supplier_invoice_eligibility.approve')

  const isDiscrepancyPage = path === '/discrepancies'
  const canAccess = isDiscrepancyPage
    ? canViewDiscrepancies
    : canResolveDiscrepancies || canDownloadProof || canApproveReceiptInvoice

  useEffect(() => {
    return () => {
      if (proofPreview?.url) {
        URL.revokeObjectURL(proofPreview.url)
      }
    }
  }, [proofPreview])

  useEffect(() => {
    let active = true

    async function load() {
      if (!canAccess) {
        setLoading(false)
        return
      }

      try {
        const [discOutcome, noticeOutcome, receiptOutcome] = await Promise.allSettled([
          isDiscrepancyPage && canViewDiscrepancies
            ? getDiscrepancies()
            : Promise.resolve([]),
          canResolveDiscrepancies
            ? getDeliveryNotifications()
            : Promise.resolve([]),
          !isDiscrepancyPage && canApproveReceiptInvoice
            ? getReceiptItems({
                page: receiptPage,
                limit: 20,
                purchaseOrderId: receiptPoId,
                approvalStatus: receiptStatus,
                search: receiptSearch,
              })
            : Promise.resolve({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } }),
        ])

        if (!active) return

        const authExpired = [discOutcome, noticeOutcome, receiptOutcome].some(
          item => item.status === 'rejected' && item.reason?.status === 401
        )
        if (authExpired) {
          if (!loggedOutRef.current) {
            loggedOutRef.current = true
            onLogoutRef.current?.()
          }
          return
        }

        if (discOutcome.status === 'rejected') {
          setError(discOutcome.reason?.message || 'Unable to load discrepancy records.')
          return
        }

        setError('')
        setDiscrepancies(discOutcome.value)

        if (noticeOutcome.status === 'rejected') {
          setNotifications([])
          setNotificationsError(noticeOutcome.reason?.message || 'Unable to load delivery notifications.')
        } else {
          setNotifications(noticeOutcome.value)
          setNotificationsError('')
        }

        if (receiptOutcome.status === 'rejected') {
          setReceiptData({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } })
          setReceiptsError(receiptOutcome.reason?.message || 'Unable to load receipt items.')
        } else {
          setReceiptData(receiptOutcome.value)
          setReceiptsError('')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [
    canAccess,
    isDiscrepancyPage,
    canViewDiscrepancies,
    canResolveDiscrepancies,
    canApproveReceiptInvoice,
    receiptPage,
    receiptPoId,
    receiptStatus,
    receiptSearch,
    version,
  ])

  function refresh() {
    setDiscrepancyStatusFilter('ALL')
    setReceiptPage(1)
    setReceiptPoInput('')
    setReceiptPoId('')
    setReceiptSearchInput('')
    setReceiptSearch('')
    setReceiptStatus('')
    setLoading(true)
    setError('')
    setActionError('')
    setVersion(v => v + 1)
  }

  async function execute(operation, message) {
    if (loading || error || pending.current) {
      throw new Error('Operation is not currently available.')
    }

    pending.current = true
    setBusy(true)
    setSuccess('')
    setActionError('')

    try {
      const result = await operation()
      setSuccess(message)
      refresh()
      return result
    } catch (err) {
      if (err.status === 401) handleUnauthorized()
      setActionError(err.message || 'Action failed.')
      throw err
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function loadDeliveryProof(batchId, { triggerDownload = false } = {}) {
    if (!canDownloadProof || proofBusy || pending.current) return
    setProofBusy(true)
    setProofError('')
    setProofBatchId(String(batchId))
    try {
      const { blob, filename, contentType } = await downloadDeliveryProof(batchId)
      const url = URL.createObjectURL(blob)
      setProofPreview(prev => {
        if (prev?.url) URL.revokeObjectURL(prev.url)
        return {
          batchId: String(batchId),
          url,
          filename,
          contentType,
          isImage: String(contentType || '').toLowerCase().startsWith('image/'),
        }
      })
      if (triggerDownload) {
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
      }
      setSuccess(`Loaded delivery proof for batch #${batchId} (${filename}).`)
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized()
        return
      }
      setProofError(err.message || 'Unable to load delivery proof.')
    } finally {
      setProofBusy(false)
    }
  }

  if (!canAccess) {
    return (
      <section className="management-card">
        <h2>Access Denied</h2>
        <p>Required delivery or discrepancy permission is not available.</p>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="management-card" role="status">
        <p>Loading delivery records…</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="management-card">
        <div className="form-error" role="alert">
          {error}
        </div>
        <button type="button" className="secondary-button" onClick={refresh}>
          Retry
        </button>
      </section>
    )
  }

  const openDiscrepancyCount = discrepancies.filter(row => row.status === 'OPEN').length
  const resolvedDiscrepancyCount = discrepancies.filter(row => row.status === 'RESOLVED').length
  const filteredDiscrepancies = discrepancyStatusFilter === 'ALL'
    ? discrepancies
    : discrepancies.filter(row => row.status === discrepancyStatusFilter)

  const discrepancyRows = filteredDiscrepancies.map(row => ({
    id: row.discrepancy_id,
    poId: row.purchase_order_id,
    batchId: row.delivery_batch_id,
    shopId: row.shop_id,
    type: row.discrepancy_type,
    expected: row.quantity_expected,
    delivered: row.quantity_delivered,
    accepted: row.quantity_accepted,
    damaged: row.quantity_damaged,
    missing: row.quantity_missing,
    status: row.status,
  }))

  const notificationRows = notifications.map(row => ({
    id: row.id,
    title: row.title,
    type: row.source?.discrepancy_type || 'N/A',
    poId: row.source?.purchase_order_id ?? 'N/A',
    batchId: row.source?.delivery_batch_id ?? 'N/A',
    shopId: row.source?.shop_id ?? 'N/A',
    createdAt: row.created_at
      ? new Date(row.created_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
      : 'Not available',
  }))

  const selectedDiscrepancy = discrepancies.find(
    row => String(row.discrepancy_id) === String(selectedId)
  )

  return (
    <div className="management-page">
      {success && (
        <div className="readonly-notice" role="status">
          {success}
        </div>
      )}

      {actionError && (
        <div className="form-error" role="alert">
          {actionError}
        </div>
      )}

      <button type="button" className="secondary-button" disabled={busy} onClick={refresh}>
        Refresh Records
      </button>

      {isDiscrepancyPage && (
        <>
          <section className="management-card">
            <div className="management-toolbar">
              <label>
                Discrepancy Status{' '}
                <select
                  value={discrepancyStatusFilter}
                  onChange={event => setDiscrepancyStatusFilter(event.target.value)}
                >
                  <option value="ALL">All ({discrepancies.length})</option>
                  <option value="OPEN">Open ({openDiscrepancyCount})</option>
                  <option value="RESOLVED">Resolved ({resolvedDiscrepancyCount})</option>
                </select>
              </label>
              <span className="record-count" role="status">
                Open: {openDiscrepancyCount} · Resolved: {resolvedDiscrepancyCount}
              </span>
            </div>
            <ActiveFilterChips
              filters={discrepancyStatusFilter !== 'ALL'
                ? [{
                    key: 'discrepancyStatus',
                    label: `Discrepancy Status: ${discrepancyStatusFilter}`,
                    onRemove: () => setDiscrepancyStatusFilter('ALL'),
                  }]
                : []}
            />
          </section>

          <Records
            title="Delivery Discrepancies"
            rows={discrepancyRows}
            onRefresh={refresh}
            refreshSignal={version}
            columns={[
              ['id', 'Discrepancy ID'],
              ['poId', 'PO ID'],
              ['batchId', 'Batch ID'],
              ['shopId', 'Shop ID'],
              ['type', 'Type'],
              ['expected', 'Expected'],
              ['delivered', 'Delivered'],
              ['accepted', 'Accepted'],
              ['damaged', 'Damaged'],
              ['missing', 'Missing'],
              ['status', 'Status'],
            ]}
          />

          {canResolveDiscrepancies && (
            <section className="management-card">
              <div className="form-group">
                <label>
                  Select Discrepancy
                  <select
                    value={selectedId}
                    onChange={event => setSelectedId(event.target.value)}
                  >
                    <option value="">Select Discrepancy</option>
                    {filteredDiscrepancies.map(row => (
                      <option key={row.discrepancy_id} value={row.discrepancy_id}>
                        #{row.discrepancy_id} · {row.discrepancy_type} · {row.status} (Batch {row.delivery_batch_id})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          )}

          {selectedDiscrepancy && canResolveDiscrepancies && selectedDiscrepancy.status === 'OPEN' && (
            <WorkflowForm
              key={`resolve-${selectedDiscrepancy.discrepancy_id}`}
              title={`Resolve Discrepancy #${selectedDiscrepancy.discrepancy_id}`}
              description="Submit an authorised operational resolution for this open discrepancy."
              buttonLabel="Submit Resolution"
              fields={[
                {
                  key: 'outcome',
                  label: 'Operational Outcome',
                  type: 'select',
                  required: true,
                  options: RESOLUTION_OUTCOMES,
                },
                {
                  key: 'description',
                  label: 'Resolution Description',
                  type: 'textarea',
                  required: true,
                },
              ]}
              onSubmit={form => execute(
                () => resolveDiscrepancy(selectedDiscrepancy.discrepancy_id, form),
                `Discrepancy #${selectedDiscrepancy.discrepancy_id} resolved.`
              )}
            />
          )}

          {selectedDiscrepancy && selectedDiscrepancy.status !== 'OPEN' && (
            <div className="readonly-notice" role="status">
              Discrepancy #{selectedDiscrepancy.discrepancy_id} has status {selectedDiscrepancy.status} and is read-only.
            </div>
          )}

          {selectedDiscrepancy && canDownloadProof && selectedDiscrepancy.delivery_batch_id && (
            <section className="management-card">
              <h2>Delivery Proof Inspection</h2>
              <button
                type="button"
                className="secondary-button"
                disabled={busy || proofBusy}
                onClick={() => loadDeliveryProof(selectedDiscrepancy.delivery_batch_id, { triggerDownload: true })}
              >
                {proofBusy ? 'Loading Proof…' : `Preview & Download Proof (Batch #${selectedDiscrepancy.delivery_batch_id})`}
              </button>
              {proofError && <div className="form-error" role="alert">{proofError}</div>}
              {proofPreview && String(proofPreview.batchId) === String(selectedDiscrepancy.delivery_batch_id) && (
                <div style={{ marginTop: '0.75rem' }}>
                  {proofPreview.isImage && (
                    <img
                      src={proofPreview.url}
                      alt={`Delivery proof for batch #${proofPreview.batchId}`}
                      style={{ maxWidth: '100%', maxHeight: '320px', display: 'block', marginBottom: '0.5rem' }}
                    />
                  )}
                  <a href={proofPreview.url} download={proofPreview.filename} className="secondary-button">
                    Save {proofPreview.filename}
                  </a>
                </div>
              )}
            </section>
          )}

          {selectedDiscrepancy && canApproveReceiptInvoice && selectedDiscrepancy.shop_receipt_item_id && (
            <section className="management-card">
              <h2>Receipt Invoice Eligibility Approval</h2>
              <p>
                Receipt Item #{selectedDiscrepancy.shop_receipt_item_id} · Accepted Quantity: {selectedDiscrepancy.quantity_accepted}
              </p>
              {Number(selectedDiscrepancy.quantity_accepted) > 0 ? (
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => execute(
                    () => approveReceiptItemForInvoice(selectedDiscrepancy.shop_receipt_item_id),
                    `Receipt item #${selectedDiscrepancy.shop_receipt_item_id} approved for supplier invoice processing.`
                  )}
                >
                  {busy ? 'Approving…' : `Approve Receipt Item #${selectedDiscrepancy.shop_receipt_item_id} for Invoice`}
                </button>
              ) : (
                <div className="readonly-notice">
                  Awaiting Shop Owner accepted receipt quantity (&gt; 0) before invoice eligibility approval.
                </div>
              )}
            </section>
          )}
        </>
      )}

      {!isDiscrepancyPage && (
        <>
          <div className="readonly-notice">
            Delivery batch listing and carrier tracking are not exposed for Association officers in the current backend. Shop receipt confirmation is performed exclusively by Shop Owners.
          </div>

          {canResolveDiscrepancies && notificationsError && (
            <section className="management-card">
              <div className="form-error" role="alert">{notificationsError}</div>
              <button type="button" className="secondary-button" onClick={refresh}>
                Retry
              </button>
            </section>
          )}

          {canResolveDiscrepancies && !notificationsError && (
            <Records
              title="Delivery Discrepancy Notifications"
              rows={notificationRows}
              columns={[
                ['id', 'Notification ID'],
                ['title', 'Title'],
                ['type', 'Discrepancy Type'],
                ['poId', 'PO ID'],
                ['batchId', 'Batch ID'],
                ['shopId', 'Shop ID'],
                ['createdAt', 'Created At'],
              ]}
            />
          )}

          {canDownloadProof && (
            <section className="management-card">
              <h2>Proof of Delivery Preview &amp; Download</h2>
              {proofError && <div className="form-error" role="alert">{proofError}</div>}
              <form
                onSubmit={event => {
                  event.preventDefault()
                  loadDeliveryProof(proofBatchId, { triggerDownload: false })
                }}
              >
                <div className="form-group">
                  <label>
                    Delivery Batch ID
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={proofBatchId}
                      onChange={event => setProofBatchId(event.target.value)}
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="submit" className="primary-button" disabled={busy || proofBusy}>
                    {proofBusy ? 'Loading…' : 'Preview Proof'}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy || proofBusy || !proofBatchId}
                    onClick={() => loadDeliveryProof(proofBatchId, { triggerDownload: true })}
                  >
                    Download Proof
                  </button>
                  {proofPreview && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setProofPreview(null)}
                    >
                      Clear Preview
                    </button>
                  )}
                </div>
              </form>
              {proofPreview && (
                <div style={{ marginTop: '1rem' }}>
                  <p>
                    <strong>Batch #{proofPreview.batchId}</strong> · {proofPreview.filename} ({proofPreview.contentType})
                  </p>
                  {proofPreview.isImage ? (
                    <img
                      src={proofPreview.url}
                      alt={`Delivery proof for batch #${proofPreview.batchId}`}
                      style={{ maxWidth: '100%', maxHeight: '360px', display: 'block', marginBottom: '0.5rem' }}
                    />
                  ) : (
                    <p>Preview unavailable for this file type; use the download link below.</p>
                  )}
                  <a href={proofPreview.url} download={proofPreview.filename} className="secondary-button">
                    Download {proofPreview.filename}
                  </a>
                </div>
              )}
            </section>
          )}
          {canApproveReceiptInvoice && (
            <>
              <section className="management-card">
                <h2>Receipt Invoice Approval Queue</h2>
                {receiptsError && (
                  <div className="form-error" role="alert">
                    {receiptsError}{' '}
                    <button type="button" className="secondary-button" onClick={refresh}>
                      Retry
                    </button>
                  </div>
                )}
                <form
                  className="management-toolbar"
                  onSubmit={event => {
                    event.preventDefault()
                    setReceiptPage(1)
                    setReceiptPoId(receiptPoInput.trim())
                    setReceiptSearch(receiptSearchInput.trim())
                  }}
                >
                  <label>
                    PO ID{' '}
                    <ClearableSearchInput
                      type="number"
                      min={1}
                      step={1}
                      className=""
                      wrapClassName="bl-search-wrap-number"
                      ariaLabel="PO ID"
                      clearAriaLabel="Clear PO ID filter"
                      value={receiptPoInput}
                      onChange={event => setReceiptPoInput(event.target.value)}
                      onClear={() => {
                        setReceiptPoInput('')
                        if (receiptPoId !== '') {
                          setReceiptPage(1)
                          setReceiptPoId('')
                        }
                      }}
                    />
                  </label>
                  <ClearableSearchInput
                    ariaLabel="Search receipts"
                    placeholder="Search PO #, Receipt #, Shop, Product..."
                    value={receiptSearchInput}
                    maxLength={100}
                    onChange={event => setReceiptSearchInput(event.target.value)}
                    onClear={() => {
                      setReceiptSearchInput('')
                      if (receiptSearch !== '') {
                        setReceiptPage(1)
                        setReceiptSearch('')
                      }
                    }}
                  />
                  <label>
                    Approval Status{' '}
                    <select
                      value={receiptStatus}
                      onChange={event => {
                        setReceiptPage(1)
                        setReceiptStatus(event.target.value)
                      }}
                    >
                      <option value="">All eligible receipts</option>
                      <option value="PENDING_APPROVAL">Pending Approval</option>
                      <option value="APPROVED">Approved</option>
                    </select>
                  </label>
                  <button type="submit" className="secondary-button" disabled={busy}>
                    Filter
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    onClick={() => {
                      setReceiptPage(1)
                      setReceiptPoInput('')
                      setReceiptPoId('')
                      setReceiptSearchInput('')
                      setReceiptSearch('')
                      setReceiptStatus('')
                    }}
                  >
                    Reset Filters
                  </button>
                </form>
                <ActiveFilterChips
                  filters={[
                    ...(receiptPoId ? [{
                      key: 'poId',
                      label: `PO ID: ${receiptPoId}`,
                      onRemove: () => {
                        setReceiptPage(1)
                        setReceiptPoInput('')
                        setReceiptPoId('')
                      },
                    }] : []),
                    ...(receiptSearch ? [{
                      key: 'receiptSearch',
                      label: `Search: "${receiptSearch}"`,
                      onRemove: () => {
                        setReceiptPage(1)
                        setReceiptSearchInput('')
                        setReceiptSearch('')
                      },
                    }] : []),
                    ...(receiptStatus ? [{
                      key: 'receiptStatus',
                      label: `Approval: ${receiptStatus}`,
                      onRemove: () => {
                        setReceiptPage(1)
                        setReceiptStatus('')
                      },
                    }] : []),
                  ]}
                  onResetAll={() => {
                    setReceiptPage(1)
                    setReceiptPoInput('')
                    setReceiptPoId('')
                    setReceiptSearchInput('')
                    setReceiptSearch('')
                    setReceiptStatus('')
                  }}
                />
                {!receiptsError && receiptData.items.length === 0 && (receiptPoId || receiptSearch || receiptStatus) && (
                  <EmptyFilterActions
                    hasSearch={Boolean(receiptSearch || receiptSearchInput.trim())}
                    hasFilters={Boolean(receiptPoId || receiptStatus)}
                    onClearSearch={() => {
                      setReceiptPage(1)
                      setReceiptSearchInput('')
                      setReceiptSearch('')
                    }}
                    onResetFilters={() => {
                      setReceiptPage(1)
                      setReceiptPoInput('')
                      setReceiptPoId('')
                      setReceiptSearchInput('')
                      setReceiptSearch('')
                      setReceiptStatus('')
                    }}
                  />
                )}
              </section>

              <Records
                title="Confirmed Receipt Items"
                onRefresh={refresh}
                refreshSignal={version}
                rows={receiptData.items.map(row => ({
                  id: row.receipt_item_id,
                  receiptNumber: row.receipt_number,
                  poNumber: row.po_number,
                  batchId: row.delivery_batch_id,
                  shop: `${row.shop_code} · ${row.shop_name}`,
                  product: row.product_name,
                  delivered: row.quantity_delivered,
                  accepted: row.quantity_accepted,
                  approvalStatus: row.approval_status === 'APPROVED' ? 'Approved' : 'Pending Approval',
                  approvedAt: row.approved_at
                    ? new Date(row.approved_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
                    : '—',
                }))}
                columns={[
                  ['id', 'Receipt Item ID'],
                  ['receiptNumber', 'Receipt #'],
                  ['poNumber', 'PO #'],
                  ['batchId', 'Batch ID'],
                  ['shop', 'Shop'],
                  ['product', 'Product'],
                  ['delivered', 'Delivered'],
                  ['accepted', 'Accepted'],
                  ['approvalStatus', 'Approval Status'],
                  ['approvedAt', 'Approved At'],
                ]}
              />

              <section className="management-card">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy || receiptPage <= 1}
                  onClick={() => setReceiptPage(p => Math.max(1, p - 1))}
                >
                  Previous
                </button>{' '}
                <span>
                  Page {receiptData.pagination.page} of {receiptData.pagination.totalPages} ({receiptData.pagination.total} items)
                </span>{' '}
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy || receiptPage >= receiptData.pagination.totalPages}
                  onClick={() => setReceiptPage(p => p + 1)}
                >
                  Next
                </button>
              </section>

              {receiptData.items.length > 0 && (
                <section className="management-card">
                  <div className="form-group">
                    <label>
                      Select Receipt Item to Approve
                      <select
                        value={selectedReceiptId}
                        onChange={event => setSelectedReceiptId(event.target.value)}
                      >
                        <option value="">Select Receipt Item</option>
                        {receiptData.items.map(row => (
                          <option key={row.receipt_item_id} value={row.receipt_item_id}>
                            #{row.receipt_item_id} · {row.po_number} · Batch #{row.delivery_batch_id} · {row.shop_name} · {row.product_name} ({row.approval_status})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {(() => {
                    const selectedReceipt = receiptData.items.find(
                      item => String(item.receipt_item_id) === String(selectedReceiptId)
                    )
                    if (!selectedReceipt) return null
                    return (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        {canDownloadProof && selectedReceipt.delivery_batch_id && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={busy || proofBusy}
                            onClick={() => loadDeliveryProof(selectedReceipt.delivery_batch_id, { triggerDownload: false })}
                          >
                            Preview Batch #{selectedReceipt.delivery_batch_id} Proof
                          </button>
                        )}
                        {selectedReceipt.approval_status === 'APPROVED' ? (
                          <div className="readonly-notice">
                            Receipt item #{selectedReceipt.receipt_item_id} is already approved for supplier invoice processing.
                          </div>
                        ) : Number(selectedReceipt.quantity_accepted) <= 0 ? (
                          <div className="readonly-notice">
                            Awaiting Shop Owner accepted receipt quantity (&gt; 0) before invoice eligibility approval.
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="primary-button"
                            disabled={busy}
                            onClick={() => execute(
                              () => approveReceiptItemForInvoice(selectedReceipt.receipt_item_id),
                              `Receipt item #${selectedReceipt.receipt_item_id} approved for supplier invoice processing.`
                            )}
                          >
                            {busy ? 'Approving…' : `Approve Receipt Item #${selectedReceipt.receipt_item_id} for Invoice`}
                          </button>
                        )}
                      </div>
                    )
                  })()}
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export default DeliveryLiveWorkspace
