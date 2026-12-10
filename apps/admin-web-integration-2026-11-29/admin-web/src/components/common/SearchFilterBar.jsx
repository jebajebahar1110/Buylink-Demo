import { useRef } from 'react'

export function ClearableSearchInput({
  value = '',
  onChange,
  onClear,
  ariaLabel,
  placeholder,
  className = 'management-search',
  wrapClassName = '',
  clearAriaLabel = 'Clear search',
  type = 'search',
  maxLength,
  min,
  step,
  required,
  id,
}) {
  const inputRef = useRef(null)

  function handleClear() {
    onClear?.()
    inputRef.current?.focus()
  }

  return (
    <div className={`bl-search-input-wrap ${wrapClassName}`.trim()}>
      <input
        ref={inputRef}
        id={id}
        className={className}
        type={type}
        aria-label={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        min={min}
        step={step}
        required={required}
        value={value}
        onChange={onChange}
      />
      {Boolean(value) && (
        <button
          type="button"
          className="bl-search-clear-btn"
          aria-label={clearAriaLabel}
          title={clearAriaLabel}
          onClick={handleClear}
        >
          ×
        </button>
      )}
    </div>
  )
}

export function ActiveFilterChips({
  filters = [],
  onResetAll,
  resetLabel = 'Reset Filters',
}) {
  if (!filters.length) return null

  return (
    <div className="bl-active-filters" role="region" aria-label="Active filters">
      {filters.map(item => (
        <span key={item.key} className="bl-filter-chip">
          <span>{item.label}</span>
          <button
            type="button"
            className="bl-filter-chip-remove"
            aria-label={`Remove ${item.label} filter`}
            onClick={item.onRemove}
          >
            ×
          </button>
        </span>
      ))}
      {onResetAll && filters.length > 1 && (
        <button
          type="button"
          className="secondary-button bl-reset-filters-btn"
          onClick={onResetAll}
        >
          {resetLabel}
        </button>
      )}
    </div>
  )
}

export function EmptyFilterActions({
  hasSearch = false,
  hasFilters = false,
  onClearSearch,
  onResetFilters,
}) {
  if (!hasSearch && !hasFilters) return null

  return (
    <div className="bl-empty-filter-actions">
      {hasSearch && onClearSearch && (
        <button
          type="button"
          className="secondary-button"
          onClick={onClearSearch}
        >
          Clear Search
        </button>
      )}
      {hasFilters && onResetFilters && (
        <button
          type="button"
          className="secondary-button"
          onClick={onResetFilters}
        >
          Reset Filters
        </button>
      )}
    </div>
  )
}
