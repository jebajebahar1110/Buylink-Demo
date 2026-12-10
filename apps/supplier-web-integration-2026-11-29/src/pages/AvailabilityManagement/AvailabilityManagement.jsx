import AvailabilityHistory from '../AvailabilityManagement/AvailabilityHistory.jsx';
import { useState } from 'react';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './AvailabilityManagement.css';
import { useCatalogue } from '../../services/useCatalogue.js';
import { catalogueLabels } from '../../services/catalogueLabels.js';

const translations = {
  en: {
    breadcrumb: 'Supplier Portal / Availability Management',
    title: 'Availability Management',


    search: 'Search products...',
    allCategories: 'All Categories',
    allStatuses: 'All Stock Statuses',
    productId: 'Product ID',
    productName: 'Product Name',
    category: 'Category',
    unit: 'Unit',
    quantity: 'Available Quantity',
    status: 'Stock Status',
    updated: 'Last Updated',
    actions: 'Actions',
    inStock: 'In Stock',
    lowStock: 'Low Stock',
    outOfStock: 'Out of Stock',
    update: 'Update Stock',
    history: 'Stock History',
    updateTitle: 'Update Stock Quantity',
    currentQuantity: 'Current Quantity',
    newQuantity: 'New Available Quantity',

    cancel: 'Cancel',
    close: 'Close',
    date: 'Date & Time',
    oldQuantity: 'Old Quantity',
    changedQuantity: 'New Quantity',
    noHistory: 'No stock changes recorded yet.',
    noProducts: 'No products found.',
    invalidQuantity: 'Enter a valid quantity of zero or more.',
    sameQuantity: 'The new quantity must be different from the current quantity.',

  },
  ta: {
    breadcrumb: 'வழங்குநர் தளம் / இருப்பு மேலாண்மை',
    title: 'இருப்பு மேலாண்மை',

    notice: 'கிடைக்கும் இருப்பை மாற்றலாம். பொருள் விவரங்களை சங்க நிர்வாகி நிர்வகிக்கிறார்.',
    search: 'பொருட்களைத் தேடுங்கள்...',
    allCategories: 'அனைத்து வகைகளும்',
    allStatuses: 'அனைத்து இருப்பு நிலைகளும்',
    productId: 'பொருள் அடையாள எண்',
    productName: 'பொருளின் பெயர்',
    category: 'வகை',
    unit: 'அலகு',
    quantity: 'கிடைக்கும் அளவு',
    status: 'இருப்பு நிலை',
    updated: 'கடைசியாக மாற்றிய தேதி',
    actions: 'செயல்கள்',
    inStock: 'இருப்பு உள்ளது',
    lowStock: 'குறைந்த இருப்பு',
    outOfStock: 'இருப்பு இல்லை',
    update: 'இருப்பை மாற்று',
    history: 'இருப்பு வரலாறு',
    updateTitle: 'இருப்பு அளவை மாற்று',
    currentQuantity: 'தற்போதைய அளவு',
    newQuantity: 'புதிய இருப்பு அளவு',

    cancel: 'ரத்துசெய்',
    close: 'மூடு',
    date: 'தேதி மற்றும் நேரம்',
    oldQuantity: 'பழைய அளவு',
    changedQuantity: 'புதிய அளவு',
    noHistory: 'இதுவரை இருப்பு மாற்றங்கள் பதிவு செய்யப்படவில்லை.',
    noProducts: 'பொருட்கள் எதுவும் கிடைக்கவில்லை.',
    invalidQuantity: 'பூஜ்ஜியம் அல்லது அதற்கு அதிகமான சரியான அளவை உள்ளிடவும்.',
    sameQuantity: 'புதிய அளவு தற்போதைய அளவிலிருந்து வேறுபட வேண்டும்.',
    success: 'இருப்பு மாற்றப்பட்டு வரலாற்றில் பதிவு செய்யப்பட்டது (மாதிரி மட்டும்).',
  },
  si: {
    breadcrumb: 'සැපයුම්කරු ද්වාරය / තොග කළමනාකරණය',
    title: 'තොග කළමනාකරණය',

    notice: 'ඔබගේ තොග ප්‍රමාණය යාවත්කාලීන කළ හැක. නිෂ්පාදන විස්තර පරිපාලක කළමනාකරණය කරයි.',
    search: 'නිෂ්පාදන සොයන්න...',
    allCategories: 'සියලුම කාණ්ඩ',
    allStatuses: 'සියලුම තොග තත්ත්ව',
    productId: 'නිෂ්පාදන අංකය',
    productName: 'නිෂ්පාදන නම',
    category: 'කාණ්ඩය',
    unit: 'ඒකකය',
    quantity: 'පවතින ප්‍රමාණය',
    status: 'තොග තත්ත්වය',
    updated: 'අවසන් යාවත්කාලීනය',
    actions: 'ක්‍රියා',
    inStock: 'තොග ඇත',
    lowStock: 'අඩු තොග',
    outOfStock: 'තොග නැත',
    update: 'තොග යාවත්කාලීන කරන්න',
    history: 'තොග ඉතිහාසය',
    updateTitle: 'තොග ප්‍රමාණය යාවත්කාලීන කරන්න',
    currentQuantity: 'වත්මන් ප්‍රමාණය',
    newQuantity: 'නව තොග ප්‍රමාණය',

    cancel: 'අවලංගු කරන්න',
    close: 'වසන්න',
    date: 'දිනය සහ වේලාව',
    oldQuantity: 'පැරණි ප්‍රමාණය',
    changedQuantity: 'නව ප්‍රමාණය',
    noHistory: 'තවම තොග වෙනස්කම් වාර්තා වී නොමැත.',
    noProducts: 'නිෂ්පාදන හමු නොවීය.',
    invalidQuantity: 'බිංදුව හෝ ඊට වැඩි වලංගු ප්‍රමාණයක් ඇතුළත් කරන්න.',
    sameQuantity: 'නව ප්‍රමාණය වත්මන් ප්‍රමාණයට වඩා වෙනස් විය යුතුය.',
    success: 'තොග යාවත්කාලීන කර ඉතිහාසයට එක් කරන ලදී (ආදර්ශ පමණි).',
  },
};

