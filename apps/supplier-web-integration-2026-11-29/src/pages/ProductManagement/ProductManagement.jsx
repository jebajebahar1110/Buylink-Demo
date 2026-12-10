import ProductProposals from './ProductProposals.jsx';
import { useState } from 'react';
import { ActiveFilterChips, ClearableSearchInput, EmptyFilterActions } from '../../components/SearchFilter/SearchFilterControls.jsx';
import { searchFilterCopy } from '../../components/SearchFilter/searchFilterCopy.js';
import './ProductManagement.css';
import { useCatalogue } from '../../services/useCatalogue.js';
import { catalogueLabels } from '../../services/catalogueLabels.js';

const translations = {
  en: {
    breadcrumb: 'Supplier Portal / Product Management',
    title: 'Product Management',
    description: 'View products in the central catalogue.',
    search: 'Search products...',
    allCategories: 'All Categories',
    productId: 'Product ID',
    productName: 'Product Name',
    category: 'Category',
    unit: 'Unit',
    status: 'Status',
    actions: 'Actions',
    view: 'View Details',
    details: 'Product Details',
    productDescription: 'Description',
    close: 'Close',
    active: 'Active',
    noProducts: 'No products found.',
    readOnly: 'Products are managed by the Association Administrator.',
  },

  ta: {
    breadcrumb: 'வழங்குநர் தளம் / பொருள் மேலாண்மை',
    title: 'பொருள் மேலாண்மை',
    description: 'மத்திய பொருள் பட்டியலில் உள்ள பொருட்களைப் பார்க்கவும்.',
    search: 'பொருட்களைத் தேடுங்கள்...',
    allCategories: 'அனைத்து வகைகளும்',
    productId: 'பொருள் அடையாள எண்',
    productName: 'பொருளின் பெயர்',
    category: 'வகை',
    unit: 'அலகு',
    status: 'நிலை',
    actions: 'செயல்கள்',
    view: 'விவரங்களைப் பார்க்க',
    details: 'பொருள் விவரங்கள்',
    productDescription: 'விளக்கம்',
    close: 'மூடு',
    active: 'செயலில் உள்ளது',
    noProducts: 'பொருட்கள் எதுவும் கிடைக்கவில்லை.',
    readOnly: 'பொருட்களை சங்க நிர்வாகி நிர்வகிக்கிறார்.',
  },

  si: {
    breadcrumb: 'සැපයුම්කරු ද්වාරය / නිෂ්පාදන කළමනාකරණය',
    title: 'නිෂ්පාදන කළමනාකරණය',
    description: 'මධ්‍යම නිෂ්පාදන නාමාවලිය බලන්න.',
    search: 'නිෂ්පාදන සොයන්න...',
    allCategories: 'සියලුම කාණ්ඩ',
    productId: 'නිෂ්පාදන අංකය',
    productName: 'නිෂ්පාදන නම',
    category: 'කාණ්ඩය',
    unit: 'ඒකකය',
    status: 'තත්ත්වය',
    actions: 'ක්‍රියා',
    view: 'විස්තර බලන්න',
    details: 'නිෂ්පාදන විස්තර',
    productDescription: 'විස්තරය',
    close: 'වසන්න',
    active: 'සක්‍රීය',
    noProducts: 'නිෂ්පාදන හමු නොවීය.',
    readOnly: 'නිෂ්පාදන සංගමයේ පරිපාලක විසින් කළමනාකරණය කරයි.',
  },
};

