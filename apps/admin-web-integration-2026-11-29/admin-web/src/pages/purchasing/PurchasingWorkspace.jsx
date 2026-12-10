import { useState } from 'react'
import ManagementPage from '../../components/common/ManagementPage'
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/common/SearchFilterBar'
import { purchasingModules } from './purchasingModules'
import DeliveryRecording from './DeliveryRecording'
import RfqInvitationManagement from './RfqInvitationManagement'
import { PurchaseOrderCreation, DiscrepancyCreation } from './OrderWorkflowTools'
import { RfqCreation, MoqOverview, QuotationComparison } from './WorkflowTools'

export function OperationTable({
  config,
  records = [],
  canManage = false,
  loading = false,
  loadError = '',
  onAction,
  onRefresh,
  refreshSignal = 0,
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [prevRefreshSignal, setPrevRefreshSignal] = useState(refreshSignal)
  const [selected, setSelected] = useState(null)
  const [action, setAction] = useState('')
  const [remarks, setRemarks] = useState('')
  const [quantity, setQuantity] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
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

  const filtered = records.filter(item => {
    const matchesSearch = config.columns.some(([key]) =>
      String(item[key] ?? '')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )

    return matchesSearch &&
      (status === 'all' || item.status === status)
  })

  const availableActions = canManage && selected
    ? config.actions.filter(([key]) =>
        Array.isArray(selected.allowedActions) &&
        selected.allowedActions.includes(key)
      )
    : []

  function openRecord(item) {
    setSelected(item)
    setAction('')
    setRemarks('')
    setQuantity(String(item.allocatedQuantity ?? ''))
    setAmount('')
    setPaymentReference('')
    setError('')
  }

  async function submitAction(event) {
    event.preventDefault()
    setError('')

    if (!canManage || !availableActions.some(([key]) => key === action)) {
      setError('This operation is not permitted.')
      return
    }

    if (config.requireRemarks && !remarks.trim()) {
      setError('A justification or remarks must be provided.')
      return
    }

    if (config.quantityAction && (
      quantity.trim() === '' ||
      !Number.isFinite(Number(quantity)) ||
      Number(quantity) < 0
    )) {
      setError('Enter a valid allocation quantity.')
      return
    }

    if (config.quantityAction) {
      const maximum = Number(selected.maximumAllocatableQuantity)

      if (
        selected.maximumAllocatableQuantity == null ||
        selected.maximumAllocatableQuantity === '' ||
        !Number.isFinite(maximum) ||
        maximum < 0
      ) {
        setError('Authorised allocation quantity is unavailable.')
        return
      }

      if (Number(quantity) > maximum) {
        setError('Allocated quantity exceeds the authorised limit.')
        return
      }
    }

    if (config.amountActions?.includes(action)) {
      if (
        !/^\d+(\.\d{1,2})?$/.test(amount.trim()) ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0
      ) {
        setError('Enter a valid positive payment amount with up to two decimal places.')
        return
      }

      const limit = selected.maximumPayableAmount

      if (
        limit == null ||
        String(limit).trim() === '' ||
        !/^\d+(\.\d{1,2})?$/.test(String(limit).trim()) ||
        !Number.isFinite(Number(limit)) ||
        Number(limit) < 0
      ) {
        setError('The authorised payment limit is unavailable.')
        return
      }

      const paymentCents = Math.round(Number(amount) * 100)
      const limitCents = Math.round(Number(limit) * 100)

      if (
        !Number.isSafeInteger(paymentCents) ||
        !Number.isSafeInteger(limitCents)
      ) {
        setError('Payment amount is outside the supported range.')
        return
      }

      if (paymentCents > limitCents) {
        setError('Payment exceeds the authorised payable amount.')
        return
      }

      if (!paymentReference.trim()) {
        setError('Enter the payment reference.')
        return
      }
    }

    if (!onAction) {
      setError('Backend connection is unavailable. No changes have been saved.')
      return
    }

    const actionLabel = availableActions.find(([key]) => key === action)?.[1]

    if (!window.confirm(`Confirm: ${actionLabel}?`)) return

    setSaving(true)

    try {
      await onAction({
        id: selected.id,
        action,
        remarks: remarks.trim(),
        ...(config.amountActions?.includes(action)
          ? {
              amount: amount.trim(),
              paymentReference: paymentReference.trim(),
            }
          : {}),
        ...(config.quantityAction
          ? { quantity: Number(quantity) }
          : {}),
      })

      setSelected(null)
    } catch (error) {
      setError(error.message || 'Unable to complete this operation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="management-page">

      <div className="management-heading">
        <div>
          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>
      </div>

      {!canManage && (
        <div className="readonly-notice">
          This module is available in read-only mode.
        </div>
      )}

      <section className="management-card">
        <div className="management-toolbar purchasing-toolbar">

          <ClearableSearchInput
            ariaLabel={`Search ${config.title}`}
            placeholder={`Search ${config.title.toLowerCase()}...`}
            value={search}
            onChange={event => setSearch(event.target.value)}
            onClear={clearSearch}
          />

          <select
            aria-label="Filter by status"
            value={status}
            onChange={event => setStatus(event.target.value)}
          >
            <option value="all">All Statuses</option>
            {statuses.map(item => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          {onRefresh && (
            <button
              type="button"
              className="secondary-button"
              onClick={handleRefresh}
            >
              Refresh
            </button>
          )}

          <span className="record-count">
            {loadError ? 'Records unavailable' : `${filtered.length} records`}
          </span>

        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} />

        {loadError && (
          <div className="form-error" role="alert">{loadError}</div>
        )}

        <div className="table-wrapper" role="region" aria-label="Purchasing records" tabIndex={0}>
          <table className="management-table">

            <thead>
              <tr>
                {config.columns.map(([key, label]) => (
                  <th key={key}>{label}</th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={config.columns.length + 1}>
                    Loading records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={config.columns.length + 1}
                    className="table-empty"
                  >
                    <div className="operation-empty">
                      <strong>
                        {loadError ? 'Data unavailable' : 'No records found'}
                      </strong>
                      <span>
                        {loadError
                          ? 'Records will appear after the backend is connected.'
                          : (hasSearch || hasStatusFilter)
                            ? 'No matching records match the current search or filters.'
                            : 'No records match the current selection.'}
                      </span>
                      {!loadError && (hasSearch || hasStatusFilter) && (
                        <EmptyFilterActions
                          hasSearch={hasSearch}
                          hasFilters={hasStatusFilter}
                          onClearSearch={clearSearch}
                          onResetFilters={resetAllFilters}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ) : filtered.map(item => (
                <tr key={item.id}>
                  {config.columns.map(([key]) => (
                    <td key={key}>
                      {key === 'status' ? (
                        <span className="operation-status">
                          {item[key] ?? '-'}
                        </span>
                      ) : (
                        item[key] ?? '-'
                      )}
                    </td>
                  ))}

                  <td>
                    <button
                      className="secondary-button"
                      onClick={() => openRecord(item)}
                    >
                      {canManage && config.actions.length > 0
                        ? 'Review'
                        : 'View'}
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
            className="management-modal purchasing-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="operation-title"
          >
            <div className="modal-heading">
              <h2 id="operation-title">{config.singular} Details</h2>

              <button
                className="secondary-button"
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>

            <div className="operation-detail-grid">
              {config.columns.map(([key, label]) => (
                <div className="operation-detail" key={key}>
                  <span>{label}</span>
                  <strong>{selected[key] ?? 'Not available'}</strong>
                </div>
              ))}
            </div>

            {availableActions.length > 0 && (
              <form
                className="management-form"
                onSubmit={submitAction}
              >
                <div className="form-group">
                  <label htmlFor="operation-action">Action</label>

                  <select
                    id="operation-action"
                    value={action}
                    required
                    disabled={saving}
                    onChange={event => setAction(event.target.value)}
                  >
                    <option value="">Select Action</option>
                    {availableActions.map(([key, label]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </div>

                {config.amountActions?.includes(action) && (
                  <>
                    <div className="form-group">
                      <label htmlFor="payment-amount">
                        Payment Amount (LKR)
                      </label>

                      <input
                        id="payment-amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        disabled={saving}
                        value={amount}
                        onChange={event => setAmount(event.target.value)}
                        placeholder="Enter payment amount"
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="payment-reference">
                        Payment Reference
                      </label>

                      <input
                        id="payment-reference"
                        type="text"
                        required
                        disabled={saving}
                        value={paymentReference}
                        onChange={event =>
                          setPaymentReference(event.target.value)
                        }
                        placeholder="Bank or receipt reference"
                      />
                    </div>
                  </>
                )}

                {config.quantityAction && (
                  <div className="form-group">
                    <label htmlFor="allocation-quantity">
                      Allocated Quantity
                    </label>
                    <input
                      id="allocation-quantity"
                      type="number"
                      min="0"
                      step="any"
                      required
                      disabled={saving}
                      value={quantity}
                      onChange={event => setQuantity(event.target.value)}
                    />
                  </div>
                )}

                <div className="form-group">
                  <label htmlFor="operation-remarks">
                    {config.requireRemarks
                      ? 'Justification / Remarks (Required)'
                      : 'Remarks'}
                  </label>
                  <textarea
                    id="operation-remarks"
                    rows={4}
                    required={Boolean(config.requireRemarks)}
                    disabled={saving}
                    value={remarks}
                    onChange={event => setRemarks(event.target.value)}
                  />
                </div>

                {error && (
                  <div className="form-error" role="alert">{error}</div>
                )}

                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={saving}
                    onClick={() => setSelected(null)}
                  >
                    Cancel
                  </button>

                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? 'Processing...' : 'Confirm Action'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function PurchasingWorkspace({ path, ...props }) {
  const config = purchasingModules[path]

  if (!config) {
    return (
      <div className="management-card">
        Purchasing module unavailable.
      </div>
    )
  }

  if (path === '/rfq') {
    return (
      <div className="management-page">

        {props.canManage && (
          <>
            <RfqCreation
              cycles={props.cycles}
              suppliers={props.suppliers}
              demandItems={props.demandItems}
              onCreate={props.onCreateRfq}
            />

            <RfqInvitationManagement
              rfqs={props.records}
              suppliers={props.suppliers}
              onInvite={props.onInviteSupplier}
            />
          </>
        )}

        <OperationTable
          {...props}
          config={config}
          key={path}
        />

      </div>
    )
  }

  if (path === '/consolidation') {
    return (
      <div className="management-page">

        <MoqOverview records={props.records} />

        <OperationTable
          {...props}
          config={config}
          key={path}
        />

      </div>
    )
  }

  if (path === '/quotations') {
    return (
      <div className="management-page">

        <QuotationComparison records={props.records} />

        <OperationTable
          {...props}
          config={config}
          key={path}
          canManage={false}
        />

      </div>
    )
  }

  if (path === '/orders') {
    return (
      <div className="management-page">

        {props.canManage && (
          <PurchaseOrderCreation
            selections={props.selections}
            onCreate={props.onCreatePurchaseOrder}
          />
        )}

        <OperationTable
          key={path}
          {...props}
          config={config}
        />

      </div>
    )
  }

  if (path === '/discrepancies') {
    return (
      <div className="management-page">

        {props.canManage && (
          <DiscrepancyCreation
            deliveryItems={props.deliveryItems}
            onCreate={props.onCreateDiscrepancy}
          />
        )}

        <OperationTable
          key={path}
          {...props}
          config={config}
        />

      </div>
    )
  }

  if (path === '/deliveries') {
    return (
      <div className="management-page">

        {props.role === 'purchasing' &&
          (props.preview || props.canRecordDelivery === true) && (
            <DeliveryRecording
              orderItems={props.orderItems}
              onRecord={props.preview ? undefined : props.onRecordDelivery}
            />
          )}

        <OperationTable
          {...props}
          config={config}
          key={path}
          canManage={false}
        />

      </div>
    )
  }

  if (config.create) {
    return (
      <div className="management-page">
        <ManagementPage
          {...props}
          title={config.title}
          description={config.description}
          singular={config.singular}
          columns={config.columns.map(([key, label]) => ({
            key,
            label,
          }))}
          fields={config.fields}
        />

        <OperationTable
          key={`${path}-operations`}
          {...props}
          config={{
            ...config,
            title: 'Cycle Operations',
            description: 'Review authorised cycle status transitions.',
          }}
        />
      </div>
    )
  }

  return (
    <OperationTable
      key={path}
      {...props}
      config={config}
    />
  )
}

export default PurchasingWorkspace