function getStockStatus(record) {
  if (!record) return 'notConfigured';
  if (record.status !== 'ACTIVE') return 'inactive';
  return record.is_available === true ? 'inStock' : record.is_available === false ? 'outOfStock' : 'notReported';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(value.includes('T')
      ? { hour: '2-digit', minute: '2-digit' }
      : {}),
  }).format(date);
}

function AvailabilityManagement({ language = 'en', token, onUnauthorized, initialSearch = '' }) {
  const t = translations[language] || translations.en;
  const l = catalogueLabels[language] || catalogueLabels.en;

  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [editingProduct, setEditingProduct] = useState(null);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [newQuantity, setNewQuantity] = useState('');
  const [initialPrice, setInitialPrice] = useState('');
  const [available, setAvailable] = useState(false);
  const [errorKey, setErrorKey] = useState('');
  const [success, setSuccess] = useState(false);

  const { rows: filteredProducts, categories, loading, saving, save, error, reload } = useCatalogue(token, onUnauthorized, true, {
    search: searchTerm, category_id: selectedCategory, status: 'ACTIVE', availability_state: selectedStatus
  });

  function handleEdit(product) {
    setEditingProduct(product);
    setNewQuantity(String(product.availability?.minimum_order_quantity ?? ''));
    setAvailable(product.availability?.is_available ?? true);
    setInitialPrice('');
    setErrorKey('');
    setSuccess(false);
  }

  function handleCancel() {
    if (saving) return;
    setEditingProduct(null);
    setNewQuantity('');
    setErrorKey('');
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!editingProduct || saving || error) return;
    const moq = newQuantity.trim();
    const moqChanged = moq !== String(editingProduct.availability?.minimum_order_quantity ?? '');
    if (moqChanged && moq && (!/^\d{1,9}(?:\.\d{1,3})?$/.test(moq) || Number(moq) <= 0)) {
      setErrorKey('positiveMoq');
      return;
    }
    const changes = { is_available: available };
    if (moqChanged) changes.minimum_order_quantity = moq || null;
    if (!editingProduct.availability) {
      const price = initialPrice.trim();
      if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(price) || Number(price) <= 0) {
        setErrorKey('positivePrice');
        return;
      }
      changes.indicative_unit_price = price;
    }
    if (!(await save(editingProduct, changes))) return;
    setEditingProduct(null);
    setNewQuantity('');
    setErrorKey('');
    setSuccess(true);
  }

  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  const hasSearch = searchTerm.trim().length > 0;
  const hasCategoryFilter = selectedCategory !== 'All';
  const hasStatusFilter = selectedStatus !== 'All';
  const selectedCategoryLabel = categories.find(category => String(category.id) === String(selectedCategory))?.category_name || selectedCategory;
  const statusLabels = {
    inStock: l.available,
    notConfigured: l.noRecord,
    inactive: l.inactive,
    outOfStock: l.unavailable,
  };

  function clearSearch() {
    setSearchTerm('');
  }

  function resetAllFilters() {
    setSearchTerm('');
    setSelectedCategory('All');
    setSelectedStatus('All');
  }

  function handleRefresh() {
    resetAllFilters();
    reload();
  }

  const activeFilters = [
    ...(hasSearch
      ? [{ key: 'search', label: `${searchTerm.trim()}`, onRemove: clearSearch }]
      : []),
    ...(hasCategoryFilter
      ? [{ key: 'category', label: `${t.category}: ${selectedCategoryLabel}`, onRemove: () => setSelectedCategory('All') }]
      : []),
    ...(hasStatusFilter
      ? [{ key: 'status', label: `${l.availability}: ${statusLabels[selectedStatus] || selectedStatus}`, onRemove: () => setSelectedStatus('All') }]
      : []),
  ];

  return (
    <div className="availability-management-page">
      <div className="availability-page-heading">
        <div>
          <p className="availability-breadcrumb">{t.breadcrumb}</p>
          <h2>{t.title}</h2>
        </div>
      </div>


      {success && (
        <div className="availability-success-message" role="status">
          {l.saved}
        </div>
      )}

      {loading && <p role="status">{l.loading}</p>}

      {error && <p role="alert">{l[error]} <button type="button" onClick={reload}>{l.reload}</button></p>}
      <section className="availability-list-card">
        <div className="availability-toolbar">
          <ClearableSearchInput
            value={searchTerm}
            maxLength={180}
            placeholder={t.search}
            ariaLabel={t.search}
            language={language}
            onChange={(event) => setSearchTerm(event.target.value)}
            onClear={clearSearch}
          />

          <select
            value={selectedCategory}
            aria-label={t.allCategories}
            onChange={(event) => setSelectedCategory(event.target.value)}
          >
            <option value="All">{t.allCategories}</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.category_name}</option>)}
          </select>

          <select
            value={selectedStatus}
            aria-label={l.availability}
            onChange={(event) => setSelectedStatus(event.target.value)}
          >
            <option value="All">{l.availability}</option>
            <option value="inStock">{l.available}</option>
            <option value="notConfigured">{l.noRecord}</option>
            <option value="inactive">{l.inactive}</option>
            <option value="outOfStock">{l.unavailable}</option>
          </select>

          <button type="button" className="sw-refresh-btn" disabled={loading} onClick={handleRefresh}>{sf.refresh}</button>
        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} language={language} />

        <div className="availability-table-wrapper">
          <table className="availability-table">
            <thead>
              <tr>
                <th>{t.productId}</th>
                <th>{t.productName}</th>
                <th>{t.category}</th>
                <th>{t.unit}</th>
                <th>{l.moq}</th>
                <th>{l.availability}</th>
                <th>{t.updated}</th>
                <th>{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const status = getStockStatus(product.availability);

                return (
                  <tr key={product.id}>
                    <td>{product.id}</td>
                    <td>{product.name}</td>
                    <td>{product.category}</td>
                    <td>{product.unit}</td>
                    <td>{product.availability?.minimum_order_quantity ?? l.notReported}</td>
                    <td>
                      <span className={`availability-status ${status}`}>
                        {status === 'inStock' ? l.available : status === 'outOfStock' ? l.unavailable : status === 'inactive' ? l.inactive : l.noRecord}
                      </span>
                      {status === 'inactive' && <p>{l.adminHelp}</p>}
                    </td>
                    <td>{formatDate(product.updatedAt)}</td>
                    <td>
                      <div className="availability-row-actions">
                        <button
                          type="button"
                          className="availability-edit-button"
                          disabled={loading || saving || !!error || status === 'inactive'}
                          title={status === 'inactive' ? l.adminHelp : undefined}
                          onClick={() => handleEdit(product)}
                        >
                          {!product.availability ? l.configure : l.updateAvailability}
                        </button>

                        <button
                          type="button"
                          className="availability-history-button"
                          disabled={!product.availability}
                        onClick={() => setHistoryProduct(product)}
                        >
                          {l.history}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!loading && !error && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={8} className="availability-empty">
                    <div>{t.noProducts}</div>
                    {(hasSearch || hasCategoryFilter || hasStatusFilter) && (
                      <EmptyFilterActions
                        hasSearch={hasSearch}
                        hasFilters={hasCategoryFilter || hasStatusFilter}
                        onClearSearch={clearSearch}
                        onResetFilters={resetAllFilters}
                        language={language}
                      />
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Update Stock Modal */}
      {editingProduct && (
        <div
          className="availability-modal-overlay"
          onClick={handleCancel}
        >
          <section
            className="availability-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-update-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="availability-update-title">{l.updateAvailability}</h3>
            <p className="availability-modal-product">
              {editingProduct.name} ({editingProduct.id})
            </p>

            <p className="availability-current-value">
              {l.moq}: {editingProduct.availability?.minimum_order_quantity ?? l.notReported} {editingProduct.unit}
            </p>

            {error && <p role="alert">{l[error]} <button type="button" onClick={() => { handleCancel(); reload(); }}>{l.reload}</button></p>}
            <form noValidate onSubmit={handleSave}>
              {!editingProduct.availability && <>
                <label htmlFor="initialPrice">{l.priceLabel} (LKR)</label>
                <input id="initialPrice" inputMode="decimal" value={initialPrice} disabled={saving}
                  onChange={event => setInitialPrice(event.target.value)} />
              </>}
              <label htmlFor="availabilityFlag">{l.availability}</label>
              <select id="availabilityFlag" value={String(available)} disabled={saving} onChange={event => setAvailable(event.target.value === 'true')}>
                <option value="true">{l.available}</option>
                <option value="false">{l.unavailable}</option>
              </select>
              <label htmlFor="newMinimumOrderQuantity">
                {l.moq} ({editingProduct.unit})
              </label>
              <input
                id="newMinimumOrderQuantity"
                inputMode="decimal"
                disabled={saving}
                value={newQuantity}
                onChange={(event) => {
                  setNewQuantity(event.target.value);
                  setErrorKey('');
                }}
              />

              {errorKey && (
                <p className="availability-error-message" role="alert">
                  {l[errorKey] || t[errorKey]}
                </p>
              )}

              <div className="availability-modal-actions">
                <button
                  type="button"
                  className="availability-cancel-button"
                  onClick={handleCancel}
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="availability-save-button"
                  disabled={saving || !!error}
                >
                  {l.saveChanges}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Stock History Modal */}
      {historyProduct && (
        <div
          className="availability-modal-overlay"
          onClick={() => setHistoryProduct(null)}
        >
          <section
            className="availability-modal availability-history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-history-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="availability-history-title">{l.history}</h3>
            <p className="availability-modal-product">
              {historyProduct.name} ({historyProduct.id})
            </p>

            <AvailabilityHistory productId={historyProduct.databaseId} token={token} onUnauthorized={onUnauthorized}
              labels={l} formatDate={formatDate} />

            <div className="availability-modal-actions">
              <button
                type="button"
                className="availability-save-button"
                onClick={() => setHistoryProduct(null)}
              >
                {t.close}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AvailabilityManagement;