function ProductManagement({ language = 'en', token, onUnauthorized, openAvailability }) {
  const t = translations[language] || translations.en;
  const l = catalogueLabels[language] || catalogueLabels.en;

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedId, setSelectedId] = useState(null);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [central, owned, offerStatus, supplierCode, supplierName, recordId] = ({
    en:['Central catalogue','My catalogue','Supplier record status','Supplier product code','Supplier product name','Catalogue record ID'],
    ta:['மையப் பட்டியல்','எனது பட்டியல்','வழங்குநர் பதிவு நிலை','வழங்குநர் பொருள் குறியீடு','வழங்குநர் பொருள் பெயர்','பட்டியல் பதிவு எண்'],
    si:['මධ්‍යම නාමාවලිය','මගේ නාමාවලිය','සැපයුම්කරු වාර්තා තත්ත්වය','සැපයුම්කරු නිෂ්පාදන කේතය','සැපයුම්කරු නිෂ්පාදන නම','නාමාවලි වාර්තා අංකය']
  })[language] || [];

  const { rows, categories, loading, error, reload } = useCatalogue(token, onUnauthorized, false, {
    search: ownedOnly ? '' : searchTerm, category_id: ownedOnly ? 'All' : selectedCategory, status: 'ACTIVE', ownedOnly
  });
  const term = searchTerm.trim().toLowerCase();
  const filteredProducts = loading || error ? [] : ownedOnly ? rows.filter(product =>
    (selectedCategory==='All' || String(product.categoryId)===selectedCategory) &&
    [product.id,product.name,product.availability?.supplier_product_code,product.availability?.supplier_product_name]
      .some(value => String(value ?? '').toLowerCase().includes(term))) : rows;
  const selectedProduct = filteredProducts.find(product=>product.databaseId===selectedId);
  const availabilityText = product => product.availability?.is_available === true ? l.available :
    product.availability?.is_available === false ? l.unavailable : l.notReported;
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
  function changeView(ownedView) {
    if (ownedView===ownedOnly) return;
    setSelectedId(null);
    setSearchTerm('');
    setSelectedCategory('All');
    setOwnedOnly(ownedView);
    reload();
  }

  return (
    <div className="product-management-page">
      <ProductProposals language={language} token={token} onUnauthorized={onUnauthorized} />

      {/* Page Heading */}
      <div className="product-page-heading">
        <div>
          <p className="product-breadcrumb">
            {t.breadcrumb}
          </p>

          <h2>{t.title}</h2>
          <p>{t.description}</p>
        </div>
      </div>

      {/* Administrator Notice */}
      <div className="product-info-notice">
        {t.readOnly}
      </div>

      {/* Product List */}
      {loading && <p role="status">{l.loading}</p>}
      {error && <p role="alert">{l[error]} <button type="button" onClick={reload}>{l.reload}</button></p>}
      <section className="product-list-card">

        <div className="product-toolbar">
          <button type="button" aria-pressed={!ownedOnly} onClick={()=>changeView(false)}>{central}</button>
          <button type="button" aria-pressed={ownedOnly} onClick={()=>changeView(true)}>{owned}</button>
          <button type="button" className="sw-refresh-btn" disabled={loading} onClick={handleRefresh}>{ownedOnly ? l.reload : sf.refresh}</button>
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
            aria-label={t.category}
            onChange={(event) =>
              setSelectedCategory(event.target.value)
            }
          >
            <option value="All">{t.allCategories}</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.category_name}</option>)}
          </select>
        </div>

        <ActiveFilterChips filters={activeFilters} onResetAll={resetAllFilters} language={language} />

        <p>{ownedOnly ? owned : l.activeProducts}</p>
        <div className="product-table-wrapper">
          <table className="product-table">
            <thead>
              <tr>
                <th>{t.productId}</th>
                <th>{t.productName}</th>
                <th>{t.category}</th>
                <th>{t.unit}</th>
                <th>{t.status}</th>
                {ownedOnly&&<th>{l.availability}</th>}
                <th>{t.actions}</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.databaseId}>
                  <td>{product.id}</td>
                  <td>{product.name}</td>
                  <td>{product.category}</td>
                  <td>{product.unit}</td>

                  <td>
                    <span className="product-status-active">
                      {product.status === 'ACTIVE' ? t.active : product.status}
                    </span>
                  </td>
                  {ownedOnly&&<td>{availabilityText(product)}</td>}

                  <td>
                    <button
                      type="button"
                      className="product-view-button"
                      onClick={() =>
                        setSelectedId(product.databaseId)
                      }
                    >
                      {t.view}
                    </button>
                  </td>
                </tr>
              ))}

              {!loading && !error && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={ownedOnly?7:6} className="product-empty">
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

      {/* Product Details Modal */}
      {selectedProduct && (
        <div
          className="product-modal-overlay"
          onClick={() => setSelectedId(null)}
        >
          <section
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-details-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="product-details-title">
              {t.details}
            </h3>

            <div className="product-details-grid">
              <p><strong>{recordId}:</strong> {selectedProduct.databaseId}</p>
              {selectedProduct.availability&&<>
                <p><strong>{supplierCode}:</strong> {selectedProduct.availability.supplier_product_code ?? '—'}</p>
                <p><strong>{supplierName}:</strong> {selectedProduct.availability.supplier_product_name ?? '—'}</p>
                <p><strong>{offerStatus}:</strong> {selectedProduct.availability.status}</p>
                <p><strong>{l.availability}:</strong> {availabilityText(selectedProduct)}</p>
                <p><strong>{l.moq}:</strong> {selectedProduct.availability.minimum_order_quantity ?? '—'}</p>
                <p><strong>{l.priceLabel}:</strong> {selectedProduct.price ?? '—'} {selectedProduct.currency}</p>
              </>}
              {selectedProduct.brand && <p><strong>{l.brand}:</strong> {selectedProduct.brand}</p>}
              {selectedProduct.variant && <p><strong>{l.variant}:</strong> {selectedProduct.variant}</p>}
              {selectedProduct.packaging && <p><strong>{l.packaging}:</strong> {selectedProduct.packaging}</p>}
              <p>
                <strong>{t.productId}:</strong>{' '}
                {selectedProduct.id}
              </p>

              <p>
                <strong>{t.productName}:</strong>{' '}
                {selectedProduct.name}
              </p>

              <p>
                <strong>{t.category}:</strong>{' '}
                {selectedProduct.category}
              </p>

              <p>
                <strong>{t.unit}:</strong>{' '}
                {selectedProduct.unit}
              </p>

              <p>
                <strong>{t.status}:</strong>{' '}
                {selectedProduct.status === 'ACTIVE' ? t.active : selectedProduct.status}
              </p>

              <p>
                <strong>{t.productDescription}:</strong>{' '}
                {selectedProduct.description}
              </p>
            </div>

            {openAvailability&&selectedProduct.status==='ACTIVE'&&
              (!selectedProduct.availability||selectedProduct.availability.status==='ACTIVE')&&
              <button type="button" onClick={()=>openAvailability(selectedProduct.id)}>{l.updateAvailability}</button>}
            {selectedProduct.availability&&selectedProduct.availability.status!=='ACTIVE'&&<p>{l.adminHelp}</p>}

            <button
              type="button"
              className="product-close-button"
              onClick={() => setSelectedId(null)}
            >
              {t.close}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export default ProductManagement;
