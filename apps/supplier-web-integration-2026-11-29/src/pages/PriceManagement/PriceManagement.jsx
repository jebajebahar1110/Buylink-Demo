import AvailabilityHistory from '../AvailabilityManagement/AvailabilityHistory.jsx';
import { useState } from 'react';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './PriceManagement.css';
import { useCatalogue } from '../../services/useCatalogue.js';
import { catalogueLabels } from '../../services/catalogueLabels.js';

const translations = {
  en: {
    breadcrumb: 'Supplier Portal / Price Management',
    title: 'Price Management',
    description: 'View, update and track your product prices.',
    search: 'Search products...',
    allCategories: 'All Categories',
    productId: 'Product ID',
    productName: 'Product Name',
    category: 'Category',
    unit: 'Unit',
    price: 'Unit Price (LKR)',
    updated: 'Last Updated',
    actions: 'Actions',
    edit: 'Update Price',
    history: 'Price History',
    modalTitle: 'Update Product Price',
    currentPrice: 'Current Price',
    newPrice: 'New Unit Price (LKR)',
    save: 'Save Price',
    cancel: 'Cancel',
    close: 'Close',
    date: 'Date & Time',
    oldPrice: 'Old Price',
    changedPrice: 'New Price',
    noHistory: 'No price changes recorded yet.',
    noProducts: 'No products found.',
    invalidPrice: 'Enter a valid price greater than zero.',
    samePrice: 'The new price must be different from the current price.',

    notice: 'Supplier prices can be updated here. Product details are managed by the Association Administrator.',
  },

  ta: {
    breadcrumb: 'வழங்குநர் தளம் / விலை மேலாண்மை',
    title: 'விலை மேலாண்மை',
    description: 'பொருட்களின் விலைகளைப் பார்க்கவும், மாற்றவும், வரலாற்றைக் கண்காணிக்கவும்.',
    search: 'பொருட்களைத் தேடுங்கள்...',
    allCategories: 'அனைத்து வகைகளும்',
    productId: 'பொருள் அடையாள எண்',
    productName: 'பொருளின் பெயர்',
    category: 'வகை',
    unit: 'அலகு',
    price: 'அலகு விலை (LKR)',
    updated: 'கடைசியாக மாற்றிய தேதி',
    actions: 'செயல்கள்',
    edit: 'விலையை மாற்று',
    history: 'விலை வரலாறு',
    modalTitle: 'பொருளின் விலையை மாற்று',
    currentPrice: 'தற்போதைய விலை',
    newPrice: 'புதிய அலகு விலை (LKR)',
    save: 'விலையைச் சேமி',
    cancel: 'ரத்துசெய்',
    close: 'மூடு',
    date: 'தேதி மற்றும் நேரம்',
    oldPrice: 'பழைய விலை',
    changedPrice: 'புதிய விலை',
    noHistory: 'இதுவரை விலை மாற்றங்கள் பதிவு செய்யப்படவில்லை.',
    noProducts: 'பொருட்கள் எதுவும் கிடைக்கவில்லை.',
    invalidPrice: 'பூஜ்ஜியத்தை விட அதிகமான சரியான விலையை உள்ளிடவும்.',
    samePrice: 'புதிய விலை தற்போதைய விலையிலிருந்து வேறுபட வேண்டும்.',
    success: 'விலை மாற்றப்பட்டு வரலாற்றில் பதிவு செய்யப்பட்டது (மாதிரி மட்டும்).',
    notice: 'வழங்குநர் விலைகளை இங்கே மாற்றலாம். பொருள் விவரங்களை சங்க நிர்வாகி நிர்வகிக்கிறார்.',
  },

  si: {
    breadcrumb: 'සැපයුම්කරු ද්වාරය / මිල කළමනාකරණය',
    title: 'මිල කළමනාකරණය',
    description: 'නිෂ්පාදන මිල බලන්න, යාවත්කාලීන කරන්න සහ ඉතිහාසය පරීක්ෂා කරන්න.',
    search: 'නිෂ්පාදන සොයන්න...',
    allCategories: 'සියලුම කාණ්ඩ',
    productId: 'නිෂ්පාදන අංකය',
    productName: 'නිෂ්පාදන නම',
    category: 'කාණ්ඩය',
    unit: 'ඒකකය',
    price: 'ඒකක මිල (LKR)',
    updated: 'අවසන් යාවත්කාලීනය',
    actions: 'ක්‍රියා',
    edit: 'මිල යාවත්කාලීන කරන්න',
    history: 'මිල ඉතිහාසය',
    modalTitle: 'නිෂ්පාදන මිල යාවත්කාලීන කරන්න',
    currentPrice: 'වත්මන් මිල',
    newPrice: 'නව ඒකක මිල (LKR)',
    save: 'මිල සුරකින්න',
    cancel: 'අවලංගු කරන්න',
    close: 'වසන්න',
    date: 'දිනය සහ වේලාව',
    oldPrice: 'පැරණි මිල',
    changedPrice: 'නව මිල',
    noHistory: 'තවම මිල වෙනස්කම් වාර්තා වී නොමැත.',
    noProducts: 'නිෂ්පාදන හමු නොවීය.',
    invalidPrice: 'බිංදුවට වඩා වැඩි වලංගු මිලක් ඇතුළත් කරන්න.',
    samePrice: 'නව මිල වත්මන් මිලට වඩා වෙනස් විය යුතුය.',
    success: 'මිල යාවත්කාලීන කර ඉතිහාසයට එක් කරන ලදී (ආදර්ශ පමණි).',
    notice: 'සැපයුම්කරු මිල මෙහි වෙනස් කළ හැක. නිෂ්පාදන විස්තර පරිපාලක කළමනාකරණය කරයි.',
  },
};

