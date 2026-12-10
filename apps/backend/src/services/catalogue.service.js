'use strict';

const crypto = require('crypto');
const { Op, Transaction } = require('sequelize');
const db = require('../../models');

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function positiveId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError(`A valid ${label} is required.`);
  }
  return id;
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw httpError(`${label} must be text.`);
  const text = value.trim();
  if (text.length > maxLength) throw httpError(`${label} must be ${maxLength} characters or fewer.`);
  return text || null;
}

function requiredText(value, label, maxLength) {
  const text = optionalText(value, label, maxLength);
  if (!text) throw httpError(`${label} is required.`);
  return text;
}

function status(value) {
  const normalized = String(value || '').toUpperCase();
  if (!['ACTIVE', 'INACTIVE'].includes(normalized)) {
    throw httpError('status must be ACTIVE or INACTIVE.');
  }
  return normalized;
}

function decimal(value, label, options = {}) {
  if (value === undefined || value === null || value === '') {
    return options.required ? (() => { throw httpError(`${label} is required.`); })() : null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw httpError(`${label} must be a non-negative number.`);
  }
  if (options.mustBePositive && amount === 0) {
    throw httpError(`${label} must be greater than zero.`);
  }
  return amount;
}

function generateProductCode() {
  return `PRD-${crypto.randomUUID()}`;
}

function productInclude() {
  return [
    { model: db.ProductCategories, as: 'category', attributes: ['id', 'category_code', 'category_name', 'status'] },
    { model: db.Brands, as: 'brand', attributes: ['id', 'brand_code', 'brand_name', 'status'], required: false },
    { model: db.ProductUnits, as: 'unit', attributes: ['id', 'unit_code', 'unit_name', 'abbreviation', 'decimal_places', 'status'] }
  ];
}

async function listCategories(req) {
  const where = req.query.status ? { status: status(req.query.status) } : { status: 'ACTIVE' };
  return db.ProductCategories.findAll({ where, order: [['category_name', 'ASC']] });
}

async function listBrands(req) {
  const where = req.query.status ? { status: status(req.query.status) } : { status: 'ACTIVE' };
  return db.Brands.findAll({ where, order: [['brand_name', 'ASC']] });
}

async function listUnits(req) {
  const where = req.query.status ? { status: status(req.query.status) } : { status: 'ACTIVE' };
  return db.ProductUnits.findAll({ where, order: [['unit_name', 'ASC']] });
}

async function listProducts(req) {
  if (req.supplierUser && ['status', 'category_id'].some(key => req.query[key] !== undefined && typeof req.query[key] !== 'string')) {
    throw httpError('Invalid catalogue filter.');
  }
  const requested = req.query.status === undefined ? 'ACTIVE' : status(req.query.status);
  if (req.supplierUser && requested !== 'ACTIVE') throw httpError('Suppliers can browse active catalogue products only.', 403);
  const where = { status: requested };
  const search = optionalText(req.query.search, 'search', 180);
  if (search) {
    where[Op.or] = [
      { product_name: { [Op.like]: `%${search}%` } },
      { product_code: { [Op.like]: `%${search}%` } }
    ];
  }
  if (req.query.category_id !== undefined) where.category_id = positiveId(req.query.category_id, 'category ID');
  const include = productInclude();
  if (req.supplierUser && req.query.availability_state !== undefined) {
    const state = req.query.availability_state;
    if (!['notConfigured', 'inStock', 'outOfStock', 'inactive'].includes(state)) throw httpError('Invalid availability state.');
    const own = { supplier_organization_id: req.supplierUser.supplier_organization_id };
    if (state === 'notConfigured') where['$supplierAvailability.id$'] = null;
    else if (state === 'inactive') own.status = { [Op.ne]: 'ACTIVE' };
    else Object.assign(own, { status: 'ACTIVE', is_available: state === 'inStock' });
    include.push({ model: db.SupplierProductAvailability, as: 'supplierAvailability', attributes: [],
      where: own, required: state !== 'notConfigured' });
  }
  return db.Products.findAll({ where, include, order: [['product_name', 'ASC'], ['id', 'ASC']] });
}

