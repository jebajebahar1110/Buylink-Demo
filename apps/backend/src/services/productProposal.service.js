'use strict';

const { Op, Transaction } = require('sequelize');
const db = require('../../models');
const catalogue = require('./catalogue.service');

const fields = ['product_name', 'category_id', 'unit_id', 'brand_id', 'size_or_variant', 'packaging_description', 'description'];
const statuses = ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED'];

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function recordId(value) {
  const id = String(value);
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) fail('Invalid proposal ID.');
  return id;
}

function checkBody(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(field => !allowed.includes(field))) fail('Unexpected proposal fields.');
}

function transaction(work) {
  return db.sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, work);
}

function productFields(row) {
  return Object.fromEntries(fields.map(field => [field, row[field]]));
}

function validateDetails(input) {
  for (const field of ['category_id', 'unit_id', 'brand_id']) {
    const value = input[field];
    if (field === 'brand_id' && value == null) continue;
    if (!['string', 'number'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value))) {
      fail('Invalid ' + field + '.');
    }
  }
  const details = catalogue.productDetails(input);
  if (details.description && Buffer.byteLength(details.description, 'utf8') > 65535) {
    fail('Product description is too long.');
  }
  return details;
}

function supplierScope(supplier) {
  return { supplier_organization_id: supplier.supplier_organization_id };
}

async function proposalFor(id, scope, tx) {
  const row = await db.ProductProposals.findOne({
    where: { id: recordId(id), ...scope },
    ...(tx ? { transaction: tx, lock: tx.LOCK.UPDATE } : {})
  });
  if (!row) fail('Product proposal not found.', 404);
  return row;
}

function projection(admin) {
  return [
    { association: 'category', attributes: ['id', 'category_name'] },
    { association: 'brand', attributes: ['id', 'brand_name'] },
    { association: 'unit', attributes: ['id', 'unit_name'] },
    { association: 'masterProduct', attributes: ['id', 'product_code', 'product_name'] },
    ...(admin ? [{ association: 'supplier', attributes: ['id', 'supplier_code', 'organization_name'] }] : [])
  ];
}

async function list(query, supplier) {
  const status = query.status;
  const page = query.page === undefined ? 1 : Number(query.page);
  if ((status !== undefined && (!statuses.includes(status) || (!supplier && status === 'DRAFT'))) ||
      !Number.isSafeInteger(page) || page < 1 || page > 100000000 ||
      (query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 180))) {
    fail('Invalid proposal filters.');
  }
  const where = supplier ? supplierScope(supplier) : { status: { [Op.ne]: 'DRAFT' } };
  if (status) where.status = status;
  if (query.search?.trim()) where.product_name = { [Op.like]: '%' + query.search.trim() + '%' };
  const limit = 25;
  const { rows, count } = await db.ProductProposals.findAndCountAll({
    where, include: projection(!supplier), limit, offset: (page - 1) * limit, order: [['id', 'DESC']]
  });
  return { items: rows, page, totalPages: Math.ceil(count / limit) };
}

async function detail(id, supplier) {
  const where = supplier ? supplierScope(supplier) : { status: { [Op.ne]: 'DRAFT' } };
  const row = await db.ProductProposals.findOne({
    where: { id: recordId(id), ...where }, include: projection(!supplier)
  });
  if (!row) fail('Product proposal not found.', 404);
  const attributes = ['revision', 'submitted_product', 'submitted_at', 'decision', 'rejection_reason', 'reviewed_at'];
  if (!supplier) attributes.push('reviewed_by');
  const history = await db.ProductProposalReviews.findAll({
    where: { proposal_id: row.id }, attributes, order: [['revision', 'DESC']]
  });
  return { ...row.toJSON(), history };
}

async function create(body, supplier) {
  checkBody(body, fields);
  const details = validateDetails(body);
  await catalogue.validateProductReferences(details);
  return db.ProductProposals.create({
    ...details, ...supplierScope(supplier), status: 'DRAFT', revision: 0
  });
}

function editable(row) {
  if (!['DRAFT', 'REJECTED'].includes(row.status)) fail('This proposal cannot be edited or submitted.', 409);
}

async function edit(id, body, supplier) {
  checkBody(body, fields);
  if (!Object.keys(body).length) fail('Provide at least one product field.');
  return transaction(async tx => {
    const row = await proposalFor(id, supplierScope(supplier), tx);
    editable(row);
    const details = validateDetails({ ...productFields(row), ...body });
    await catalogue.validateProductReferences(details, tx);
    return row.update(details, { transaction: tx });
  });
}

async function submit(id, body, supplier) {
  checkBody(body, []);
  return transaction(async tx => {
    const row = await proposalFor(id, supplierScope(supplier), tx);
    editable(row);
    const details = validateDetails(productFields(row));
    await catalogue.validateProductReferences(details, tx);
    if (row.status === 'REJECTED') {
      const prior = await db.ProductProposalReviews.findOne({
        where: { proposal_id: row.id, revision: row.revision }, transaction: tx
      });
      const previous = typeof prior.submitted_product === 'string' ? JSON.parse(prior.submitted_product) : prior.submitted_product;
      if (fields.every(field => previous[field] === details[field])) fail('Correct the rejected proposal before resubmitting.', 409);
    }
    const revision = row.revision + 1;
    await db.ProductProposalReviews.create({
      proposal_id: row.id, revision, submitted_product: details, submitted_at: new Date()
    }, { transaction: tx });
    return row.update({ status: 'PENDING_REVIEW', revision }, { transaction: tx });
  });
}

async function decide(id, body, user, decision) {
  checkBody(body, decision === 'REJECTED' ? ['revision', 'reason'] : ['revision']);
  if (!Number.isSafeInteger(body.revision) || body.revision < 1) fail('A valid review revision is required.');
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (decision === 'REJECTED' && (reason.length > 1000 || (reason.match(/[\p{L}\p{N}]/gu) || []).length < 3)) {
    fail('Enter a meaningful rejection reason of at most 1,000 characters.');
  }
  return transaction(async tx => {
    const row = await proposalFor(id, { status: { [Op.ne]: 'DRAFT' } }, tx);
    if (row.revision !== body.revision) fail('This proposal revision has changed. Reload before reviewing.', 409);
    if (row.status === 'APPROVED' && decision === 'APPROVED') return row;
    if (row.status !== 'PENDING_REVIEW') fail('Only pending proposals can be reviewed.', 409);
    const review = await db.ProductProposalReviews.findOne({
      where: { proposal_id: row.id, revision: row.revision }, transaction: tx
    });
    const product = decision === 'APPROVED'
      ? await catalogue.createProduct(productFields(row), { transaction: tx, rejectDuplicate: true })
      : null;
    await review.update({
      decision, rejection_reason: reason || null, reviewed_by: user.id, reviewed_at: new Date()
    }, { transaction: tx });
    return row.update({ status: decision, master_product_id: product?.id ?? null }, { transaction: tx });
  });
}

async function lookups() {
  const where = { status: 'ACTIVE' };
  const [categories, brands, units] = await Promise.all([
    db.ProductCategories.findAll({ where, attributes: ['id', 'category_name'], order: [['category_name', 'ASC']] }),
    db.Brands.findAll({ where, attributes: ['id', 'brand_name'], order: [['brand_name', 'ASC']] }),
    db.ProductUnits.findAll({ where, attributes: ['id', 'unit_name'], order: [['unit_name', 'ASC']] })
  ]);
  return { categories, brands, units };
}

module.exports = { list, detail, create, edit, submit, decide, lookups };