function PriceManagement({ language = 'en', token, onUnauthorized }) {
  const t = translations[language] || translations.en;
  const l = catalogueLabels[language] || catalogueLabels.en;

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [editingProduct, setEditingProduct] = useState(null);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [newPrice, setNewPrice] = useState('');
  const [errorKey, setErrorKey] = useState('');
  const [success, setSuccess] = useState(false);

  const { rows: filteredProducts, categories, loading, saving, save, error, reload } = useCatalogue(token, onUnauthorized, true, {
    search: searchTerm, category_id: selectedCategory, status: 'ACTIVE'
  });

  function formatPrice(value) {
    return new Intl.NumberFormat('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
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

  function handleEdit(product) {
    setEditingProduct(product);
    setNewPrice(String(product.price ?? ''));
    setErrorKey('');
    setSuccess(false);
  }

  function handleCancel() {
    if (saving) return;
    setEditingProduct(null);
    setNewPrice('');
    setErrorKey('');
  }

  async function handleSave(event) {
    event.preventDefault();

    if (!editingProduct || saving || error) return;

    const value = newPrice.trim();
    if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
      setErrorKey('invalidPrice');
      return;
    }
    if (editingProduct.price !== null && Number(value) === Number(editingProduct.price)) {
      setErrorKey('samePrice');
      return;
    }
    if (!(await save(editingProduct, { indicative_unit_price: value }))) return;
    setEditingProduct(null);
    setNewPrice('');
    setErrorKey('');
    setSuccess(true);
  }

  const sf = searchFilterCopy[language] || searchFilterCopy.en;
  const hasSearch = searchTerm.trim().length > 0;
  const hasCategoryFilter = selectedCategory !== 'All';
  const selectedCategoryLabel = categories.find(category => String(category.id) === String(selectedCategory))?.category_name || selectedCategory;

  function clearSearch() {
    setSearchTerm('');
  }

  function resetAllFilters() {
    setSearchTerm('');
    setSelectedCategory('All');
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
  ];

  return (
    <div className="price-management-page">

      {/* Heading */}
      <div className="price-page-heading">
        <div>
          <p className="price-breadcrumb">
            {t.breadcrumb}
          </p>
          <h2>{t.title}</h2>
          <p>{t.description}</p>
        </div>
      </div>


      {success && (
        <div className="price-success-message" role="status">
          {l.saved}
        </div>
      )}

      {/* Price Table */}
      {loading && <p role="status">{l.loading}</p>}
      <p>{l.editUnavailable}</p>
      {error && <p role="alert">{l[error]} <button type="button" onClick={reload}>{l.reload}</button></p>}
      <section className="price-list-card">
        <div className="price-toolbar">
          <ClearableSearchInput
            value={searchTerm}
            maxLength={180}
            placeholder={t.search}
            ariaLabel={t.search}
            language={language}
            onChange={(event) =>
              setSearchTerm(event.target.value)
            }
            onClear={clearSearch}
          />

          <select
            value={selectedCategory}
            aria-label={t.allCategories}
            onChange={(event) =>
              setSelectedCategory(event.target.value)
            }
          >
            <option value="All">{t.allCategories}</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.category_name}</option>)}
          </select>

          <button type="button" className="sw-refresh-btn" disabled={loading} onClick={handleRefresh}>{sf.refresh}</button>
        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} language={language} />

        <div className="price-table-wrapper">
          <table className="price-table">
            <thead>
              <tr>
                <th>{t.productId}</th>
                <th>{t.productName}</th>
                <th>{t.category}</th>
                <th>{t.unit}</th>
                <th>{l.priceLabel}</th>
                <th>{t.updated}</th>
                <th>{t.actions}</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id}>
                  <td>{product.id}</td>
                  <td>{product.name}</td>
                  <td>{product.category}</td>
                  <td>{product.unit}</td>

                  <td className="price-amount">
                    {product.price == null ? l.notReported : `${product.currency} ${formatPrice(product.price)}`}
                  </td>

                  <td>{product.availability && product.availability.status !== 'ACTIVE' ? l.inactive : formatDate(product.updatedAt)}</td>

                  <td>
                    <div className="price-row-actions">
                      <button
                        type="button"
                        className="price-edit-button"
                        disabled={loading || saving || !!error || product.availability?.status !== 'ACTIVE'}
                        title={product.availability?.status !== 'ACTIVE' ? l.editUnavailable : undefined}
                        onClick={() => handleEdit(product)}
                      >
                        {t.edit}
                      </button>

                      <button
                        type="button"
                        className="price-history-button"
                        disabled={!product.availability}
                        onClick={() => setHistoryProduct(product)}
                      >
                        {t.history}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && !error && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={7} className="price-empty">
                    <div>{t.noProducts}</div>
                    {(hasSearch || hasCategoryFilter) && (
                      <EmptyFilterActions
                        hasSearch={hasSearch}
                        hasFilters={hasCategoryFilter}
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

      {/* Update Price Modal */}
      {editingProduct && (
        <div
          className="price-modal-overlay"
          onClick={handleCancel}
        >
          <section
            className="price-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="price-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="price-modal-title">
              {t.modalTitle}
            </h3>

            <p className="price-modal-product">
              {editingProduct.name} ({editingProduct.id})
            </p>

            <p className="price-current-value">
              {t.currentPrice}: {editingProduct.price == null ? l.notReported : `${editingProduct.currency} ${formatPrice(editingProduct.price)}`}
            </p>

            {error && <p role="alert">{l[error]} <button type="button" onClick={() => { handleCancel(); reload(); }}>{l.reload}</button></p>}
            <form noValidate onSubmit={handleSave}>
              <label htmlFor="newProductPrice">
                {l.priceLabel} ({editingProduct.currency})
              </label>

              <input
                id="newProductPrice"
                type="number"
                min="0.01"
                step="0.01"
                max="9999999999999.99"
                disabled={saving}
                value={newPrice}
                onChange={(event) => {
                  setNewPrice(event.target.value);
                  setErrorKey('');
                }}
                required
              />

              {errorKey && (
                <p className="price-error-message" role="alert">
                  {errorKey === 'invalidPrice' ? l.positivePrice : t[errorKey]}
                </p>
              )}

              <div className="price-modal-actions">
                <button
                  type="button"
                  className="price-cancel-button"
                  onClick={handleCancel}
                >
                  {t.cancel}
                </button>

                <button
                  type="submit"
                  className="price-save-button"
                  disabled={saving || !!error}
                >
                  {t.save}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Price History Modal */}
      {historyProduct && (
        <div
          className="price-modal-overlay"
          onClick={() => setHistoryProduct(null)}
        >
          <section
            className="price-modal price-history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="price-history-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="price-history-title">
              {t.history}
            </h3>

            <p className="price-modal-product">
              {historyProduct.name} ({historyProduct.id})
            </p>

            <AvailabilityHistory productId={historyProduct.databaseId} token={token} onUnauthorized={onUnauthorized}
              labels={l} formatDate={formatDate} />

            <div className="price-modal-actions">
              <button
                type="button"
                className="price-save-button"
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

export default PriceManagement;