async function createCategory(input) {
  const parentCategoryId = input.parent_category_id === undefined || input.parent_category_id === null
    ? null
    : positiveId(input.parent_category_id, 'parent category ID');
  if (parentCategoryId) {
    const parent = await db.ProductCategories.findByPk(parentCategoryId);
    if (!parent) throw httpError('Parent category not found.', 404);
  }
  return db.ProductCategories.create({
    parent_category_id: parentCategoryId,
    category_code: requiredText(input.category_code, 'category_code', 40),
    category_name: requiredText(input.category_name, 'category_name', 120),
    description: optionalText(input.description, 'description', 65535),
    status: input.status === undefined ? 'ACTIVE' : status(input.status)
  });
}

async function createBrand(input) {
  return db.Brands.create({
    brand_code: requiredText(input.brand_code, 'brand_code', 40),
    brand_name: requiredText(input.brand_name, 'brand_name', 120),
    description: optionalText(input.description, 'description', 65535),
    status: input.status === undefined ? 'ACTIVE' : status(input.status)
  });
}

async function createUnit(input) {
  const decimalPlaces = input.decimal_places === undefined ? 3 : Number(input.decimal_places);
  if (!Number.isSafeInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 9) {
    throw httpError('decimal_places must be an integer between 0 and 9.');
  }
  return db.ProductUnits.create({
    unit_code: requiredText(input.unit_code, 'unit_code', 30),
    unit_name: requiredText(input.unit_name, 'unit_name', 80),
    abbreviation: requiredText(input.abbreviation, 'abbreviation', 20),
    decimal_places: decimalPlaces,
    status: input.status === undefined ? 'ACTIVE' : status(input.status)
  });
}

async function activeReference(model, id, label, options = {}) {
  const record = await model.findOne({ where: { id, status: 'ACTIVE' }, ...options });
  if (!record) throw httpError(`${label} not found or inactive.`, 404);
  return record;
}

function productDetails(input) {
  return {
    category_id: positiveId(input.category_id, 'category ID'),
    unit_id: positiveId(input.unit_id, 'unit ID'),
    brand_id: input.brand_id == null ? null : positiveId(input.brand_id, 'brand ID'),
    product_name: requiredText(input.product_name, 'product_name', 180),
    description: optionalText(input.description, 'description', 65535),
    size_or_variant: optionalText(input.size_or_variant, 'size_or_variant', 100),
    packaging_description: optionalText(input.packaging_description, 'packaging_description', 150)
  };
}

async function validateProductReferences(details, transaction, lockCategory = false) {
  const { category_id, unit_id, brand_id } = details;
  await activeReference(db.ProductCategories, category_id, 'Product category', {
    transaction, ...(lockCategory ? { lock: transaction.LOCK.UPDATE } : {})
  });
  await activeReference(db.ProductUnits, unit_id, 'Product unit', { transaction });
  if (brand_id) await activeReference(db.Brands, brand_id, 'Brand', { transaction });
}

