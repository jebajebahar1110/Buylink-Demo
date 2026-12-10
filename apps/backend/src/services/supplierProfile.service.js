'use strict';

const db = require('../../models');

const userFields = ['id', 'full_name', 'email', 'phone'];
const organizationFields = ['id', 'organization_name', 'supplier_code', 'registration_number',
  'email', 'phone', 'address', 'status'];

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function validatePatch(body) {
  const keys = Object.keys(body);
  if (!keys.length || keys.some(key => !['full_name', 'phone'].includes(key))) {
    fail(400, 'Provide full_name or phone only.');
  }
  const changes = {};
  if (keys.includes('full_name')) {
    const name = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    if (!name || [...name].length > 150) fail(400, 'Account name must contain 1 to 150 characters.');
    changes.full_name = name;
  }
  if (keys.includes('phone')) {
    if (body.phone !== null && typeof body.phone !== 'string') fail(400, 'Personal phone must be text or null.');
    const phone = body.phone?.trim() || null;
    if (phone && [...phone].length > 20) fail(400, 'Personal phone must contain at most 20 characters.');
    changes.phone = phone;
  }
  return changes;
}

async function loadProfile(supplier, transaction) {
  const where = { id: supplier.id, supplier_organization_id: supplier.supplier_organization_id, status: 'ACTIVE' };
  const locking = transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {};
  const user = await db.SupplierUsers.findOne({ where, attributes: userFields, ...locking });
  if (!user) fail(401, 'Supplier account is inactive or no longer exists.');
  const organization = await db.SupplierOrganizations.findOne({
    where: { id: where.supplier_organization_id }, attributes: organizationFields, ...locking
  });
  if (!organization) fail(401, 'Supplier organization no longer exists.');
  if (!['ACTIVE', 'APPROVED'].includes(String(organization.status).toUpperCase())) {
    fail(403, 'Supplier organization is not approved for operational access.');
  }
  return { where, profile: {
    user: Object.fromEntries(userFields.map(field => [field, user[field]])),
    organization: Object.fromEntries(organizationFields.map(field => [field, organization[field]]))
  } };
}

async function read(supplier) {
  return (await loadProfile(supplier)).profile;
}

async function update(supplier, body) {
  const changes = validatePatch(body);
  return db.sequelize.transaction(async transaction => {
    const { where } = await loadProfile(supplier, transaction);
    await db.SupplierUsers.update(changes, { where, transaction, fields: Object.keys(changes) });
    return (await loadProfile(supplier, transaction)).profile;
  });
}

module.exports = { read, update };
