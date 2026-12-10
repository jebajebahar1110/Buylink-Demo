import { useState } from 'react'

export function RfqCreation({
  cycles = [],
  suppliers = [],
  demandItems = [],
  onCreate,
}) {
  const [open, setOpen] = useState(false)
  const [cycleId, setCycleId] = useState('')
  const [closingDate, setClosingDate] = useState('')
  const [supplierIds, setSupplierIds] = useState([])
  const [productIds, setProductIds] = useState([])
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const approvedSuppliers = suppliers.filter(
    item => item.approved === true
  )

  const eligibleProducts = demandItems.filter(
    item =>
      String(item.cycleId) === cycleId &&
      item.eligibleForRfq === true
  )

  function toggle(setter, id) {
    setter(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    )
  }

  function reset() {
    setCycleId('')
    setClosingDate('')
    setSupplierIds([])
    setProductIds([])
    setNotes('')
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')

    if (!cycles.some(item => String(item.id) === cycleId)) {
      setError('Select a valid purchasing cycle.')
      return
    }

    if (!closingDate) {
      setError('Select the quotation closing date.')
      return
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    if (new Date(`${closingDate}T00:00:00`) < today) {
      setError('Closing date cannot be in the past.')
      return
    }

    if (!productIds.length) {
      setError('Select at least one eligible demand item.')
      return
    }

    if (!supplierIds.length) {
      setError('Select at least one approved supplier.')
      return
    }

    if (!productIds.every(id =>
      eligibleProducts.some(item => item.id === id)
    )) {
      setError('One or more products are not eligible.')
      return
    }

    if (!supplierIds.every(id =>
      approvedSuppliers.some(item => item.id === id)
    )) {
      setError('Only approved suppliers may be invited.')
      return
    }

    if (!onCreate) {
      setError('Backend is unavailable. RFQ has not been created.')
      return
    }

    setSaving(true)

    try {
      await onCreate({
        cycleId: cycles.find(
          item => String(item.id) === cycleId
        ).id,
        closingDate,
        supplierIds,
        demandItemIds: productIds,
        notes: notes.trim(),
      })

      reset()
      setOpen(false)
    } catch (error) {
      setError(error.message || 'Unable to create RFQ.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>Create Request for Quotation</h2>
          <p>
            Prepare an RFQ from eligible consolidated demand.
          </p>
        </div>

        {!open && (
          <button
            className="primary-button"
            onClick={() => {
              reset()
              setOpen(true)
            }}
          >
            + Create RFQ
          </button>
        )}
      </div>

      {open && (
        <form
          className="management-form workflow-form"
          onSubmit={submit}
        >

          <div className="workflow-grid">

            <div className="form-group">
              <label htmlFor="rfq-cycle">Purchasing Cycle</label>

              <select
                id="rfq-cycle"
                value={cycleId}
                required
                disabled={saving}
                onChange={event => {
                  setCycleId(event.target.value)
                  setProductIds([])
                }}
              >
                <option value="">Select Purchasing Cycle</option>

                {cycles.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="rfq-closing">Closing Date</label>

              <input
                id="rfq-closing"
                type="date"
                required
                disabled={saving}
                value={closingDate}
                onChange={event =>
                  setClosingDate(event.target.value)
                }
              />
            </div>

          </div>

          <fieldset className="workflow-fieldset">
            <legend>Eligible Consolidated Demand</legend>

            {eligibleProducts.length === 0 ? (
              <p className="workflow-muted">
                No eligible consolidated demand available.
              </p>
            ) : eligibleProducts.map(item => (
              <label
                className="workflow-option"
                key={item.id}
              >
                <input
                  type="checkbox"
                  checked={productIds.includes(item.id)}
                  disabled={saving}
                  onChange={() =>
                    toggle(setProductIds, item.id)
                  }
                />

                <div>
                  <strong>{item.productName}</strong>
                  <small>
                    Quantity: {item.quantity ?? '-'}
                  </small>
                </div>
              </label>
            ))}
          </fieldset>

          <fieldset className="workflow-fieldset">
            <legend>Approved Suppliers</legend>

            {approvedSuppliers.length === 0 ? (
              <p className="workflow-muted">
                Approved supplier records are unavailable.
              </p>
            ) : approvedSuppliers.map(item => (
              <label
                className="workflow-option"
                key={item.id}
              >
                <input
                  type="checkbox"
                  checked={supplierIds.includes(item.id)}
                  disabled={saving}
                  onChange={() =>
                    toggle(setSupplierIds, item.id)
                  }
                />

                <div>
                  <strong>{item.name}</strong>
                  <small>Approved Supplier</small>
                </div>
              </label>
            ))}
          </fieldset>

          <div className="form-group">
            <label htmlFor="rfq-notes">
              Additional Requirements
            </label>

            <textarea
              id="rfq-notes"
              rows={4}
              value={notes}
              disabled={saving}
              onChange={event => setNotes(event.target.value)}
            />
          </div>

          <div className="readonly-notice">
            Selected demand items: {productIds.length}
            {' | '}
            Selected suppliers: {supplierIds.length}
          </div>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={() => {
                reset()
                setOpen(false)
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="primary-button"
              disabled={saving}
            >
              {saving ? 'Creating...' : 'Create RFQ'}
            </button>
          </div>

        </form>
      )}
    </section>
  )
}

export function MoqOverview({ records = [] }) {

  const evaluated = records.map(item => {
    const demand = Number(item.requestedQuantity)
    const minimum = Number(item.minimumQuantity)

    const valid =
      item.requestedQuantity != null &&
      item.minimumQuantity != null &&
      item.requestedQuantity !== '' &&
      item.minimumQuantity !== '' &&
      Number.isFinite(demand) &&
      Number.isFinite(minimum) &&
      demand >= 0 &&
      minimum > 0

    return {
      ...item,
      calculatedStatus: valid
        ? demand >= minimum
          ? 'MOQ Met'
          : 'Below MOQ'
        : 'Unavailable',
      shortage: valid
        ? Math.max(minimum - demand, 0)
        : null,
    }
  })

  const met = evaluated.filter(
    item => item.calculatedStatus === 'MOQ Met'
  ).length

  const below = evaluated.filter(
    item => item.calculatedStatus === 'Below MOQ'
  ).length

  return (
    <div className="management-page">

      <div className="finance-summary-grid">
        {[
          ['Demand Records', records.length],
          ['MOQ Met', met],
          ['Below MOQ', below],
        ].map(([label, value]) => (
          <section
            className="finance-summary-card"
            key={label}
          >
            <span className="finance-summary-label">
              {label}
            </span>

            <strong className="finance-summary-value">
              {records.length ? value : 'Not available'}
            </strong>
          </section>
        ))}
      </div>

      <section className="management-card">
        <div className="workflow-heading">
          <div>
            <h2>Minimum Order Quantity Review</h2>
            <p>
              Compare demand quantities against supplied MOQ thresholds.
            </p>
          </div>
        </div>

        <div className="table-wrapper" role="region" aria-label="Minimum order quantity analysis" tabIndex={0}>
          <table className="management-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Total Demand</th>
                <th>MOQ</th>
                <th>Additional Quantity Required</th>
                <th>Calculated Status</th>
              </tr>
            </thead>

            <tbody>
              {evaluated.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    Consolidated demand data unavailable.
                  </td>
                </tr>
              ) : evaluated.map(item => (
                <tr key={item.id}>
                  <td>{item.productName}</td>
                  <td>{item.requestedQuantity ?? '-'}</td>
                  <td>{item.minimumQuantity ?? '-'}</td>
                  <td>{item.shortage ?? '-'}</td>
                  <td>
                    <span className={
                      item.calculatedStatus === 'MOQ Met'
                        ? 'workflow-valid'
                        : item.calculatedStatus === 'Below MOQ'
                          ? 'workflow-warning'
                          : 'operation-status'
                    }>
                      {item.calculatedStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="workflow-muted">
          Preliminary quantity comparison only.
          Final RFQ eligibility is determined by the backend.
        </p>

      </section>
    </div>
  )
}

export function QuotationComparison({ records = [] }) {

  const [rfq, setRfq] = useState('')
  const [product, setProduct] = useState('')

  const rfqs = [
    ...new Set(
      records.map(item => item.rfqReference).filter(Boolean)
    ),
  ]

  const matchingRfq = records.filter(
    item => item.rfqReference === rfq
  )

  const products = [
    ...new Set(
      matchingRfq.map(item => item.productId)
        .filter(item => item != null)
    ),
  ]

  const matching = records.filter(
    item =>
      item.rfqReference === rfq &&
      String(item.productId) === product
  )

  const money = value => {
    if (
      value == null ||
      value === '' ||
      !Number.isFinite(Number(value))
    ) {
      return 'Not available'
    }

    return new Intl.NumberFormat('en-LK', {
      style: 'currency',
      currency: 'LKR',
    }).format(Number(value))
  }

  return (
    <section className="management-card workflow-card">

      <div className="workflow-heading">
        <div>
          <h2>Compare Supplier Quotations</h2>
          <p>
            Compare offers for the same RFQ and product.
          </p>
        </div>
      </div>

      <div className="workflow-grid workflow-form">

        <div className="form-group">
          <label htmlFor="compare-rfq">RFQ Reference</label>

          <select
            id="compare-rfq"
            value={rfq}
            onChange={event => {
              setRfq(event.target.value)
              setProduct('')
            }}
          >
            <option value="">Select RFQ</option>
            {rfqs.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="compare-product">Product</label>

          <select
            id="compare-product"
            value={product}
            disabled={!rfq}
            onChange={event => setProduct(event.target.value)}
          >
            <option value="">Select Product</option>

            {products.map(id => (
              <option key={id} value={id}>
                {matchingRfq.find(
                  item => item.productId === id
                )?.productName || id}
              </option>
            ))}
          </select>
        </div>

      </div>

      <div className="table-wrapper" role="region" aria-label="Supplier quotation comparison" tabIndex={0}>
        <table className="management-table comparison-table">
          <thead>
            <tr>
              <th>Comparison Criteria</th>

              {matching.map(item => (
                <th key={item.id}>{item.supplierName}</th>
              ))}

              {matching.length === 0 && (
                <th>Supplier Quotations</th>
              )}
            </tr>
          </thead>

          <tbody>
            {matching.length === 0 ? (
              <tr>
                <td colSpan={2} className="table-empty">
                  Select an available RFQ and product.
                </td>
              </tr>
            ) : [
              ['reference', 'Quotation Reference'],
              ['unitPrice', 'Unit Price', true],
              ['quantity', 'Offered Quantity'],
              ['unit', 'Unit of Measurement'],
              ['totalAmount', 'Total Amount', true],
              ['deliveryDate', 'Delivery Date'],
              ['validUntil', 'Valid Until'],
              ['status', 'Status'],
            ].map(([key, label, isMoney]) => (
              <tr key={key}>
                <th>{label}</th>

                {matching.map(item => (
                  <td key={item.id}>
                    {isMoney
                      ? money(item[key])
                      : item[key] ?? '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="readonly-notice">
        Compare quantity, price, unit, delivery terms
        and quotation validity before supplier selection.
        No supplier is automatically selected.
      </div>

    </section>
  )
}