async function createProduct(input, { transaction, rejectDuplicate = false } = {}) {
  const details = productDetails(input);
  await validateProductReferences(details, transaction, rejectDuplicate);
  if (rejectDuplicate) {
    const { description, ...identity } = details;
    const existing = await db.Products.findOne({ where: identity, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw httpError('A matching master product already exists.', 409);
  }
  const product = await db.Products.create({
    ...details,
    product_code: generateProductCode(),
    status: input.status === undefined ? 'ACTIVE' : status(input.status)
  }, { transaction });

  return db.Products.findByPk(product.id, { include: productInclude(), transaction });
}

async function updateProduct(productId, input) {
  const product = await db.Products.findByPk(positiveId(productId, 'product ID'));
  if (!product) throw httpError('Product not found.', 404);

  const changes = {};
  if (input.category_id !== undefined) {
    const categoryId = positiveId(input.category_id, 'category ID');
    await activeReference(db.ProductCategories, categoryId, 'Product category');
    changes.category_id = categoryId;
  }
  if (input.unit_id !== undefined) {
    const unitId = positiveId(input.unit_id, 'unit ID');
    await activeReference(db.ProductUnits, unitId, 'Product unit');
    changes.unit_id = unitId;
  }
  if (input.brand_id !== undefined) {
    const brandId = input.brand_id === null ? null : positiveId(input.brand_id, 'brand ID');
    if (brandId) await activeReference(db.Brands, brandId, 'Brand');
    changes.brand_id = brandId;
  }
  for (const [field, label, maxLength] of [
    ['product_name', 'product_name', 180],
    ['description', 'description', 65535],
    ['size_or_variant', 'size_or_variant', 100],
    ['packaging_description', 'packaging_description', 150]
  ]) {
    if (input[field] !== undefined) changes[field] = field === 'product_name'
      ? requiredText(input[field], label, maxLength)
      : optionalText(input[field], label, maxLength);
  }
  if (input.status !== undefined) changes.status = status(input.status);
  if (!Object.keys(changes).length) throw httpError('No supported product fields were supplied.');

  await product.update(changes);
  return db.Products.findByPk(product.id, { include: productInclude() });
}

async function listSupplierCategories() {
  return db.ProductCategories.findAll({
    attributes: ['id', 'category_name'],
    include: [{ model: db.Products, as: 'products', attributes: [], required: true, where: { status: 'ACTIVE' } }],
    order: [['category_name', 'ASC'], ['id', 'ASC']]
  });
}

async function latestHistoryId(availabilityId, transaction) {
  const entry = await db.SupplierProductAvailabilityHistory.findOne({
    where: { availability_id: availabilityId }, attributes: ['id'], order: [['id', 'DESC']],
    transaction
  });
  return String(entry?.id ?? '0');
}

function version(record, historyId) {
  const fields = ['id', 'is_available', 'minimum_order_quantity', 'indicative_unit_price', 'currency_code',
    'supplier_product_code', 'supplier_product_name', 'status', 'updated_at'];
  return crypto.createHash('sha256').update(JSON.stringify([historyId, ...fields.map(field => record[field])])).digest('hex');
}

async function listSupplierAvailability(supplierOrganizationId) {
  return db.sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true }, async transaction => {
    const rows = await db.SupplierProductAvailability.findAll({
      where: { supplier_organization_id: supplierOrganizationId },
      include: [{ model: db.Products, as: 'product', include: productInclude() }],
      order: [['updated_at', 'DESC'], ['id', 'DESC']], transaction
    });
    if (!rows.length) return [];
    const entries = await db.SupplierProductAvailabilityHistory.findAll({
      attributes: ['availability_id', [db.Sequelize.fn('MAX', db.Sequelize.col('id')), 'latest_id']],
      where: { availability_id: { [Op.in]: rows.map(row => row.id) } },
      group: ['availability_id'], raw: true, transaction
    });
    const latest = new Map(entries.map(row => [String(row.availability_id), String(row.latest_id)]));
    return rows.map(row => ({ ...row.toJSON(), version: version(row, latest.get(String(row.id)) ?? '0') }));
  });
}

function positiveDecimal(value, label, wholeDigits, scale) {
  const text = (typeof value === 'string' || typeof value === 'number') ? String(value) : '';
  const pattern = new RegExp('^\\d{1,' + wholeDigits + '}(?:\\.\\d{1,' + scale + '})?$');
  if (!pattern.test(text) || !/[1-9]/.test(text)) {
    throw httpError(label + ' must be a positive decimal with up to ' + wholeDigits + ' whole digits and ' + scale + ' decimal places.');
  }
  return text;
}

function availabilityPatch(input) {
  const fields = ['version', 'is_available', 'minimum_order_quantity', 'indicative_unit_price'];
  if (Object.keys(input).some(key => !fields.includes(key))) throw httpError('Unsupported availability field.');
  if (input.version !== null && (typeof input.version !== 'string' || !/^[a-f0-9]{64}$/.test(input.version))) {
    throw httpError('Provide the current version, or null for first-time setup.');
  }
  const changes = {};
  if (Object.hasOwn(input, 'is_available')) {
    if (typeof input.is_available !== 'boolean') throw httpError('is_available must be true or false.');
    changes.is_available = input.is_available;
  }
  if (Object.hasOwn(input, 'minimum_order_quantity')) changes.minimum_order_quantity = input.minimum_order_quantity === null
    ? null : positiveDecimal(input.minimum_order_quantity, 'minimum_order_quantity', 9, 3);
  if (Object.hasOwn(input, 'indicative_unit_price')) {
    changes.indicative_unit_price = positiveDecimal(input.indicative_unit_price, 'indicative_unit_price', 13, 2);
  }
  if (!Object.keys(changes).length) throw httpError('Provide at least one availability field.');
  return changes;
}

