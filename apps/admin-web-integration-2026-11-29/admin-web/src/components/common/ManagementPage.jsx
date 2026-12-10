
import { useId, useRef, useState } from 'react'
import { ActiveFilterChips, EmptyFilterActions } from './SearchFilterBar'

function ManagementPage({
  title,
  description,
  singular,
  columns = [],
  fields = [],
  records = [],
  onSave,
  canManage = false,
  loading = false,
  loadError = '',
  onRefresh,
  refreshSignal = 0,
}) {
  const formId = useId()
  const searchInputRef = useRef(null)
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [prevRefreshSignal, setPrevRefreshSignal] = useState(refreshSignal)

  if (refreshSignal !== prevRefreshSignal) {
    setPrevRefreshSignal(refreshSignal)
    setSearch('')
    setStatus('all')
    setPage(1)
  }

  function clearSearch() {
    setSearch('')
    setPage(1)
    searchInputRef.current?.focus()
  }

  function resetAllFilters() {
    setSearch('')
    setStatus('all')
    setPage(1)
  }

  function handleRefresh() {
    resetAllFilters()
    if (onRefresh) {
      onRefresh()
    }
  }

  const pageSize = 10

  // BuyLink Relationship Fields

  const statuses = [
    ...new Set(records.map(record => record.status).filter(Boolean)),
  ]

  const hasSearch = search.trim().length > 0
  const hasStatusFilter = status !== 'all'
  const activeFilters = [
    ...(hasSearch
      ? [{ key: 'search', label: `Search: "${search.trim()}"`, onRemove: clearSearch }]
      : []),
    ...(hasStatusFilter
      ? [{
          key: 'status',
          label: `Status: ${status}`,
          onRemove: () => {
            setStatus('all')
            setPage(1)
          },
        }]
      : []),
  ]

  const filteredRecords = records.filter(record => {
    const matchesSearch = columns.some(column =>
      String(record[column.key] ?? '')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )

    return matchesSearch &&
      (status === 'all' || String(record.status) === status)
  })


  const totalPages = Math.max(
    1,
    Math.ceil(filteredRecords.length / pageSize)
  )

  const currentPage = Math.min(page, totalPages)

  const visibleRecords = filteredRecords.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  function openForm(mode, record = null) {
    setError('')

    setForm(
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          record?.[field.key] ?? '',
        ])
      )
    )

    setModal({ mode, record })
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')

    if (!canManage || modal?.mode === 'view') {
      setError('You do not have permission to modify records.')
      return
    }

    for (const field of fields) {
      if (
        field.required &&
        !String(form[field.key] ?? '').trim()
      ) {
        setError(`${field.label} is required.`)
        return
      }
    }

    for (const field of fields) {
      if (
        field.type === 'select' &&
        String(form[field.key] ?? '').trim()
      ) {
        const valid = (field.options || []).some(option =>
          String(option.value) === String(form[field.key])
        )

        const unchanged =
          modal.mode === 'edit' &&
          String(modal.record?.[field.key]) ===
            String(form[field.key])

        if (!valid && !unchanged) {
          setError(`Select a valid ${field.label.toLowerCase()}.`)
          return
        }
      }
    }

    if (!onSave) {
      setError(
        'Backend service is not connected. No changes have been saved.'
      )
      return
    }

    setSaving(true)

    try {
      await onSave(form, modal.record)
      setModal(null)
    } catch (error) {
      setError(
        error.message || 'Unable to save the record.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="management-page">
      <div className="management-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>

        {canManage && (
          <button
            className="primary-button"
            onClick={() => openForm('add')}
          >
            + Add {singular}
          </button>
        )}
      </div>

      <section className="management-card">
        <div className="management-toolbar">
          <div className="bl-search-input-wrap">
            <input
              ref={searchInputRef}
              className="management-search" aria-label={`Search ${title.toLowerCase()}`}
              type="search"
              placeholder={`Search ${title.toLowerCase()}...`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
            {Boolean(search) && (
              <button
                type="button"
                className="bl-search-clear-btn"
                aria-label="Clear search"
                onClick={clearSearch}
              >
                ×
              </button>
            )}
          </div>

          {statuses.length > 0 && (
            <select
              className="bl-status-filter"
              aria-label="Filter records by status"
              value={status}
              onChange={event => {
                setStatus(event.target.value)
                setPage(1)
              }}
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
            {loadError ? 'Records unavailable' : filteredRecords.length + ' records'}
          </span>
        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} />

        {loadError && (
          <div className="form-error" role="alert">
            {loadError}
          </div>
        )}

        <div className="table-wrapper" role="region" aria-label={`${title} records`} tabIndex={0}>
          <table className="management-table" aria-label={title} aria-busy={loading}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
                <th scope="col">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={columns.length + 1}>
                    Loading records...
                  </td>
                </tr>
              ) : visibleRecords.length === 0 ? (
                <tr>
                  <td
                    className="table-empty"
                    colSpan={columns.length + 1}
                  >
                    <div>
                      {loadError
                        ? 'Data unavailable.'
                        : (hasSearch || hasStatusFilter)
                          ? 'No matching records match the current search or filters.'
                          : 'No records available.'}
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
              ) : (
                visibleRecords.map((record, index) => (
                  <tr key={record.id ?? index}>
                    {columns.map((column) => (
                      <td key={column.key}>
                        {record[column.key] ?? '—'}
                      </td>
                    ))}

                    <td>
                      <div className="table-actions">
                        <button
                          className="secondary-button"
                          onClick={() =>
                            openForm('view', record)
                          }
                        >
                          View
                        </button>

                        {canManage && (
                          <button
                            className="secondary-button"
                            onClick={() =>
                              openForm('edit', record)
                            }
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-pagination">
          <button
            className="secondary-button"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>

          <span>
            Page {currentPage} of {totalPages}
          </span>

          <button
            className="secondary-button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </section>

      {modal && (
        <div className="modal-overlay">
          <section
            className="management-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${formId}-modal-title`}
          >
            <div className="modal-heading">
              <h2 id={`${formId}-modal-title`}>
                {modal.mode === 'add'
                  ? `Add ${singular}`
                  : modal.mode === 'edit'
                    ? `Edit ${singular}`
                    : `${singular} Details`}
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={() => setModal(null)}
              >
                Close
              </button>
            </div>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <form
              className="management-form" aria-busy={saving}
              onSubmit={handleSave}
            >
              {fields.map((field) => (
                <div
                  className="form-group"
                  key={field.key}
                >
                  <label htmlFor={`${formId}-${field.key}`}>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </label>

                  {modal.mode === 'view' ? (
                    <input
                      id={`${formId}-${field.key}`}
                      readOnly
                      value={
                        modal.record?.[field.displayKey || field.key] ??
                        (field.options || []).find(option =>
                          String(option.value) === String(form[field.key])
                        )?.label ??
                        form[field.key] ??
                        ''
                      }
                    />
                  ) : field.type === 'select' ? (
                    <select
                      id={`${formId}-${field.key}`}
                      value={form[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      onChange={event =>
                        setForm(previous => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                    >
                      <option value="">Select {field.label}</option>

                      {(field.options || []).map(option => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      ))}

                      {form[field.key] !== '' &&
                        form[field.key] != null &&
                        !(field.options || []).some(option =>
                          String(option.value) === String(form[field.key])
                        ) && (
                          <option value={form[field.key]}>
                            {modal.record?.[field.displayKey] ||
                              'Current selection'}
                          </option>
                        )}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      id={`${formId}-${field.key}`}
                      rows={4}
                      value={form[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      onChange={event =>
                        setForm(previous => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                    />
                  ) : (
                    <input
                      id={`${formId}-${field.key}`}
                      type={field.type || 'text'}
                      value={form[field.key] ?? ''}
                      required={field.required}
                      disabled={saving}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      onChange={event =>
                        setForm(previous => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                    />
                  )}
                </div>
              ))}

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={saving}
                  onClick={() => setModal(null)}
                >
                  {modal.mode === 'view'
                    ? 'Close'
                    : 'Cancel'}
                </button>

                {modal.mode !== 'view' && canManage && (
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={saving}
                  >
                    {saving
                      ? 'Saving...'
                      : 'Save Changes'}
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

export default ManagementPage


