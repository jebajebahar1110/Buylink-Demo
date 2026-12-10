import { useEffect, useRef, useState } from 'react'

import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'
import { AllocationModes } from './BulkShopAllocation'
import QuotationComparison from './QuotationComparison.jsx'

import {
  getRfqs,
  getRfq,
  createRfq,
  issueRfq,
  getQuotations,
  selectQuotation,
  getPurchaseOrders,
  getPurchaseOrder,
  createPurchaseOrder,
  addPurchaseOrderAllocations,
  issuePurchaseOrder,
} from '../../services/api/procurementApi'

import {
  getCycles,
  getConsolidation,
} from '../../services/api/purchasingApi'

import { hasRole, hasPermission } from '../../utils/authSession'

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

function RecordSelector({
  label,
  records,
  value,
  onChange,
  getLabel,
  disabled = false,
}) {
  return (
    <section className="management-card">
      <div className="form-group">
        <label>
          {label}

          <select
            value={value}
            disabled={disabled}
            onChange={event => onChange(event.target.value)}
          >
            <option value="">Select {label}</option>

            {records.map(item => (
              <option key={item.id} value={item.id}>
                {getLabel(item)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}

function RfqCreationForm({
  cycles,
  onCreate,
  onLogout,
}) {
  const [cycleId, setCycleId] = useState('')
  const [runs, setRuns] = useState([])
  const [runId, setRunId] = useState('')
  const [supplierIds, setSupplierIds] = useState([])
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const eligibleCycles = cycles.filter(
    item => item.status === 'CONSOLIDATED'
  )

  const run = runs.find(
    item => String(item.id) === runId
  )

  const eligibleItems = (run?.items || []).filter(
    item => Number(item.eligible_quantity) > 0
  )

  const supplierMap = new Map()
  for (const item of eligibleItems) {
    for (const evaluation of (item.moqEvaluations || [])) {
      const avail = evaluation.supplierAvailability
      const sid = avail?.supplier_organization_id
      if (sid == null) continue
      const key = String(sid)
      if (!supplierMap.has(key)) {
        supplierMap.set(key, {
          id: key,
          name: avail.supplierOrganization?.organization_name || `Supplier #${key}`,
          code: avail.supplierOrganization?.supplier_code || '',
          statuses: new Set(),
        })
      }
      if (evaluation.evaluation_result) {
        supplierMap.get(key).statuses.add(evaluation.evaluation_result)
      }
    }
  }
  const supplierCandidates = Array.from(supplierMap.values())
  const suppliers = supplierCandidates.map(s => s.id)

  useEffect(() => {
    let active = true

    async function load() {
      if (!cycleId) return

      try {
        const records = await getConsolidation(cycleId)

        if (active) {
          setRuns(records.filter(
            item => item.status === 'COMPLETED'
          ))
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) onLogout()
        else setError(error.message)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [cycleId, onLogout])

  function changeCycle(value) {
    setCycleId(value)
    setRunId('')
    setRuns([])
    setSupplierIds([])
    setError('')
    setLoading(Boolean(value))
  }

  function toggleSupplier(value) {
    setSupplierIds(previous =>
      previous.includes(value)
        ? previous.filter(item => item !== value)
        : [...previous, value]
    )
  }

  async function submit(event) {
    event.preventDefault()
    setError('')

    if (saving || loading) return

    if (!run || !eligibleItems.length) {
      setError('Select a completed run with eligible products.')
      return
    }

    if (!supplierIds.length ||
        !supplierIds.every(value => suppliers.includes(value))) {
      setError('Select supplier candidates from MOQ records.')
      return
    }

    if (!window.confirm(
      'Create RFQ with all eligible products and selected supplier candidates?'
    )) return

    setSaving(true)

    try {
      await onCreate({
        cycleId,
        runId,
        title,
        deadline,
        description,
        supplierIds,
      })

      changeCycle('')
      setTitle('')
      setDeadline('')
      setDescription('')
    } catch (error) {
      setError(error.message || 'Unable to create RFQ.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="management-card">
      <h2>Create RFQ Draft</h2>

      <p className="readonly-notice">
        The backend includes all eligible products from the
        selected consolidation run. Supplier candidates below
        are obtained from MOQ evaluations. Their current
        approval status is validated by the backend.
      </p>

      <form className="management-form" onSubmit={submit}>
        <div className="form-group">
          <label>
            Purchasing Cycle

            <select
              required
              disabled={saving}
              value={cycleId}
              onChange={event => changeCycle(event.target.value)}
            >
              <option value="">Select Cycle</option>

              {eligibleCycles.map(item => (
                <option key={item.id} value={item.id}>
                  {item.cycle_code} - {item.cycle_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading && <p>Loading consolidation runs...</p>}

        <div className="form-group">
          <label>
            Consolidation Run

            <select
              required
              disabled={loading || saving}
              value={runId}
              onChange={event => {
                setRunId(event.target.value)
                setSupplierIds([])
              }}
            >
              <option value="">Select Run</option>

              {runs.map(item => (
                <option key={item.id} value={item.id}>
                  Run #{item.run_number}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="form-group">
          <label>
            RFQ Title

            <input
              required
              maxLength={180}
              disabled={saving}
              value={title}
              onChange={event => setTitle(event.target.value)}
            />
          </label>
        </div>

        <div className="form-group">
          <label>
            Quotation Deadline

            <input
              required
              type="datetime-local"
              disabled={saving}
              value={deadline}
              onChange={event => setDeadline(event.target.value)}
            />
          </label>
        </div>

        <div className="form-group">
          <label>
            Description

            <textarea
              disabled={saving}
              value={description}
              onChange={event => setDescription(event.target.value)}
            />
          </label>
        </div>

        <fieldset className="workflow-fieldset">
          <legend>Eligible Products</legend>

          {!eligibleItems.length && (
            <p>No eligible product records available.</p>
          )}

          {eligibleItems.map(item => (
            <p key={item.id}>
              {item.product?.product_name || item.product_id}
              {' - '}
              Quantity: {item.eligible_quantity} {item.product?.unit?.abbreviation || item.product?.unit?.unit_code || ''}
            </p>
          ))}
        </fieldset>

        <fieldset className="workflow-fieldset">
          <legend>Supplier Candidates</legend>

          {!supplierCandidates.length && (
            <p>No supplier candidates available.</p>
          )}

          {supplierCandidates.map(candidate => (
            <label key={candidate.id} className="workflow-option">
              <input
                type="checkbox"
                disabled={saving}
                checked={supplierIds.includes(candidate.id)}
                onChange={() => toggleSupplier(candidate.id)}
              />

              {candidate.name}
              {candidate.code ? ` (${candidate.code})` : ''}
              {candidate.statuses.size > 0 ? ` — ${Array.from(candidate.statuses).join(', ')}` : ''}
            </label>
          ))}
        </fieldset>

        {error && (
          <div className="form-error" role="alert">{error}</div>
        )}

        <button
          className="primary-button"
          type="submit"
          disabled={
            saving || loading || !eligibleItems.length ||
            !supplierIds.length
          }
        >
          {saving ? 'Creating...' : 'Create RFQ Draft'}
        </button>
      </form>
    </section>
  )
}

function ProcurementLiveWorkspace({
  user,
  path,
  onLogout,
}) {
  const [rfqs, setRfqs] = useState([])
  const [orders, setOrders] = useState([])
  const [cycles, setCycles] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState(null)
  const [quotations, setQuotations] = useState([])
  const [consolidationRuns, setConsolidationRuns] = useState([])
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [detailError, setDetailError] = useState('')
  const [success, setSuccess] = useState('')
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)

  const lock = useRef(false)

  const isOfficer = hasRole(user, 'PURCHASING_OFFICER')

  const canReadRfq =
    isOfficer && hasPermission(user, 'rfq.view')

  const canManageRfq =
    isOfficer && hasPermission(user, 'rfq.manage')

  const canReadQuotes =
    isOfficer && hasPermission(user, 'quotations.view')

  const canSelect =
    isOfficer &&
    hasPermission(user, 'quotations.select_supplier')

  const canReadOrders =
    isOfficer &&
    hasPermission(user, 'purchase_orders.view')

  const canManageOrders =
    isOfficer &&
    hasPermission(user, 'purchase_orders.issue')

  const orderModule =
    ['/orders', '/allocations'].includes(path)

  const quotationModule =
    ['/quotations', '/selection'].includes(path)

  const canAccess = orderModule
    ? canReadOrders
    : canReadRfq && (!quotationModule || canReadQuotes)

  useEffect(() => {
    let active = true

    async function load() {
      if (!canAccess) return

      try {
        if (orderModule) {
          const records = await getPurchaseOrders()

          if (active) setOrders(records)

          if (path === '/orders' &&
              canManageOrders && canReadRfq) {
            const records = await getRfqs()

            if (active) setRfqs(records)
          }
        } else {
          const records = await getRfqs()

          if (active) setRfqs(records)

          if (path === '/rfq' && canManageRfq) {
            const records = await getCycles()

            if (active) setCycles(records)
          }
        }

        if (active) setError('')
      } catch (error) {
        if (!active) return

        if (error.status === 401) onLogout()
        else setError(error.message || 'Unable to load records.')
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
    canReadRfq,
    canManageRfq,
    canManageOrders,
    orderModule,
    path,
    version,
    onLogout,
  ])

  useEffect(() => {
    let active = true

    async function load() {
      if (!selectedId || !canAccess) return

      try {
        const record = orderModule
          ? await getPurchaseOrder(selectedId)
          : await getRfq(selectedId)

        const quotes = quotationModule
          ? await getQuotations(selectedId)
          : []

        let runsForPo = []
        if (orderModule && record?.rfq?.purchasing_cycle_id && record?.status === 'DRAFT') {
          try {
            runsForPo = await getConsolidation(record.rfq.purchasing_cycle_id)
          } catch {
            runsForPo = []
          }
        }

        if (active) {
          setDetail(record)
          setQuotations(quotes)
          setConsolidationRuns(runsForPo)
          setDetailError('')
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) onLogout()
        else setDetailError(error.message)
      } finally {
        if (active) setDetailLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [
    selectedId,
    orderModule,
    quotationModule,
    canAccess,
    version,
    onLogout,
  ])

  function selectRecord(id) {
    setSelectedId(id)
    setDetail(null)
    setQuotations([])
    setDetailError('')
    setDetailLoading(Boolean(id))
  }

  function refresh() {
    setLoading(true)
    setDetailLoading(Boolean(selectedId))
    setError('')
    setDetailError('')
    setVersion(value => value + 1)
  }

  async function execute(operation, message, allowed) {
    if (!allowed || lock.current || loading ||
        detailLoading || error || detailError) {
      throw new Error('Operation is not currently authorised.')
    }

    lock.current = true
    setBusy(true)
    setSuccess('')

    try {
      await operation()
      setSuccess(message)
      refresh()
    } catch (error) {
      if (error.status === 401) onLogout()
      throw error
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  if (!canAccess) {
    return (
      <section className="dashboard-panel">
        <h2>Access Denied</h2>
        <p>Required purchasing role or permission is unavailable.</p>
      </section>
    )
  }

  if (loading) {
    return <p role="status">Loading procurement records...</p>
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

  const rfqRows = rfqs.map(item => ({
    id: item.id,
    reference: item.rfq_number,
    title: item.title,
    cycleId: item.purchasing_cycle_id,
    deadline: item.quotation_deadline,
    status: item.status,
  }))

  const orderRows = orders.map(item => ({
    id: item.id,
    reference: item.po_number,
    rfq: item.rfq?.rfq_number,
    supplier: item.supplierOrganization?.organization_name,
    date: item.po_date,
    delivery: item.expected_delivery_date,
    total: item.total_goods_value,
    status: item.status,
  }))

  const quoteRows = quotations.flatMap(quote =>
    (quote.items || []).map(item => {
      const rfqItem = detail?.items?.find(
        record => String(record.id) === String(item.rfq_item_id)
      )
      const offered = Number(item.offered_quantity)
      const price = Number(item.unit_price)
      const requested = Number(rfqItem?.requested_quantity)
      const lineTotal = Number.isFinite(offered) && Number.isFinite(price)
        ? (offered * price).toFixed(2)
        : '-'
      const coverage = Number.isFinite(offered) && Number.isFinite(requested) && requested > 0
        ? `${Math.min(100, (offered / requested) * 100).toFixed(1)}%`
        : '-'

      return {
        id: item.id,
        reference: quote.quotation_number,
        supplier: quote.invitation?.supplierOrganization
          ?.organization_name,
        product: rfqItem?.product?.product_name ||
          item.rfqItem?.product_id,
        unit: rfqItem?.unit?.abbreviation || rfqItem?.unit?.unit_code || '-',
        requestedQty: rfqItem?.requested_quantity ?? '-',
        quantity: item.offered_quantity,
        coverage,
        unitPrice: item.unit_price,
        lineTotal,
        currency: item.currency_code,
        deliveryDays: item.estimated_delivery_days,
        revision: quote.revision_number,
        status: quote.status,
        validity: quote.valid_until ? String(quote.valid_until).slice(0, 10) : '-',
        remarks: item.remarks || '-',
      }
    })
  )

  const quoteSummaryRows = quotations.map(quote => {
    const items = quote.items || []
    const totalVal = items.reduce((sum, item) => {
      const val = Number(item.offered_quantity) * Number(item.unit_price)
      return Number.isFinite(val) ? sum + val : sum
    }, 0)
    const currencies = [...new Set(items.map(i => i.currency_code).filter(Boolean))]
    return {
      id: quote.id,
      reference: quote.quotation_number,
      supplier: quote.invitation?.supplierOrganization?.organization_name || '-',
      itemCount: items.length,
      currency: currencies.join(', ') || 'LKR',
      totalAmount: totalVal.toFixed(2),
      revision: quote.revision_number,
      validity: quote.valid_until ? String(quote.valid_until).slice(0, 10) : '-',
      submittedAt: quote.submitted_at ? new Date(quote.submitted_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : '-',
      status: quote.status,
    }
  })

  const decisionRows = (detail?.quotationDecisions || []).map(dec => ({
    id: dec.id,
    decisionNumber: dec.decision_number,
    quotationRef: dec.selectedQuotation?.quotation_number || `#${dec.selected_quotation_id}`,
    revision: dec.selectedQuotation?.revision_number ?? '-',
    status: dec.decision_status,
    justification: dec.justification,
    decidedAt: dec.decided_at ? new Date(dec.decided_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : '-',
    current: dec.is_current ? 'Yes' : 'No',
  }))

  const poBalanceRows = (detail?.items || []).map(item => {
    const allocatedMilli = (item.allocations || [])
      .filter(a => a.status === 'ACTIVE')
      .reduce((sum, row) => sum + Math.round(Number(row.allocated_quantity) * 1000), 0)
    const orderedMilli = Math.round(Number(item.ordered_quantity) * 1000)
    const unallocatedMilli = Math.max(0, orderedMilli - allocatedMilli)
    return {
      id: item.id,
      product: item.product?.product_name || item.product_id,
      unit: item.unit?.abbreviation || item.unit?.unit_code || '-',
      ordered: item.ordered_quantity,
      allocated: (allocatedMilli / 1000).toFixed(3),
      unallocated: (unallocatedMilli / 1000).toFixed(3),
    }
  })

  const allocatedSourceIds = new Set(
    (detail?.items || []).flatMap(item =>
      (item.allocations || []).filter(a => a.status === 'ACTIVE').map(a => String(a.consolidation_allocation_id))
    )
  )
  const matchingConsolidationRun = consolidationRuns.find(r => r.status === 'COMPLETED') || consolidationRuns[0]
  const eligibleAllocationOptions = (detail?.items || []).flatMap(poItem => {
    const cItemId = poItem.rfqItem?.consolidation_item_id
    const cItem = (matchingConsolidationRun?.items || []).find(ci => String(ci.id) === String(cItemId))
    return (cItem?.allocations || [])
      .filter(alloc => alloc.allocation_status === 'ELIGIBLE' && alloc.linked_to_purchase_order === false && Number(alloc.eligible_quantity) > 0 && !allocatedSourceIds.has(String(alloc.id)))
      .map(alloc => ({
        value: alloc.id,
        poItemId: poItem.id,
        label: `${alloc.shop?.shop_name || `Shop #${alloc.shop_id}`} — ${poItem.product?.product_name || poItem.product_id} (Eligible: ${alloc.eligible_quantity} ${poItem.unit?.unit_code || ''}) [#${alloc.id}]`,
      }))
  })

  const eligibleQuotes = quotations.filter(
    item => item.status === 'SUBMITTED' &&
      item.is_current
  )

  const eligibleRfqs = rfqs.filter(item =>
    item.status === 'SELECTED' &&
    !orders.some(order =>
      String(order.rfq_id) === String(item.id)
    )
  )

  const validAllocations = Boolean(
    detail?.items?.length &&
    detail.items.every(item => {
      const allocations = item.allocations || []

      const allocatedMilli = allocations.reduce(
        (total, row) => total + Math.round(Number(row.allocated_quantity) * 1000),
        0
      )
      const orderedMilli = Math.round(Number(item.ordered_quantity) * 1000)

      return Number.isSafeInteger(allocatedMilli) &&
        Number.isSafeInteger(orderedMilli) &&
        allocatedMilli > 0 &&
        allocatedMilli <= orderedMilli
    })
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
        disabled={busy}
        onClick={refresh}
      >
        Refresh Records
      </button>

      {path === '/rfq' && canManageRfq && (
        <RfqCreationForm
          cycles={cycles}
          onLogout={onLogout}
          onCreate={form => execute(
            () => createRfq(form),
            'RFQ draft created.',
            canManageRfq
          )}
        />
      )}

      {!orderModule && (
        <Records
          title="Requests for Quotations"
          rows={rfqRows}
          onRefresh={refresh}
          refreshSignal={version}
          columns={[
            ['reference', 'RFQ Reference'],
            ['title', 'Title'],
            ['cycleId', 'Cycle ID'],
            ['deadline', 'Quotation Deadline'],
            ['status', 'Status'],
          ]}
        />
      )}

      {orderModule && (
        <Records
          title="Purchase Orders"
          rows={orderRows}
          onRefresh={refresh}
          refreshSignal={version}
          columns={[
            ['reference', 'PO Reference'],
            ['rfq', 'RFQ Reference'],
            ['supplier', 'Supplier'],
            ['date', 'PO Date'],
            ['delivery', 'Expected Delivery'],
            ['total', 'Goods Value'],
            ['status', 'Status'],
          ]}
        />
      )}

      {path === '/orders' &&
        canManageOrders &&
        eligibleRfqs.length > 0 && (
          <WorkflowForm
            title="Create Purchase Order"
            description="Create an order using an RFQ with a selected quotation."
            buttonLabel="+ Create Purchase Order"
            fields={[
              {
                key: 'rfqId',
                label: 'Selected RFQ',
                type: 'select',
                required: true,
                options: eligibleRfqs.map(item => ({
                  value: item.id,
                  label: item.rfq_number,
                })),
              },
              {
                key: 'deliveryDate',
                label: 'Expected Delivery Date',
                type: 'date',
              },
              {
                key: 'remarks',
                label: 'Remarks',
                type: 'textarea',
              },
            ]}
            onSubmit={form => {
              if (!eligibleRfqs.some(item =>
                String(item.id) === String(form.rfqId)
              )) {
                throw new Error('Select an eligible RFQ.')
              }

              return execute(
                () => createPurchaseOrder(form),
                'Purchase order created.',
                canManageOrders
              )
            }}
          />
        )}

      <RecordSelector
        label={orderModule ? 'Purchase Order' : 'RFQ'}
        records={orderModule ? orders : rfqs}
        value={selectedId}
        onChange={selectRecord}
        disabled={busy}
        getLabel={item => orderModule
          ? `${item.po_number} (${item.status})`
          : `${item.rfq_number} (${item.status})`
        }
      />

      {detailLoading && <p>Loading record details...</p>}

      {detailError && (
        <div className="form-error" role="alert">
          {detailError}
        </div>
      )}

      {detail && !detailLoading && !detailError && (
        <>
          {path === '/rfq' && (
            <>
              <Records
                title="RFQ Product Items"
                rows={(detail.items || []).map(item => ({
                  id: item.id,
                  product: item.product?.product_name ||
                    item.product_id,
                  quantity: item.requested_quantity,
                  unit: item.unit?.unit_name,
                }))}
                columns={[
                  ['product', 'Product'],
                  ['quantity', 'Requested Quantity'],
                  ['unit', 'Unit'],
                ]}
              />

              <Records
                title="Supplier Invitations"
                rows={(detail.supplierInvitations || [])
                  .map(item => ({
                    id: item.id,
                    supplier:
                      item.supplierOrganization?.organization_name ||
                      item.supplier_organization_id,
                    deadline: item.response_deadline,
                    status: item.status,
                  }))
                }
                columns={[
                  ['supplier', 'Supplier'],
                  ['deadline', 'Response Deadline'],
                  ['status', 'Status'],
                ]}
              />

              {decisionRows.length > 0 && (
                <Records
                  title="Quotation Selection Decision History"
                  rows={decisionRows}
                  onRefresh={refresh}
                  refreshSignal={version}
                  columns={[
                    ['decisionNumber', 'Decision #'],
                    ['quotationRef', 'Selected Quotation'],
                    ['revision', 'Revision'],
                    ['status', 'Decision'],
                    ['justification', 'Justification'],
                    ['decidedAt', 'Decided At'],
                    ['current', 'Current'],
                  ]}
                />
              )}

              {canManageRfq &&
                detail.status === 'DRAFT' &&
                new Date(detail.quotation_deadline) > new Date() &&
                detail.items?.length > 0 &&
                detail.supplierInvitations?.length > 0 && (
                  <WorkflowForm
                    key={detail.id}
                    title="Issue RFQ"
                    description="Publish the selected draft RFQ."
                    buttonLabel="Issue RFQ"
                    fields={[]}
                    onSubmit={() => execute(
                      () => issueRfq(detail.id),
                      'RFQ issued successfully.',
                      canManageRfq
                    )}
                  />
                )}
            </>
          )}

          {quotationModule && (
            <>
              {path === '/quotations' ? (
                <QuotationComparison detail={detail} quotations={quotations} onRefresh={refresh} busy={busy} />
              ) : (<>
              <Records
                title="Quotation Summary"
                rows={quoteSummaryRows}
                onRefresh={refresh}
                refreshSignal={version}
                columns={[
                  ['reference', 'Quotation'],
                  ['supplier', 'Supplier'],
                  ['itemCount', 'Lines'],
                  ['currency', 'Currency'],
                  ['totalAmount', 'Total Value'],
                  ['revision', 'Revision'],
                  ['validity', 'Valid Until'],
                  ['submittedAt', 'Submitted At'],
                  ['status', 'Status'],
                ]}
              />

              <Records
                title="Supplier Quotation Comparison"
                rows={quoteRows}
                onRefresh={refresh}
                refreshSignal={version}
                columns={[
                  ['reference', 'Quotation'],
                  ['supplier', 'Supplier'],
                  ['product', 'Product'],
                  ['unit', 'Unit'],
                  ['requestedQty', 'Requested Qty'],
                  ['quantity', 'Offered Quantity'],
                  ['coverage', 'Coverage'],
                  ['unitPrice', 'Unit Price'],
                  ['lineTotal', 'Line Total'],
                  ['currency', 'Currency'],
                  ['deliveryDays', 'Delivery Days'],
                  ['revision', 'Revision'],
                  ['validity', 'Valid Until'],
                  ['remarks', 'Item Remarks'],
                  ['status', 'Status'],
                ]}
              />
              </>)}

              {decisionRows.length > 0 && (
                <Records
                  title="Quotation Decision History"
                  rows={decisionRows}
                  onRefresh={refresh}
                  refreshSignal={version}
                  columns={[
                    ['decisionNumber', 'Decision #'],
                    ['quotationRef', 'Selected Quotation'],
                    ['status', 'Decision'],
                    ['justification', 'Justification'],
                    ['decidedAt', 'Decided At'],
                    ['current', 'Current'],
                  ]}
                />
              )}

              {path === '/selection' &&
                canSelect &&
                ['OPEN', 'UNDER_EVALUATION'].includes(detail.status) &&
                eligibleQuotes.length > 0 && (
                  <WorkflowForm
                    key={detail.id}
                    title="Select Supplier Quotation"
                    description="Record a justified selection. Other current quotations will be rejected by the backend."
                    buttonLabel="Select Supplier"
                    fields={[
                      {
                        key: 'quotationId',
                        label: 'Submitted Quotation',
                        type: 'select',
                        required: true,
                        options: eligibleQuotes.map(item => ({
                          value: item.id,
                          label: `${item.quotation_number} - ${
                            item.invitation?.supplierOrganization
                              ?.organization_name || ''
                          }`,
                        })),
                      },
                      {
                        key: 'justification',
                        label: 'Selection Justification',
                        type: 'textarea',
                        required: true,
                      },
                    ]}
                    onSubmit={form => {
                      if (!eligibleQuotes.some(item =>
                        String(item.id) === String(form.quotationId)
                      )) {
                        throw new Error('Select a submitted quotation.')
                      }

                      return execute(
                        () => selectQuotation(
                          detail.id,
                          form.quotationId,
                          form.justification
                        ),
                        'Supplier selection recorded.',
                        canSelect
                      )
                    }}
                  />
                )}
            </>
          )}

          {orderModule && (
            <>
              <section className="management-card">
                <h2>Purchase Order Summary</h2>
                <div className="settings-values">
                  <div className="settings-row">
                    <span>PO Number</span>
                    <strong>{detail.po_number || `#${detail.id}`}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Status</span>
                    <strong>{detail.status || 'Unknown'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Supplier</span>
                    <strong>{detail.supplierOrganization?.organization_name || 'Assigned Supplier'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Expected Delivery</span>
                    <strong>{detail.expected_delivery_date ? String(detail.expected_delivery_date).slice(0, 10) : 'Not specified'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Issued At</span>
                    <strong>{detail.issued_at ? new Date(detail.issued_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : 'Not issued'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Total Goods Value</span>
                    <strong>LKR {detail.total_goods_value ?? '0.00'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Supplier Acknowledgement</span>
                    <strong>{detail.acknowledgement?.response_status || 'PENDING'}</strong>
                  </div>
                  <div className="settings-row">
                    <span>Acknowledged At</span>
                    <strong>
                      {detail.acknowledgement?.responded_at
                        ? new Date(detail.acknowledgement.responded_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
                        : 'Pending'}
                    </strong>
                  </div>
                  {detail.remarks && (
                    <div className="settings-row">
                      <span>Remarks</span>
                      <strong>{detail.remarks}</strong>
                    </div>
                  )}
                </div>
              </section>

              {(detail.acknowledgement_history || []).length > 0 && (
                <Records
                  title="Supplier Acknowledgement History"
                  rows={detail.acknowledgement_history.map(ack => ({
                    id: ack.id,
                    type: ack.response_type,
                    status: ack.response_status,
                    respondedAt: ack.responded_at
                      ? new Date(ack.responded_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })
                      : '-',
                    remarks: ack.response_remarks || '-',
                  }))}
                  columns={[
                    ['type', 'Response Type'],
                    ['status', 'Status'],
                    ['respondedAt', 'Responded At'],
                    ['remarks', 'Remarks'],
                  ]}
                />
              )}

              <Records
                title="Purchase Order Items"
                rows={(detail.items || []).map(item => ({
                  id: item.id,
                  product: item.product?.product_name ||
                    item.product_id,
                  unit: item.unit?.abbreviation || item.unit?.unit_code || '-',
                  quantity: item.ordered_quantity,
                  price: item.unit_price,
                  total: item.line_total,
                }))}
                columns={[
                  ['product', 'Product'],
                  ['unit', 'Unit'],
                  ['quantity', 'Ordered Quantity'],
                  ['price', 'Unit Price'],
                  ['total', 'Line Total'],
                ]}
              />

              <Records
                title="Allocation Balance Summary"
                rows={poBalanceRows}
                columns={[
                  ['product', 'Product'],
                  ['unit', 'Unit'],
                  ['ordered', 'Ordered Quantity'],
                  ['allocated', 'Allocated Quantity'],
                  ['unallocated', 'Remaining Unallocated'],
                ]}
              />

              <Records
                title="Shop Allocations"
                rows={(detail.items || []).flatMap(item =>
                  (item.allocations || []).map(row => ({
                    id: row.id,
                    shop: row.shop?.shop_name
                      ? `${row.shop.shop_name}${row.shop.shop_code ? ` (${row.shop.shop_code})` : ''}`
                      : `Shop #${row.shop_id}`,
                    product: item.product?.product_name ||
                      item.product_id,
                    unit: item.unit?.abbreviation || item.unit?.unit_code || '-',
                    sourceId: row.consolidation_allocation_id,
                    quantity: row.allocated_quantity,
                    value: row.allocated_goods_value,
                    status: row.status,
                  }))
                )}
                columns={[
                  ['shop', 'Shop'],
                  ['product', 'Product'],
                  ['unit', 'Unit'],
                  ['sourceId', 'Consolidation Allocation ID'],
                  ['quantity', 'Allocated Quantity'],
                  ['value', 'Allocated Goods Value'],
                  ['status', 'Status'],
                ]}
              />

              {canManageOrders &&
                detail.status === 'DRAFT' &&
                (detail.items || []).length > 0 && (
                  <AllocationModes key={`modes-${detail.id}-${version}`} order={detail} runs={consolidationRuns} busy={busy}
                    onSubmit={rows => execute(
                      () => addPurchaseOrderAllocations(detail.id, rows),
                      'Bulk shop allocations recorded.',
                      canManageOrders
                    )}>
                  {eligibleAllocationOptions.length === 0 ? <section className="management-card"><p role="status">No eligible consolidation allocations available</p><button type="button" disabled>+ Add Shop Allocation</button></section> : <WorkflowForm
                    key={`alloc-${detail.id}-${eligibleAllocationOptions.length}`}
                    title="Add Shop Allocation"
                    description="Link a consolidation allocation to a draft purchase order item. The shop is resolved by the backend from the consolidation allocation."
                    buttonLabel="+ Add Shop Allocation"
                    fields={[
                      {
                        key: 'poItemId',
                        label: 'Purchase Order Item',
                        type: 'select',
                        required: true,
                        options: (detail.items || []).map(item => ({
                          value: item.id,
                          label: `${item.product?.product_name || item.product_id} (Ordered: ${item.ordered_quantity} ${item.unit?.unit_code || ''})`,
                        })),
                      },
                      {
                            key: 'consolidationAllocationId',
                            label: 'Consolidation Allocation',
                            type: 'select',
                            required: true,
                            options: eligibleAllocationOptions,
                          },
                      {
                        key: 'allocatedQuantity',
                        label: 'Allocated Quantity',
                        type: 'text',
                        required: true,
                      },
                    ]}
                    onSubmit={form => {
                      if (!eligibleAllocationOptions.some(option => String(option.value) === String(form.consolidationAllocationId) && String(option.poItemId) === String(form.poItemId))) {
                        throw new Error('Select an available consolidation allocation for the purchase order item.')
                      }
                      return execute(
                        () => addPurchaseOrderAllocations(detail.id, [form]),
                        'Shop allocation recorded.',
                        canManageOrders
                      )
                    }}
                  />}
                  </AllocationModes>
                )}

              {path === '/orders' &&
                canManageOrders &&
                detail.status === 'DRAFT' &&
                validAllocations && (
                  <WorkflowForm
                    key={detail.id}
                    title="Issue Purchase Order"
                    description="Issue a draft order with valid existing allocations."
                    buttonLabel="Issue Purchase Order"
                    fields={[]}
                    onSubmit={() => execute(
                      () => issuePurchaseOrder(detail.id),
                      'Purchase order issued.',
                      canManageOrders
                    )}
                  />
                )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export default ProcurementLiveWorkspace
