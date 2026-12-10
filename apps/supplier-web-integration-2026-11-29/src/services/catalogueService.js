import { apiRequest, ApiError } from './apiClient.js';

const root = '/supplier/catalogue';
function requireList(data) {
  if (!Array.isArray(data)) throw new ApiError('Invalid catalogue response.');
  return data;
}

export async function listProducts(options, filters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && value !== 'All') query.set(key, value);
  }
  return requireList(await apiRequest(root + '/products' + (query.size ? '?' + query : ''), options));
}

export async function listCategories(options) {
  return requireList(await apiRequest(root + '/categories', options));
}

export async function listAvailability(options) {
  return requireList(await apiRequest(root + '/availability', options));
}

export async function listOwnedCatalogue(options) {
  const records = await listAvailability(options);
  const seen = new Set();
  return records.map(record => {
    const productId = String(record?.product_id);
    if (!/^[1-9]\d*$/.test(productId) || String(record?.product?.id) !== productId ||
        seen.has(productId)) throw new ApiError('Invalid supplier catalogue response.');
    seen.add(productId);
    return mapProduct(record.product, record);
  });
}

export async function listAvailabilityHistory(productId, options, before) {
  const suffix = before ? '?before=' + encodeURIComponent(before) : '';
  const data = await apiRequest(root + '/products/' + encodeURIComponent(productId) + '/availability/history' + suffix, options);
  if (!Array.isArray(data?.items) || (data.next_cursor !== null && typeof data.next_cursor !== 'string')) {
    throw new ApiError('Invalid availability history response.');
  }
  return data;
}

export function mapProduct(product, availability = null) {
  return {
    databaseId: product.id,
    id: String(product.product_code ?? product.id),
    name: product.product_name ?? '—',
    category: product.category?.category_name ?? '—',
    categoryId: product.category?.id,
    unit: product.unit?.abbreviation ?? product.unit?.unit_name ?? '—',
    description: product.description ?? '—',
    brand: product.brand?.brand_name,
    variant: product.size_or_variant,
    packaging: product.packaging_description,
    status: product.status,
    availability,
    price: availability?.indicative_unit_price ?? null,
    currency: availability?.currency_code ?? null,
    updatedAt: availability?.updated_at ?? null,
  };
}

export function joinCatalogue(products, availability) {
  if (products.some(row => row?.id == null) || availability.some(row => row?.product_id == null)) throw new ApiError('Invalid product identifiers in response.');
  const records = new Map(availability.map(row => [String(row.product_id), row]));
  return products.map(product => mapProduct(product, records.get(String(product.id)) ?? null));
}

export function positiveDecimal(value, places, maxWhole) {
  const text = String(value);
  if (!new RegExp('^\\d{1,' + maxWhole + '}(?:\\.\\d{1,' + places + '})?$').test(text) || !/[1-9]/.test(text)) {
    throw new ApiError('Invalid positive decimal.');
  }
  const [whole, fraction = ''] = text.split('.');
  return whole.replace(/^0+(?=\d)/, '') + '.' + fraction.padEnd(places, '0');
}

function completePayload(record, changes) {
  if (record && (record.status !== 'ACTIVE' || !/^[a-f0-9]{64}$/.test(record.version ?? ''))) {
    throw new ApiError('An active availability record with a current version is required.');
  }
  const keys = Object.keys(changes);
  if (!keys.length || keys.some(key => !['is_available', 'minimum_order_quantity', 'indicative_unit_price'].includes(key))) {
    throw new ApiError('Unsupported update field.');
  }
  const body = { version: record?.version ?? null };
  if (Object.hasOwn(changes, 'is_available')) {
    if (typeof changes.is_available !== 'boolean') throw new ApiError('Invalid availability value.');
    body.is_available = changes.is_available;
  }
  if (Object.hasOwn(changes, 'minimum_order_quantity')) body.minimum_order_quantity = changes.minimum_order_quantity === null
    ? null : positiveDecimal(changes.minimum_order_quantity, 3, 9);
  if (Object.hasOwn(changes, 'indicative_unit_price')) body.indicative_unit_price = positiveDecimal(changes.indicative_unit_price, 2, 13);
  if (!record && (!Object.hasOwn(body, 'is_available') || !Object.hasOwn(body, 'indicative_unit_price'))) {
    throw new ApiError('Initial availability and price are required.');
  }
  return body;
}

export { completePayload };

export async function saveAvailability(product, changes, options) {
  if (product.status !== 'ACTIVE') throw new ApiError('Inactive catalogue product.');
  const body = completePayload(product.availability, changes);
  const path = root + '/products/' + encodeURIComponent(product.databaseId) + '/availability';
  const data = await apiRequest(path, { ...options, method: 'PUT', body });
  if (!data || String(data.product_id) !== String(product.databaseId) || data.status !== 'ACTIVE' ||
      !/^[a-f0-9]{64}$/.test(data.version ?? '') || data.version === body.version) {
    throw new ApiError('Unexpected update response. Reload to verify.');
  }
  const confirmed = completePayload(data, Object.fromEntries(Object.keys(changes).map(key => [key, data[key]])));
  const expected = { ...body, version: data.version };
  if (Object.keys(expected).some(key => confirmed[key] !== expected[key]) ||
      (product.availability && ['currency_code', 'supplier_product_code', 'supplier_product_name',
        'is_available', 'minimum_order_quantity', 'indicative_unit_price'].some(key =>
        !Object.hasOwn(body, key) && String(data[key]) !== String(product.availability[key])))) {
    throw new ApiError('Update response did not confirm the requested values. Reload to verify.');
  }
  return data;
}
