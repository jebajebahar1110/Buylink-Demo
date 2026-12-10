import FinanceClarifications from './FinanceClarifications.jsx'
import { useEffect, useRef, useState } from 'react'

import ManagementPage from '../../components/common/ManagementPage'
import { ClearableSearchInput } from '../../components/common/SearchFilterBar'
import WorkflowForm from '../../components/common/WorkflowForm'
import {
  getShopAdvances,
  getFinanceDeliveryHandoffs,
  getFinancePayments,
  getPoInvoices,
  getPoReconciliations,
  getInvoiceComparison,
  reviewSupplierInvoice,
  recordSupplierPayment,
  verifySupplierPayment,
  publishSupplierPayment,
  calculateShopLiabilities,
  verifyShopPayment,
  verifyShopAdvancePayment,
  escalateOverdueShopAdvances,
  getExcessShopAdvances,
  createShopAdvanceExcessRequest,
  recordCommitteeExcessReview,
  decideShopAdvanceExcessRequest,
  applyShopAdvanceAdjustment,
  executeShopAdvanceRefund,
  verifyShopAdvanceRefund,
} from '../../services/api/financeApi'
import { hasRole, hasPermission } from '../../utils/authSession'

const REJECTION_REASONS = [
  { value: 'INCORRECT_DETAILS', label: 'Incorrect Details' },
  { value: 'QUANTITY_MISMATCH', label: 'Quantity Mismatch' },
  { value: 'INVALID_REFERENCE', label: 'Invalid Reference' },
  { value: 'DOCUMENT_REQUIRED', label: 'Document Required' },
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

function PaymentDirectory({ kind, onLogout, refresh }) {
  const [offset, setOffset] = useState(0)
  const [localRefresh, setLocalRefresh] = useState(0)
  const [state, setState] = useState({ kind: '', offset: -1, refresh: null, localRefresh: -1, data: null, error: '' })
  const loading =
    state.kind !== kind ||
    state.offset !== offset ||
    state.refresh !== refresh ||
    state.localRefresh !== localRefresh
  const data = state.data
  const error = state.error

  useEffect(() => {
    let active = true
    getFinancePayments(kind, offset)
      .then(result => {
        if (active) setState({ kind, offset, refresh, localRefresh, data: result, error: '' })
      })
      .catch(err => {
        if (!active) return
        if (err.status === 401) onLogout?.()
        else setState({ kind, offset, refresh, localRefresh, data: null, error: err.message || 'Unable to load payments.' })
      })
    return () => { active = false }
  }, [kind, offset, onLogout, refresh, localRefresh])

  const supplier = kind === 'supplier'
  const title = supplier ? 'Supplier Payments' : 'Shop Payments'
  return (
    <section aria-label={title}>
      {loading && <p role="status">Loading {title.toLowerCase()}…</p>}
      {error && <p role="alert">{error}</p>}
      {data && !loading && !error && (
        <Records
          title={title}
          rows={data.items}
          onRefresh={() => {
            setOffset(0)
            setLocalRefresh(value => value + 1)
          }}
          refreshSignal={localRefresh}
          columns={[
            ['id', 'Payment ID'],
            [supplier ? 'supplier_name' : 'shop_name', supplier ? 'Supplier' : 'Shop'],
            [supplier ? 'payment_number' : 'transaction_number', 'Reference'],
            ['payment_amount', 'Amount (LKR)'],
            ['payment_date', 'Date'],
            ['verification_status', 'Status'],
          ]}
        />
      )}
      {data && (
        <>
          <button type="button" disabled={loading || offset === 0} onClick={() => setOffset(offset - 50)}>Previous {kind} payments</button>
          <button type="button" disabled={loading || offset + 50 >= data.pagination.total} onClick={() => setOffset(offset + 50)}>Next {kind} payments</button>
        </>
      )}
    </section>
  )
}

function VerifySupplierPaymentForm({ busy, onVerify }) {
  const [open, setOpen] = useState(false)
  const [paymentId, setPaymentId] = useState('')
  const [paymentNumber, setPaymentNumber] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [evidenceReviewed, setEvidenceReviewed] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  function resetForm() {
    setPaymentId('')
    setPaymentNumber('')
    setPaymentAmount('')
    setEvidenceReviewed(false)
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const cleanId = String(paymentId).trim()
    const numId = Number(cleanId)
    if (!cleanId || !Number.isFinite(numId) || numId < 1) {
      setFormError('Supplier Payment ID is required.')
      return
    }
    if (!String(paymentNumber).trim()) {
      setFormError('Payment Reference Number is required.')
      return
    }
    if (!String(paymentAmount).trim()) {
      setFormError('Payment Amount (LKR) is required.')
      return
    }
    if (!evidenceReviewed) {
      setFormError('Confirm that payment evidence has been reviewed.')
      return
    }
    if (!window.confirm('Confirm verify supplier payment?')) {
      return
    }

    setSaving(true)
    try {
      await onVerify({
        paymentId: cleanId,
        paymentNumber: paymentNumber.trim(),
        paymentAmount: paymentAmount.trim(),
        evidenceReviewed,
      })
      resetForm()
      setOpen(false)
    } catch (err) {
      setFormError(err.message || 'Unable to complete operation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="management-card workflow-card">
      <div className="workflow-heading">
        <div>
          <h2>Verify Supplier Payment</h2>
          <p>Verify a pending supplier payment after confirming reference and amount evidence.</p>
        </div>
        {!open && (
          <button
            className="primary-button"
            type="button"
            disabled={busy}
            onClick={() => {
              resetForm()
              setOpen(true)
            }}
          >
            Verify Supplier Payment
          </button>
        )}
      </div>

      {open && (
        <form className="management-form workflow-form" aria-busy={saving} onSubmit={handleSubmit}>
          <div className="workflow-grid">
            <div className="form-group workflow-input-group">
              <label>
                Supplier Payment ID *
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  disabled={saving || busy}
                  value={paymentId}
                  onChange={event => {
                    setPaymentId(event.target.value)
                    setFormError('')
                  }}
                />
              </label>
            </div>
            <div className="form-group workflow-input-group">
              <label>
                Payment Reference Number *
                <input
                  type="text"
                  required
                  disabled={saving || busy}
                  value={paymentNumber}
                  onChange={event => {
                    setPaymentNumber(event.target.value)
                    setFormError('')
                  }}
                />
              </label>
            </div>
            <div className="form-group workflow-input-group">
              <label>
                Payment Amount (LKR) *
                <input
                  type="text"
                  required
                  disabled={saving || busy}
                  value={paymentAmount}
                  onChange={event => {
                    setPaymentAmount(event.target.value)
                    setFormError('')
                  }}
                />
              </label>
            </div>
            <div className="form-group workflow-input-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  name="evidenceReviewed"
                  required
                  disabled={saving || busy}
                  checked={evidenceReviewed}
                  onChange={event => {
                    setEvidenceReviewed(event.target.checked)
                    setFormError('')
                  }}
                />
                <span>Confirm payment evidence has been reviewed *</span>
              </label>
            </div>
          </div>

          {formError && (
            <div className="form-error" role="alert">
              {formError}
            </div>
          )}

          <div className="modal-actions">
            <button
              className="secondary-button"
              type="button"
              disabled={saving}
              onClick={() => {
                resetForm()
                setOpen(false)
              }}
            >
              Cancel
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={saving || busy}
            >
              {saving ? 'Processing...' : 'Confirm'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function FinanceLiveWorkspace({ user, path, onLogout }) {
  const [handoffs, setHandoffs] = useState([])
  const [handoffLoading, setHandoffLoading] = useState(false)
  const [handoffError, setHandoffError] = useState('')
  const [handoffReloadKey, setHandoffReloadKey] = useState(0)
  const [poRefreshSignal, setPoRefreshSignal] = useState(0)

  const [shopAdvances, setShopAdvances] = useState([])
  const [shopAdvancesPagination, setShopAdvancesPagination] = useState({ total: 0, limit: 50, offset: 0 })
  const [shopAdvancesLoading, setShopAdvancesLoading] = useState(false)
  const [shopAdvancesError, setShopAdvancesError] = useState('')
  const [advanceRemarksById, setAdvanceRemarksById] = useState({})
  const [advanceActionLoadingId, setAdvanceActionLoadingId] = useState('')
  const [slaSweepLoading, setSlaSweepLoading] = useState(false)
  const [slaSweepMessage, setSlaSweepMessage] = useState('')
  const [excessAdvances, setExcessAdvances] = useState([])
  const [excessActionError, setExcessActionError] = useState('')
  const [excessActionSuccess, setExcessActionSuccess] = useState('')
  const [committeeDrafts, setCommitteeDrafts] = useState({})
  const [targetPoByReqId, setTargetPoByReqId] = useState({})
  const [refundDraftByReqId, setRefundDraftByReqId] = useState({})
  const [excessRequestRemarksByAdvanceId, setExcessRequestRemarksByAdvanceId] = useState({})
  const [excessDecisionRemarksByReqId, setExcessDecisionRemarksByReqId] = useState({})
  const [refundVerifyRemarksById, setRefundVerifyRemarksById] = useState({})

  const [poIdInput, setPoIdInput] = useState('')
  const [activePoId, setActivePoId] = useState('')
  const [invoices, setInvoices] = useState([])
  const [reconciliations, setReconciliations] = useState([])
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('')
  const [comparison, setComparison] = useState(null)
  const [comparisonLoading, setComparisonLoading] = useState(false)
  const [comparisonError, setComparisonError] = useState('')
  const [liabilities, setLiabilities] = useState([])
  const [recentPayments, setRecentPayments] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const loggedOutRef = useRef(false)

  function handleUnauthorized() {
    if (loggedOutRef.current) return
    loggedOutRef.current = true
    onLogout?.()
  }

  const isFinance = hasRole(user, 'FINANCE_OFFICER')
  const isCommittee = hasRole(user, 'ASSOCIATION_COMMITTEE')
  const canViewInvoices = isFinance && hasPermission(user, 'supplier_invoices.view')
  const canVerifyInvoices = isFinance && hasPermission(user, 'supplier_invoices.verify')
  const canViewReconciliations = isFinance && hasPermission(user, 'reconciliation.view')
  const canManageReconciliations = isFinance && hasPermission(user, 'reconciliation.manage')
  const canManageSupplierPayments = isFinance && hasPermission(user, 'supplier_payments.manage')
  const canViewSupplierPayments = isFinance && hasPermission(user, 'supplier_payments.view')
  const canViewShopPayments = isFinance && hasPermission(user, 'shop_payments.view')
  const canVerifyShopPayments = isFinance && hasPermission(user, 'shop_payments.verify')
  const canViewShopAdvances = (isFinance || isCommittee) && hasPermission(user, 'shop_advances.view')
  const canCommitteeReview = isCommittee && hasPermission(user, 'shop_advances.committee_review')
  const canExcessRequest = isFinance && hasPermission(user, 'shop_advances.excess.request')
  const canExcessDecide = isFinance && hasPermission(user, 'shop_advances.excess.decide')
  const canAdjustmentApply = isFinance && hasPermission(user, 'shop_advances.adjustment.apply')
  const canRefundExecute = isFinance && hasPermission(user, 'shop_advances.refund.execute')
  const canRefundVerify = isFinance && hasPermission(user, 'shop_advances.refund.verify')

  const isInvoicesPage = path === '/invoices'
  const isShopAdvancesPage = path === '/shop-advances'
  const canAccess = isInvoicesPage
    ? canViewInvoices || canViewReconciliations
    : isShopAdvancesPage
      ? canViewShopAdvances
      : canViewSupplierPayments || canViewShopPayments || canManageSupplierPayments || canVerifyShopPayments || canManageReconciliations

  useEffect(() => {
    let active = true

    async function loadHandoffs() {
      if (!isInvoicesPage || !canVerifyInvoices) return
      setHandoffLoading(true)
      try {
        const rows = await getFinanceDeliveryHandoffs()
        if (active) {
          setHandoffs(rows)
          setHandoffError('')
        }
      } catch (err) {
        if (!active) return
        if (err.status === 401) {
          onLogout()
          return
        }
        setHandoffError(err.message || 'Unable to load delivery handoffs.')
      } finally {
        if (active) setHandoffLoading(false)
      }
    }

    loadHandoffs()
    return () => {
      active = false
    }
  }, [isInvoicesPage, canVerifyInvoices, onLogout, handoffReloadKey])

  useEffect(() => {
    let active = true

    async function loadShopAdvances() {
      if (!isShopAdvancesPage || !canViewShopAdvances) return
      setShopAdvancesLoading(true)
      try {
        const [advData, excessData] = await Promise.all([
          isFinance ? getShopAdvances({ limit: 50, offset: 0 }) : Promise.resolve({ items: [], pagination: { total: 0, limit: 50, offset: 0 } }),
          getExcessShopAdvances(),
        ])
        if (active) {
          setShopAdvances(advData.items || [])
          setShopAdvancesPagination(advData.pagination || { total: 0, limit: 50, offset: 0 })
          setExcessAdvances(excessData.items || [])
          setShopAdvancesError('')
        }
      } catch (err) {
        if (!active) return
        if (err.status === 401) {
          onLogout()
          return
        }
        setShopAdvancesError(err.message || 'Unable to load shop advances.')
      } finally {
        if (active) setShopAdvancesLoading(false)
      }
    }

    loadShopAdvances()
    return () => {
      active = false
    }
  }, [isShopAdvancesPage, canViewShopAdvances, isFinance, onLogout])

  async function loadPoFinance(orderId) {
    const cleanId = String(orderId ?? '').trim()
    if (!cleanId) return
    setPoIdInput(cleanId)
    setLoading(true)
    setError('')
    setActionError('')
    setComparison(null)
    setComparisonError('')
    setSelectedInvoiceId('')
    try {
      const [invRows, recRows] = await Promise.all([
        canViewInvoices ? getPoInvoices(cleanId) : Promise.resolve([]),
        canViewReconciliations ? getPoReconciliations(cleanId) : Promise.resolve([]),
      ])
      setInvoices(invRows)
      setReconciliations(recRows)
      setActivePoId(cleanId)
      setPoRefreshSignal(value => value + 1)
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized()
        return
      }
      setInvoices([])
      setReconciliations([])
      setError(err.message || 'Unable to load purchase order financial records.')
    } finally {
      setLoading(false)
    }
  }

  async function loadComparison(invoiceId) {
    setSelectedInvoiceId(invoiceId)
    setComparison(null)
    setComparisonError('')
    if (!invoiceId || !activePoId || !canViewReconciliations) return
    setComparisonLoading(true)
    try {
      setComparison(await getInvoiceComparison(activePoId, invoiceId))
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized()
        return
      }
      setComparisonError(err.message || 'Unable to load invoice comparison.')
    } finally {
      setComparisonLoading(false)
    }
  }

  async function execute(operation, message, onSuccess) {
    if (pending.current) {
      throw new Error('Operation is already in progress.')
    }

    pending.current = true
    setBusy(true)
    setSuccess('')
    setActionError('')

    try {
      const result = await operation()
      setSuccess(message)
      if (onSuccess) await onSuccess(result)
      return result
    } catch (err) {
      if (err.status === 401) handleUnauthorized()
      setActionError(err.message || 'Finance operation failed.')
      throw err
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  if (!canAccess) {
    return (
      <section className="management-card">
        <h2>Access Denied</h2>
        <p>Required finance permission is not available.</p>
      </section>
    )
  }

  const selectedInvoice = invoices.find(
    row => String(row.id) === String(selectedInvoiceId)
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

      {isInvoicesPage && (
        <>
          {canVerifyInvoices && (
            <>
              {handoffLoading && <p role="status">Loading delivery-to-finance handoffs…</p>}
              {handoffError && <div className="form-error" role="alert">{handoffError}</div>}
              {!handoffLoading && !handoffError && (
                <>
                  <Records
                    title="Delivery-to-Finance Handoffs"
                    onRefresh={() => {
                      setHandoffError('')
                      setHandoffReloadKey(value => value + 1)
                    }}
                    refreshSignal={handoffReloadKey}
                    rows={handoffs.map(row => ({
                      id: row.id,
                      title: row.title,
                      poId: row.source?.purchase_order_id ?? 'N/A',
                      discrepancyId: row.source?.discrepancy_id ?? 'N/A',
                      outcome: row.source?.outcome || 'N/A',
                      createdAt: row.created_at
                        ? new Date(row.created_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
                        : 'Not available',
                    }))}
                    columns={[
                      ['id', 'Handoff ID'],
                      ['title', 'Title'],
                      ['poId', 'PO ID'],
                      ['discrepancyId', 'Discrepancy ID'],
                      ['outcome', 'Outcome'],
                      ['createdAt', 'Created At'],
                    ]}
                  />
                  {handoffs.some(row => row.source?.purchase_order_id) && (
                    <section className="management-card">
                      <h3>Quick Load Handoff Purchase Order</h3>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {[...new Set(handoffs.map(row => row.source?.purchase_order_id).filter(Boolean))].map(handoffPoId => (
                          <button
                            key={String(handoffPoId)}
                            type="button"
                            className="secondary-button"
                            disabled={loading || busy}
                            onClick={() => loadPoFinance(handoffPoId)}
                          >
                            Load PO #{handoffPoId}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </>
          )}

          <section className="management-card">
            <h2>Load Purchase Order Financial Records</h2>
            <form
              onSubmit={event => {
                event.preventDefault()
                loadPoFinance(poIdInput.trim())
              }}
            >
              <div className="form-group">
                <label>
                  Purchase Order ID
                  <ClearableSearchInput
                    type="number"
                    min={1}
                    step={1}
                    required
                    className=""
                    wrapClassName="bl-search-wrap-number"
                    ariaLabel="Purchase Order ID"
                    clearAriaLabel="Clear Purchase Order ID"
                    value={poIdInput}
                    onChange={event => setPoIdInput(event.target.value)}
                    onClear={() => setPoIdInput('')}
                  />
                </label>
              </div>
              <button type="submit" className="primary-button" disabled={loading || busy}>
                {loading ? 'Loading…' : 'Load PO Invoices & Reconciliations'}
              </button>
            </form>
            {error && <div className="form-error" role="alert">{error}</div>}
          </section>

          {activePoId && !loading && !error && (
            <>
              {canViewInvoices && (
                <Records
                  title={`Supplier Invoices (PO #${activePoId})`}
                  onRefresh={() => loadPoFinance(activePoId)}
                  refreshSignal={poRefreshSignal}
                  rows={invoices.map(row => ({
                    id: row.id,
                    invoiceNumber: row.invoice_number,
                    supplierId: row.supplier_organization_id,
                    invoiceDate: row.invoice_date,
                    invoiceTotal: row.invoice_total,
                    verifiedTotal: row.verified_total ?? 'Pending',
                    status: row.invoice_status,
                    current: row.is_current ? 'Yes' : 'No',
                  }))}
                  columns={[
                    ['id', 'Invoice ID'],
                    ['invoiceNumber', 'Invoice Number'],
                    ['supplierId', 'Supplier ID'],
                    ['invoiceDate', 'Invoice Date'],
                    ['invoiceTotal', 'Declared Total (LKR)'],
                    ['verifiedTotal', 'Verified Total (LKR)'],
                    ['status', 'Status'],
                    ['current', 'Current'],
                  ]}
                />
              )}

              {canViewReconciliations && (
                <Records
                  title={`PO Financial Reconciliations (PO #${activePoId})`}
                  onRefresh={() => loadPoFinance(activePoId)}
                  refreshSignal={poRefreshSignal}
                  rows={reconciliations.map(row => ({
                    id: row.id,
                    number: row.reconciliation_number,
                    invoiceId: row.supplier_invoice_id,
                    ordered: row.ordered_value,
                    invoiced: row.invoiced_value,
                    accepted: row.accepted_value ?? 'N/A',
                    reconciled: row.reconciled_value,
                    status: row.reconciliation_status,
                  }))}
                  columns={[
                    ['number', 'Reconciliation #'],
                    ['invoiceId', 'Invoice ID'],
                    ['ordered', 'Ordered Value'],
                    ['invoiced', 'Invoiced Value'],
                    ['accepted', 'Accepted Value'],
                    ['reconciled', 'Reconciled Value'],
                    ['status', 'Status'],
                  ]}
                />
              )}

              {invoices.length > 0 && (
                <section className="management-card">
                  <div className="form-group">
                    <label>
                      Select Supplier Invoice
                      <select
                        value={selectedInvoiceId}
                        onChange={event => loadComparison(event.target.value)}
                      >
                        <option value="">Select Supplier Invoice</option>
                        {invoices.map(row => (
                          <option key={row.id} value={row.id}>
                            #{row.id} · {row.invoice_number} · {row.invoice_status} (LKR {row.invoice_total})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>
              )}

              {comparisonLoading && (
                <section className="management-card" role="status">
                  <p>Loading invoice comparison…</p>
                </section>
              )}

              {comparisonError && (
                <section className="management-card">
                  <div className="form-error" role="alert">{comparisonError}</div>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={comparisonLoading}
                    onClick={() => loadComparison(selectedInvoiceId)}
                  >
                    Retry Comparison
                  </button>
                </section>
              )}

              {comparison && !comparisonLoading && !comparisonError && (
                <Records
                  title={`Invoice #${comparison.supplier_invoice_id} Comparison (Declared: LKR ${comparison.declared_invoice_total} | Net Paid: LKR ${comparison.payments?.net_verified_allocations ?? '0.00'})`}
                  onRefresh={() => selectedInvoiceId && loadComparison(selectedInvoiceId)}
                  rows={(comparison.items || []).map(item => ({
                    id: item.purchase_order_item_id,
                    ordered: item.ordered_quantity,
                    received: item.received_quantity,
                    accepted: item.accepted_quantity,
                    invoiced: item.invoiced_quantity,
                    diff: item.accepted_less_invoiced,
                    unitPrice: item.purchase_order_unit_price,
                  }))}
                  columns={[
                    ['id', 'PO Item ID'],
                    ['ordered', 'Ordered Qty'],
                    ['received', 'Received Qty'],
                    ['accepted', 'Accepted Qty'],
                    ['invoiced', 'Invoiced Qty'],
                    ['diff', 'Accepted - Invoiced'],
                    ['unitPrice', 'PO Unit Price'],
                  ]}
                />
              )}

              {selectedInvoice?.ledger_balances && canVerifyInvoices && (
                <FinanceClarifications key={JSON.stringify([user.associationId, user.id, selectedInvoice.id])}
                  invoice={selectedInvoice} comparison={comparison} user={user} onLogout={onLogout} />
              )}

              {selectedInvoice && !selectedInvoice.ledger_balances && (
                <div className="readonly-notice" role="note">
                  Invoice #{selectedInvoice.invoice_number} is not ledger-enrolled (SupplierInvoiceLedgerVersions).
                  Line-level PD-027 clarifications apply only to ledger-enrolled invoices; legacy whole-invoice
                  Verify/Reject remains active for this invoice.
                </div>
              )}

              {selectedInvoice &&
                !selectedInvoice.ledger_balances &&
                (selectedInvoice.invoice_status !== 'SUBMITTED' || Number(selectedInvoice.is_current) !== 1) && (
                  <div className="readonly-notice" role="status">
                    Invoice #{selectedInvoice.invoice_number} is {selectedInvoice.invoice_status}
                    {Number(selectedInvoice.is_current) !== 1 ? ' (superseded)' : ''}. Review actions apply only to current SUBMITTED invoices.
                  </div>
                )}

              {selectedInvoice &&
                !selectedInvoice.ledger_balances &&
                canVerifyInvoices &&
                selectedInvoice.invoice_status === 'SUBMITTED' &&
                Number(selectedInvoice.is_current) === 1 && (
                  <>
                    <WorkflowForm
                      key={`verify-${selectedInvoice.id}`}
                      title={`Verify Invoice #${selectedInvoice.invoice_number}`}
                      description="Confirm that shop receipt and delivery comparison evidence match the submitted invoice."
                      buttonLabel="Verify Invoice"
                      fields={[]}
                      onSubmit={() => execute(
                        () => reviewSupplierInvoice(selectedInvoice.id, { decision: 'VERIFY' }),
                        `Invoice #${selectedInvoice.invoice_number} verified.`,
                        () => loadPoFinance(activePoId)
                      )}
                    />
                    <WorkflowForm
                      key={`reject-${selectedInvoice.id}`}
                      title={`Reject Invoice #${selectedInvoice.invoice_number}`}
                      description="Reject the submitted supplier invoice with an approved reason code."
                      buttonLabel="Reject Invoice"
                      fields={[
                        {
                          key: 'reasonCode',
                          label: 'Rejection Reason Code',
                          type: 'select',
                          required: true,
                          options: REJECTION_REASONS,
                        },
                      ]}
                      onSubmit={form => execute(
                        () => reviewSupplierInvoice(selectedInvoice.id, {
                          decision: 'REJECT',
                          reasonCode: form.reasonCode,
                        }),
                        `Invoice #${selectedInvoice.invoice_number} rejected.`,
                        () => loadPoFinance(activePoId)
                      )}
                    />
                  </>
                )}
            </>
          )}
        </>
      )}

      {isShopAdvancesPage && (
        <>
          <div className="readonly-notice" role="note">
            Phase A Shop Advances active: 30% advances are calculated on PO issue, and pending BANK_TRANSFER or CASH
            advance payments can be verified or rejected. Phase B Excess Advance Resolution &amp; Refund controls
            (PD-026 / PD-029) are active: Committee review is advisory/read-only, and Finance Officer holds
            maker-checker execution and verification.
          </div>

          {canVerifyShopPayments && (
            <div className="workflow-actions" style={{ marginBottom: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={slaSweepLoading}
                onClick={async () => {
                  setSlaSweepLoading(true)
                  setShopAdvancesError('')
                  setSlaSweepMessage('')
                  try {
                    const summary = await escalateOverdueShopAdvances()
                    setSlaSweepMessage(
                      `24h SLA sweep complete: ${summary?.escalated_count ?? 0} escalated, ${summary?.missing_recipient_count ?? 0} missing recipient.`
                    )
                    const refreshed = await getShopAdvances({ limit: 50, offset: 0 })
                    setShopAdvances(refreshed.items || [])
                    setShopAdvancesPagination(refreshed.pagination || { total: 0, limit: 50, offset: 0 })
                  } catch (err) {
                    if (err.status === 401) {
                      onLogout()
                      return
                    }
                    setShopAdvancesError(err.message || 'Unable to run SLA escalation sweep.')
                  } finally {
                    setSlaSweepLoading(false)
                  }
                }}
              >
                {slaSweepLoading ? 'Running 24h SLA Sweep…' : 'Run 24h SLA Escalation Sweep'}
              </button>
              {slaSweepMessage && <span role="status">{slaSweepMessage}</span>}
            </div>
          )}

          {shopAdvancesLoading && <p role="status">Loading shop advances…</p>}
          {shopAdvancesError && <div className="form-error" role="alert">{shopAdvancesError}</div>}

          {!shopAdvancesLoading && !shopAdvancesError && !isFinance && isCommittee && (
            <section className="management-card">
              <h2>Shop Advances (Committee Advisory View)</h2>
              <div className="readonly-notice" role="note">
                Association Committee access is advisory/read-only and scoped to Excess Shop Advance Resolution
                (PD-026 / PD-029) below. Full shop advance ledgers and payment verification are restricted to
                Finance Officer.
              </div>
            </section>
          )}

          {!shopAdvancesLoading && !shopAdvancesError && isFinance && shopAdvances.length === 0 && (
            <section className="management-card">
              <h2>Shop Advances</h2>
              <p>No shop advance records found for this association.</p>
            </section>
          )}

          {!shopAdvancesLoading && !shopAdvancesError && shopAdvances.length > 0 && (
            <>
              <Records
                title={`Shop Advances (${shopAdvancesPagination.total ?? shopAdvances.length})`}
                rows={shopAdvances.map(row => ({
                  id: row.id,
                  poNumber: row.po_number || `PO #${row.purchase_order_id}`,
                  shopName: row.shop_name || `Shop #${row.shop_id}`,
                  areaName: row.area_name || 'N/A',
                  eligibleGoodsValue: `LKR ${row.eligible_goods_value}`,
                  advancePercentage: `${row.advance_percentage}%`,
                  requiredAdvanceAmount: `LKR ${row.required_advance_amount}`,
                  verifiedPaidAmount: `LKR ${row.verified_paid_amount}`,
                  outstandingAdvanceAmount: `LKR ${row.outstanding_advance_amount}`,
                  status: row.status,
                  paymentsCount: String((row.payments || []).length),
                  calculatedAt: row.calculated_at
                    ? new Date(row.calculated_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
                    : 'Not available',
                }))}
                columns={[
                  ['id', 'Advance ID'],
                  ['poNumber', 'Purchase Order'],
                  ['shopName', 'Shop'],
                  ['areaName', 'Area'],
                  ['eligibleGoodsValue', 'Eligible Goods Value'],
                  ['advancePercentage', 'Rate'],
                  ['requiredAdvanceAmount', 'Required Advance'],
                  ['verifiedPaidAmount', 'Verified Paid'],
                  ['outstandingAdvanceAmount', 'Outstanding'],
                  ['status', 'Status'],
                  ['paymentsCount', 'Payments'],
                  ['calculatedAt', 'Calculated At'],
                ]}
              />

              {canVerifyShopPayments && (
                <section className="management-card" style={{ marginTop: '1rem' }}>
                  <h2>Pending Advance Payments</h2>
                  {(() => {
                    const pendingPayments = shopAdvances.flatMap(advance =>
                      (advance.payments || [])
                        .filter(payment => payment.verification_status === 'PENDING')
                        .map(payment => ({ advance, payment }))
                    )
                    if (!pendingPayments.length) {
                      return <p>No pending advance payments awaiting verification.</p>
                    }
                    return (
                      <div className="records-table-wrap">
                        <table className="records-table">
                          <thead>
                            <tr>
                              <th>Reference</th>
                              <th>Shop / PO</th>
                              <th>Method</th>
                              <th>Evidence</th>
                              <th>Amount</th>
                              <th>SLA</th>
                              <th>Verification</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pendingPayments.map(({ advance, payment }) => {
                              const remarkVal = advanceRemarksById[payment.id] || ''
                              const busy = advanceActionLoadingId === payment.id
                              return (
                                <tr key={payment.id}>
                                  <td>{payment.payment_reference_number}</td>
                                  <td>{advance.shop_name || `Shop #${advance.shop_id}`} ({advance.po_number || `PO #${advance.purchase_order_id}`})</td>
                                  <td>{payment.payment_method}</td>
                                  <td>{payment.evidence_reference}</td>
                                  <td>{`LKR ${payment.payment_amount}`}</td>
                                  <td>{payment.escalation_notified_at ? 'Escalated (>24h)' : 'Within SLA'}</td>
                                  <td>
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                      <input
                                        type="text"
                                        placeholder="Verification remarks"
                                        value={remarkVal}
                                        disabled={busy}
                                        onChange={e => setAdvanceRemarksById(prev => ({ ...prev, [payment.id]: e.target.value }))}
                                      />
                                      <button
                                        type="button"
                                        className="btn-primary"
                                        disabled={busy}
                                        onClick={async () => {
                                          setAdvanceActionLoadingId(payment.id)
                                          setShopAdvancesError('')
                                          try {
                                            await verifyShopAdvancePayment(payment.id, {
                                              decision: 'VERIFIED',
                                              verification_remarks: remarkVal,
                                            })
                                            const refreshed = await getShopAdvances({ limit: 50, offset: 0 })
                                            setShopAdvances(refreshed.items || [])
                                            setShopAdvancesPagination(refreshed.pagination || { total: 0, limit: 50, offset: 0 })
                                          } catch (err) {
                                            if (err.status === 401) {
                                              onLogout()
                                              return
                                            }
                                            setShopAdvancesError(err.message || 'Unable to verify advance payment.')
                                          } finally {
                                            setAdvanceActionLoadingId('')
                                          }
                                        }}
                                      >
                                        Verify
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                        disabled={busy}
                                        onClick={async () => {
                                          setAdvanceActionLoadingId(payment.id)
                                          setShopAdvancesError('')
                                          try {
                                            await verifyShopAdvancePayment(payment.id, {
                                              decision: 'REJECTED',
                                              verification_remarks: remarkVal,
                                            })
                                            const refreshed = await getShopAdvances({ limit: 50, offset: 0 })
                                            setShopAdvances(refreshed.items || [])
                                            setShopAdvancesPagination(refreshed.pagination || { total: 0, limit: 50, offset: 0 })
                                          } catch (err) {
                                            if (err.status === 401) {
                                              onLogout()
                                              return
                                            }
                                            setShopAdvancesError(err.message || 'Unable to reject advance payment.')
                                          } finally {
                                            setAdvanceActionLoadingId('')
                                          }
                                        }}
                                      >
                                        Reject
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )
                  })()}
                </section>
              )}
            </>
          )}

          <section className="management-card" style={{ marginTop: '1rem' }}>
            <h2>Excess Shop Advance Resolution (PD-026 / PD-029)</h2>
            {excessActionError && <div className="form-error" role="alert">{excessActionError}</div>}
            {excessActionSuccess && <div className="form-success" role="status">{excessActionSuccess}</div>}
            {excessAdvances.length === 0 ? (
              <p>No excess shop advance balances found.</p>
            ) : (
              <div className="records-table-wrap">
                <table className="records-table">
                  <thead>
                    <tr>
                      <th>Advance / PO</th>
                      <th>Shop</th>
                      <th>Paid / Required</th>
                      <th>Eligible Excess</th>
                      <th>Active Resolution</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {excessAdvances.map(item => {
                      const activeReq = (item.excess_requests || [])[0] || null
                      const refund = activeReq?.ShopAdvanceRefund || null
                      const refreshExcess = async msg => {
                        setExcessActionError('')
                        setExcessActionSuccess(msg)
                        const next = await getExcessShopAdvances()
                        setExcessAdvances(next.items || [])
                      }
                      const handleErr = err => {
                        if (err.status === 401) {
                          onLogout()
                          return
                        }
                        setExcessActionSuccess('')
                        setExcessActionError(err.message || 'Excess advance action failed.')
                      }
                      return (
                        <tr key={item.id}>
                          <td>{`#${item.id}`} ({item.po_number || `PO #${item.purchase_order_id}`})</td>
                          <td>{item.shop_name || `Shop #${item.shop_id}`}</td>
                          <td>{`LKR ${item.verified_paid_amount} / ${item.required_advance_amount}`}</td>
                          <td>{`LKR ${item.eligible_excess_amount}`}</td>
                          <td>
                            {activeReq ? (
                              <div>
                                <div><strong>{activeReq.resolution_type}</strong> — {activeReq.status}</div>
                                {activeReq.committee_recommendation && (
                                  <small>Committee: {activeReq.committee_recommendation} ({activeReq.committee_comment})</small>
                                )}
                              </div>
                            ) : 'UNRESOLVED'}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              {!activeReq && canExcessRequest && Number(item.eligible_excess_amount) > 0 && (
                                <>
                                  <input
                                    type="text"
                                    aria-label="Excess Request Remarks"
                                    placeholder="Request remarks (optional)"
                                    value={excessRequestRemarksByAdvanceId[item.id] || ''}
                                    onChange={e => setExcessRequestRemarksByAdvanceId(p => ({ ...p, [item.id]: e.target.value }))}
                                  />
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={async () => {
                                      try {
                                        await createShopAdvanceExcessRequest(item.id, {
                                          resolution_type: 'NEXT_PO_ADJUSTMENT',
                                          idempotency_key: `adj-${item.id}-${Date.now()}`,
                                          remarks: excessRequestRemarksByAdvanceId[item.id] || '',
                                        })
                                        setExcessRequestRemarksByAdvanceId(p => {
                                          const next = { ...p }
                                          delete next[item.id]
                                          return next
                                        })
                                        await refreshExcess('Next PO adjustment requested.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Request PO Adjustment
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={async () => {
                                      try {
                                        await createShopAdvanceExcessRequest(item.id, {
                                          resolution_type: 'REFUND',
                                          idempotency_key: `ref-${item.id}-${Date.now()}`,
                                          remarks: excessRequestRemarksByAdvanceId[item.id] || '',
                                        })
                                        setExcessRequestRemarksByAdvanceId(p => {
                                          const next = { ...p }
                                          delete next[item.id]
                                          return next
                                        })
                                        await refreshExcess('Full refund requested.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Request Refund
                                  </button>
                                </>
                              )}

                              {activeReq?.status === 'REQUESTED' && canCommitteeReview && (
                                <>
                                  <select
                                    value={committeeDrafts[activeReq.id]?.recommendation || 'RECOMMEND_APPROVE'}
                                    onChange={e => setCommitteeDrafts(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], recommendation: e.target.value } }))}
                                  >
                                    <option value="RECOMMEND_APPROVE">Recommend Approve</option>
                                    <option value="RECOMMEND_REJECT">Recommend Reject</option>
                                    <option value="COMMENT">Comment</option>
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="Committee comment"
                                    value={committeeDrafts[activeReq.id]?.comment || ''}
                                    onChange={e => setCommitteeDrafts(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], comment: e.target.value } }))}
                                  />
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={async () => {
                                      try {
                                        await recordCommitteeExcessReview(activeReq.id, {
                                          recommendation: committeeDrafts[activeReq.id]?.recommendation || 'RECOMMEND_APPROVE',
                                          comment: committeeDrafts[activeReq.id]?.comment || '',
                                        })
                                        await refreshExcess('Committee recommendation recorded.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Submit Recommendation
                                  </button>
                                </>
                              )}

                              {activeReq?.status === 'REQUESTED' && canExcessDecide && (
                                <>
                                  <input
                                    type="text"
                                    aria-label="Decision Remarks"
                                    placeholder="Approval / rejection remarks"
                                    value={excessDecisionRemarksByReqId[activeReq.id] || ''}
                                    onChange={e => setExcessDecisionRemarksByReqId(p => ({ ...p, [activeReq.id]: e.target.value }))}
                                  />
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={async () => {
                                      try {
                                        await decideShopAdvanceExcessRequest(activeReq.id, {
                                          decision: 'APPROVE',
                                          approval_remarks: excessDecisionRemarksByReqId[activeReq.id] || '',
                                        })
                                        setExcessDecisionRemarksByReqId(p => {
                                          const next = { ...p }
                                          delete next[activeReq.id]
                                          return next
                                        })
                                        await refreshExcess('Excess request approved.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={async () => {
                                      try {
                                        await decideShopAdvanceExcessRequest(activeReq.id, {
                                          decision: 'REJECT',
                                          approval_remarks: excessDecisionRemarksByReqId[activeReq.id] || '',
                                        })
                                        setExcessDecisionRemarksByReqId(p => {
                                          const next = { ...p }
                                          delete next[activeReq.id]
                                          return next
                                        })
                                        await refreshExcess('Excess request rejected.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {activeReq?.status === 'ADJUSTMENT_AVAILABLE' && canAdjustmentApply && (
                                <>
                                  <input
                                    type="text"
                                    placeholder="Target PO ID"
                                    value={targetPoByReqId[activeReq.id] || ''}
                                    onChange={e => setTargetPoByReqId(p => ({ ...p, [activeReq.id]: e.target.value }))}
                                  />
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={async () => {
                                      try {
                                        await applyShopAdvanceAdjustment(activeReq.id, targetPoByReqId[activeReq.id])
                                        await refreshExcess('Adjustment applied to target PO.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Apply to PO
                                  </button>
                                </>
                              )}

                              {activeReq?.status === 'APPROVED' && activeReq?.resolution_type === 'REFUND' && canRefundExecute && (() => {
                                const defaultRefundDate = new Date().toISOString().slice(0, 10)
                                const refundDraft = refundDraftByReqId[activeReq.id] || {}
                                const refundMethod = refundDraft.refund_method || 'BANK_TRANSFER'
                                return (
                                  <>
                                    <select
                                      aria-label="Refund Method"
                                      value={refundMethod}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], refund_method: e.target.value } }))}
                                    >
                                      <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                                      <option value="CASH">CASH</option>
                                    </select>
                                    <input
                                      type="text"
                                      aria-label="Refund Reference Number"
                                      placeholder="Refund Ref #"
                                      value={refundDraft.refund_reference_number || ''}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], refund_reference_number: e.target.value } }))}
                                    />
                                    <input
                                      type="date"
                                      aria-label="Refund Date"
                                      value={refundDraft.refund_date ?? defaultRefundDate}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], refund_date: e.target.value } }))}
                                    />
                                    <input
                                      type="text"
                                      aria-label="Proof Reference"
                                      placeholder="Proof Ref"
                                      value={refundDraft.proof_reference || ''}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], proof_reference: e.target.value } }))}
                                    />
                                    <input
                                      type="text"
                                      aria-label="Recipient Name"
                                      placeholder={refundMethod === 'CASH' ? 'Recipient Name *' : 'Recipient Name (optional)'}
                                      required={refundMethod === 'CASH'}
                                      value={refundDraft.recipient_name || ''}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], recipient_name: e.target.value } }))}
                                    />
                                    <input
                                      type="text"
                                      aria-label="Recipient Identification"
                                      placeholder={refundMethod === 'CASH' ? 'Recipient ID / NIC *' : 'Recipient ID / NIC (optional)'}
                                      required={refundMethod === 'CASH'}
                                      value={refundDraft.recipient_identification || ''}
                                      onChange={e => setRefundDraftByReqId(p => ({ ...p, [activeReq.id]: { ...p[activeReq.id], recipient_identification: e.target.value } }))}
                                    />
                                    <button
                                      type="button"
                                      className="btn-primary"
                                      onClick={async () => {
                                        try {
                                          const d = refundDraftByReqId[activeReq.id] || {}
                                          await executeShopAdvanceRefund(activeReq.id, {
                                            refund_method: d.refund_method || 'BANK_TRANSFER',
                                            refund_reference_number: d.refund_reference_number || '',
                                            refund_date: d.refund_date ?? defaultRefundDate,
                                            proof_reference: d.proof_reference || '',
                                            recipient_name: d.recipient_name,
                                            recipient_identification: d.recipient_identification,
                                          })
                                          setRefundDraftByReqId(p => {
                                            const next = { ...p }
                                            delete next[activeReq.id]
                                            return next
                                          })
                                          await refreshExcess('Refund execution recorded.')
                                        } catch (err) { handleErr(err) }
                                      }}
                                    >
                                      Record Refund Execution
                                    </button>
                                  </>
                                )
                              })()}

                              {activeReq?.status === 'REFUND_EXECUTED' && refund && canRefundVerify && (
                                <>
                                  <input
                                    type="text"
                                    aria-label="Refund Verification Remarks"
                                    placeholder="Verification remarks (required to reject)"
                                    value={refundVerifyRemarksById[refund.id] || ''}
                                    onChange={e => setRefundVerifyRemarksById(p => ({ ...p, [refund.id]: e.target.value }))}
                                  />
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={async () => {
                                      try {
                                        await verifyShopAdvanceRefund(refund.id, {
                                          decision: 'VERIFIED',
                                          verification_remarks: refundVerifyRemarksById[refund.id] || '',
                                        })
                                        setRefundVerifyRemarksById(p => {
                                          const next = { ...p }
                                          delete next[refund.id]
                                          return next
                                        })
                                        await refreshExcess('Refund verified (REFUNDED).')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Verify Refund
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={async () => {
                                      try {
                                        await verifyShopAdvanceRefund(refund.id, {
                                          decision: 'REJECTED',
                                          verification_remarks: refundVerifyRemarksById[refund.id] || '',
                                        })
                                        setRefundVerifyRemarksById(p => {
                                          const next = { ...p }
                                          delete next[refund.id]
                                          return next
                                        })
                                        await refreshExcess('Refund verification rejected.')
                                      } catch (err) { handleErr(err) }
                                    }}
                                  >
                                    Reject Refund
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {!isInvoicesPage && !isShopAdvancesPage && (
        <>
          <div className="readonly-notice" role="note">
            Payment actions use record IDs and follow Finance Officer maker-checker rules.
          </div>

          {canViewSupplierPayments && <PaymentDirectory kind="supplier" onLogout={onLogout} refresh={recentPayments} />}
          {canViewShopPayments && <PaymentDirectory kind="shop" onLogout={onLogout} refresh={recentPayments} />}

          {canManageSupplierPayments && (
            <>
              <WorkflowForm
                title="Record Supplier Payment"
                description="Record a pending supplier payment allocated to a verified supplier invoice."
                buttonLabel="Record Supplier Payment"
                fields={[
                  { key: 'supplierOrganizationId', label: 'Supplier Organization ID', type: 'number', min: 1, step: 1, required: true },
                  { key: 'supplierInvoiceId', label: 'Verified Supplier Invoice ID', type: 'number', min: 1, step: 1, required: true },
                  { key: 'paymentNumber', label: 'Payment Reference Number', type: 'text', required: true },
                  {
                    key: 'paymentMethod',
                    label: 'Payment Method',
                    type: 'select',
                    required: true,
                    options: [
                      { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                      { value: 'CHEQUE', label: 'Cheque' },
                      { value: 'CASH', label: 'Cash' },
                    ],
                  },
                  { key: 'paymentAmount', label: 'Payment Amount (LKR)', type: 'text', required: true },
                  { key: 'paymentDate', label: 'Payment Date (YYYY-MM-DD)', type: 'date', required: true },
                ]}
                onSubmit={form => execute(
                  () => recordSupplierPayment({
                    ...form,
                    allocations: [{
                      supplierInvoiceId: form.supplierInvoiceId,
                      allocatedAmount: form.paymentAmount,
                    }],
                  }),
                  'Supplier payment recorded as PENDING.',
                  created => setRecentPayments(prev => [{
                    id: created?.id ?? `temp-${Date.now()}`,
                    category: 'Supplier Payment (Recorded)',
                    reference: created?.payment_number || form.paymentNumber,
                    amount: created?.payment_amount || form.paymentAmount,
                    status: created?.payment_status || 'PENDING',
                  }, ...prev])
                )}
              />

              <VerifySupplierPaymentForm
                busy={busy}
                onVerify={form => execute(
                  () => verifySupplierPayment(form.paymentId, {
                    paymentNumber: form.paymentNumber,
                    paymentAmount: form.paymentAmount,
                    evidenceReviewed: form.evidenceReviewed,
                  }),
                  `Supplier payment #${form.paymentId} verified.`,
                  verified => setRecentPayments(prev => [{
                    id: verified?.id ?? form.paymentId,
                    category: 'Supplier Payment (Verified)',
                    reference: verified?.payment_number || form.paymentNumber,
                    amount: verified?.payment_amount || form.paymentAmount,
                    status: verified?.payment_status || 'VERIFIED',
                  }, ...prev])
                )}
              />

              <WorkflowForm
                title="Publish Verified Supplier Payment"
                description="Publish a verified supplier payment to the supplier portal."
                buttonLabel="Publish Payment"
                fields={[
                  { key: 'paymentId', label: 'Supplier Payment ID', type: 'number', min: 1, step: 1, required: true },
                ]}
                onSubmit={form => execute(
                  () => publishSupplierPayment(form.paymentId),
                  `Supplier payment #${form.paymentId} published.`,
                  published => setRecentPayments(prev => [{
                    id: published?.payment_id ?? published?.id ?? form.paymentId,
                    category: 'Supplier Payment (Published)',
                    reference: `#${form.paymentId}`,
                    amount: '—',
                    status: published?.published_at ? `PUBLISHED (${String(published.published_at).slice(0, 10)})` : 'PUBLISHED',
                  }, ...prev])
                )}
              />
            </>
          )}

          {canManageReconciliations && (
            <>
              <WorkflowForm
                title="Calculate Shop PO Liabilities"
                description="Derive and update shop liabilities from active PO allocations, transport charges, and verified advances."
                buttonLabel="Calculate Shop Liabilities"
                fields={[
                  { key: 'purchaseOrderId', label: 'Issued Purchase Order ID', type: 'number', min: 1, step: 1, required: true },
                ]}
                onSubmit={form => execute(
                  () => calculateShopLiabilities(form.purchaseOrderId),
                  `Shop liabilities calculated for PO #${form.purchaseOrderId}.`,
                  rows => setLiabilities(rows)
                )}
              />

              {liabilities.length > 0 && (
                <Records
                  title="Calculated Shop Liabilities"
                  rows={liabilities.map(row => ({
                    id: row.id,
                    shopId: row.shop_id,
                    poId: row.purchase_order_id,
                    total: row.total_liability,
                    advance: row.verified_advance_amount,
                    paid: row.total_paid_amount,
                    outstanding: row.outstanding_amount,
                    status: row.status,
                  }))}
                  columns={[
                    ['id', 'Liability ID'],
                    ['shopId', 'Shop ID'],
                    ['poId', 'PO ID'],
                    ['total', 'Total Liability'],
                    ['advance', 'Verified Advance'],
                    ['paid', 'Total Paid'],
                    ['outstanding', 'Outstanding'],
                    ['status', 'Status'],
                  ]}
                />
              )}
            </>
          )}

          {canVerifyShopPayments && (
            <WorkflowForm
              title="Verify or Reject Shop Payment"
              description="Review a Shop Owner's submitted payment evidence and update liability balances."
              buttonLabel="Submit Shop Payment Decision"
              fields={[
                { key: 'paymentId', label: 'Shop Payment ID', type: 'number', min: 1, step: 1, required: true },
                {
                  key: 'decision',
                  label: 'Decision',
                  type: 'select',
                  required: true,
                  options: [
                    { value: 'VERIFY', label: 'Verify Payment' },
                    { value: 'REJECT', label: 'Reject Payment' },
                  ],
                },
                { key: 'remarks', label: 'Remarks', type: 'textarea' },
              ]}
              onSubmit={form => execute(
                () => verifyShopPayment(form.paymentId, {
                  decision: form.decision,
                  remarks: form.remarks,
                }),
                `Shop payment #${form.paymentId} ${form.decision === 'VERIFY' ? 'verified' : 'rejected'}.`,
                updated => setRecentPayments(prev => [{
                  id: updated?.id ?? form.paymentId,
                  category: 'Shop Payment Verification',
                  reference: updated?.transaction_number || `#${form.paymentId}`,
                  amount: updated?.payment_amount || '—',
                  status: updated?.verification_status || (form.decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED'),
                }, ...prev])
              )}
            />
          )}

          {recentPayments.length > 0 && (
            <Records
              title="Recent Payment Actions (Current Session)"
              rows={recentPayments}
              columns={[
                ['id', 'Payment ID'],
                ['category', 'Action'],
                ['reference', 'Reference'],
                ['amount', 'Amount (LKR)'],
                ['status', 'Status'],
              ]}
            />
          )}
        </>
      )}
    </div>
  )
}

export default FinanceLiveWorkspace
