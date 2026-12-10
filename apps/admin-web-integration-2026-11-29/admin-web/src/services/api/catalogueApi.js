import { apiRequest, ApiError } from './api.js'
import { getToken } from '../../utils/authSession.js'

async function request(path, options = {}) {
  const token = getToken()

  if (!token) {
    throw new ApiError('Session expired.', 401)
  }

  const response = await apiRequest(
    `/catalogue${path}`,
    { ...options, token }
  )

  if (response?.success !== true) {
    throw new ApiError('Invalid catalogue response.')
  }

  return response.data
}

function positiveId(value) {
  const id = Number(value)

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('A valid record must be selected.')
  }

  return id
}

function requiredText(value, label, maxLength) {
  const text = String(value ?? '').trim()

  if (!text || text.length > maxLength) {
    throw new Error(
      `${label} is required and must not exceed ${maxLength} characters.`
    )
  }

  return text
}

function optionalText(value, maxLength) {
  const text = String(value ?? '').trim()

  if (text.length > maxLength) {
    throw new Error(`Text must not exceed ${maxLength} characters.`)
  }

  return text || null
}

async function listAll(resource) {
  const results = await Promise.all([
    request(`/${resource}?status=ACTIVE`),
    request(`/${resource}?status=INACTIVE`),
  ])

  if (!results.every(Array.isArray)) {
    throw new Error('Invalid catalogue records.')
  }

  return Array.from(
    new Map(
      results.flat().map(item => [
        String(item.id),
        item,
      ])
    ).values()
  )
}

export async function getCategories() {
  const records = await listAll('categories')

  return records.map(item => ({
    id: item.id,
    code: item.category_code,
    name: item.category_name,
    description: item.description,
    parentId: item.parent_category_id,
    status: item.status,
  }))
}

export async function getBrands() {
  const records = await listAll('brands')

  return records.map(item => ({
    id: item.id,
    code: item.brand_code,
    name: item.brand_name,
    description: item.description,
    status: item.status,
  }))
}

export async function getUnits() {
  const records = await listAll('units')

  return records.map(item => ({
    id: item.id,
    code: item.unit_code,
    name: item.unit_name,
    abbreviation: item.abbreviation,
    decimalPlaces: item.decimal_places,
    status: item.status,
  }))
}

export async function getProducts() {
  const records = await listAll('products')

  return records.map(item => ({
    id: item.id,
    code: item.product_code,
    name: item.product_name,
    categoryId: item.category_id,
    categoryName: item.category?.category_name,
    brandId: item.brand_id,
    brand: item.brand?.brand_name,
    unitId: item.unit_id,
    unit: item.unit?.unit_name,
    size: item.size_or_variant,
    packaging: item.packaging_description,
    description: item.description,
    status: item.status,
  }))
}

export function createCategory(form) {
  return request('/categories', {
    method: 'POST',
    body: {
      category_code: requiredText(form.code, 'Category code', 40),
      category_name: requiredText(form.name, 'Category name', 120),
      description: optionalText(form.description, 65535),
      parent_category_id: form.parentId
        ? positiveId(form.parentId)
        : null,
    },
  })
}

export function createBrand(form) {
  return request('/brands', {
    method: 'POST',
    body: {
      brand_code: requiredText(form.code, 'Brand code', 40),
      brand_name: requiredText(form.name, 'Brand name', 120),
      description: optionalText(form.description, 65535),
    },
  })
}

export function createUnit(form) {
  const decimalPlaces = form.decimalPlaces === undefined ||
    form.decimalPlaces === ''
    ? 3
    : Number(form.decimalPlaces)

  if (!Number.isSafeInteger(decimalPlaces) ||
      decimalPlaces < 0 || decimalPlaces > 9) {
    throw new Error('Decimal places must be an integer from 0 to 9.')
  }

  return request('/units', {
    method: 'POST',
    body: {
      unit_code: requiredText(form.code, 'Unit code', 30),
      unit_name: requiredText(form.name, 'Unit name', 80),
      abbreviation: requiredText(form.abbreviation, 'Abbreviation', 20),
      decimal_places: decimalPlaces,
    },
  })
}

function productPayload(form) {
  return {
    product_name: requiredText(form.name, 'Product name', 180),
    category_id: positiveId(form.categoryId),
    brand_id: form.brandId ? positiveId(form.brandId) : null,
    unit_id: positiveId(form.unitId),
    size_or_variant: optionalText(form.size, 100),
    packaging_description: optionalText(form.packaging, 150),
    description: optionalText(form.description, 65535),
  }
}

export function createProduct(form) {
  return request('/products', {
    method: 'POST',
    body: productPayload(form),
  })
}

export function updateProduct(id, form, original) {
  const body = productPayload(form)

  // Do not revalidate unchanged historical references.
  if (String(form.categoryId) === String(original.categoryId)) {
    delete body.category_id
  }

  if (String(form.unitId) === String(original.unitId)) {
    delete body.unit_id
  }

  if (String(form.brandId || '') ===
      String(original.brandId || '')) {
    delete body.brand_id
  }

  return request(`/products/${positiveId(id)}`, {
    method: 'PATCH',
    body,
  })
}

export function updateProductStatus(id, status) {
  if (!['ACTIVE', 'INACTIVE'].includes(status)) {
    throw new Error('Invalid product status.')
  }

  return request(`/products/${positiveId(id)}`, {
    method: 'PATCH',
    body: { status },
  })
}