async function saveSupplierAvailability(productId, input, supplierUser) {
  const product_id = positiveId(productId, 'product ID');
  const changes = availabilityPatch(input);
  const where = { supplier_organization_id: supplierUser.supplier_organization_id, product_id };
  return db.sequelize.transaction(async transaction => {
    const lock = transaction.LOCK.UPDATE;
    const product = await db.Products.findOne({ where: { id: product_id, status: 'ACTIVE' }, transaction, lock });
    if (!product) throw httpError('Product not found or inactive.', 404);
    // The central product row serializes first-time creation even when the supplier row does not exist.
    let row = await db.SupplierProductAvailability.findOne({ where, transaction, lock });
    if (row && row.status !== 'ACTIVE') throw httpError('Inactive availability requires administrative assistance.', 403);
    const expected = row ? version(row, await latestHistoryId(row.id, transaction)) : null;
    if (expected !== input.version) throw httpError('Availability changed. Reload before saving.', 409);
    if (!row && (!Object.hasOwn(changes, 'indicative_unit_price') || !Object.hasOwn(changes, 'is_available'))) {
      throw httpError('First-time setup requires indicative_unit_price and is_available.');
    }

    const previous = row && {
      available: row.is_available, moq: row.minimum_order_quantity, price: row.indicative_unit_price
    };
    if (row) await row.update(changes, { transaction });
    else {
      try {
        await db.SupplierProductAvailability.create({ ...where, ...changes }, { transaction });
      } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') throw httpError('Availability already exists. Reload before saving.', 409);
        throw error;
      }
    }
    row = await db.SupplierProductAvailability.findOne({
      where, include: [{ model: db.Products, as: 'product', include: productInclude() }], transaction
    });
    const history = await db.SupplierProductAvailabilityHistory.create({
      availability_id: row.id, changed_by_supplier_user_id: supplierUser.id,
      previous_available: previous?.available ?? null, new_available: row.is_available,
      previous_moq: previous?.moq ?? null, new_moq: row.minimum_order_quantity,
      previous_unit_price: previous?.price ?? null, new_unit_price: row.indicative_unit_price,
      changed_at: new Date()
    }, { transaction });
    return { ...row.toJSON(), version: version(row, String(history.id)) };
  });
}

async function listSupplierHistory(productId, query, supplierOrganizationId) {
  const product_id = positiveId(productId, 'product ID');
  const limit = query.limit === undefined ? 25 : positiveId(query.limit, 'limit');
  if (limit > 100) throw httpError('limit must be between 1 and 100.');
  const before = query.before;
  if (before !== undefined && (typeof before !== 'string' || !/^[1-9]\d{0,19}$/.test(before) || BigInt(before) > 18446744073709551615n)) {
    throw httpError('before must be a valid history cursor.');
  }
  const row = await db.SupplierProductAvailability.findOne({
    where: { supplier_organization_id: supplierOrganizationId, product_id }, attributes: ['id']
  });
  if (!row) throw httpError('Supplier availability not found.', 404);
  const where = { availability_id: row.id };
  if (before !== undefined) where.id = { [Op.lt]: before };
  const entries = await db.SupplierProductAvailabilityHistory.findAll({
    where, attributes: ['id', 'previous_available', 'new_available', 'previous_moq', 'new_moq',
      'previous_unit_price', 'new_unit_price', 'changed_by_supplier_user_id', 'change_reason', 'changed_at'],
    order: [['id', 'DESC']], limit: limit + 1
  });
  const items = entries.slice(0, limit);
  return { items, next_cursor: entries.length > limit ? String(items.at(-1).id) : null };
}


module.exports = {
  productDetails, validateProductReferences,
  listCategories,
  listBrands,
  listUnits,
  listProducts,
  createCategory,
  createBrand,
  createUnit,
  createProduct,
  updateProduct,
  listSupplierAvailability,
  listSupplierCategories,
  listSupplierHistory,
  saveSupplierAvailability,
  _internals: { generateProductCode, positiveId, status, decimal }
};