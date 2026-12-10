import { useRef } from 'react';
import { searchFilterCopy } from './searchFilterCopy.js';
import './SearchFilterControls.css';

export function ClearableSearchInput({
  value = '',
  onChange,
  onClear,
  placeholder,
  ariaLabel,
  clearAriaLabel,
  type = 'search',
  maxLength,
  language = 'en',
  disabled = false,
  className = '',
  wrapClassName = '',
  id,
}) {
  const inputRef = useRef(null);
  const copy = searchFilterCopy[language] || searchFilterCopy.en;
  const clearLabel = clearAriaLabel || copy.clearSearch;

  function handleClear() {
    onClear?.();
    inputRef.current?.focus();
  }

  return (
    <span className={`sw-search-wrap ${wrapClassName} ${className}`.trim()}>
      <input
        ref={inputRef}
        id={id}
        type={type}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        disabled={disabled}
        onChange={onChange}
      />
      {Boolean(value) && (
        <button
          type="button"
          className="sw-search-clear"
          aria-label={clearLabel}
          title={clearLabel}
          disabled={disabled}
          onClick={handleClear}
        >
          ×
        </button>
      )}
    </span>
  );
}

export function ActiveFilterChips({
  filters = [],
  onResetAll,
  language = 'en',
  disabled = false,
}) {
  if (!filters.length) return null;
  const copy = searchFilterCopy[language] || searchFilterCopy.en;

  return (
    <div className="sw-active-filters" role="region" aria-label={copy.activeFilters}>
      {filters.map(item => (
        <span key={item.key} className="sw-filter-chip">
          <span>{item.label}</span>
          <button
            type="button"
            className="sw-filter-chip-remove"
            aria-label={`${copy.removeFilter}: ${item.label}`}
            disabled={disabled}
            onClick={item.onRemove}
          >
            ×
          </button>
        </span>
      ))}
      {onResetAll && filters.length > 1 && (
        <button
          type="button"
          className="sw-reset-btn"
          disabled={disabled}
          onClick={onResetAll}
        >
          {copy.resetFilters}
        </button>
      )}
    </div>
  );
}

export function EmptyFilterActions({
  hasSearch = false,
  hasFilters = false,
  onClearSearch,
  onResetFilters,
  language = 'en',
  disabled = false,
}) {
  if (!hasSearch && !hasFilters) return null;
  const copy = searchFilterCopy[language] || searchFilterCopy.en;

  return (
    <div className="sw-empty-actions">
      {hasSearch && onClearSearch && (
        <button type="button" className="sw-reset-btn" disabled={disabled} onClick={onClearSearch}>
          {copy.clearSearch}
        </button>
      )}
      {hasFilters && onResetFilters && (
        <button type="button" className="sw-reset-btn" disabled={disabled} onClick={onResetFilters}>
          {copy.resetFilters}
        </button>
      )}
    </div>
  );
}
