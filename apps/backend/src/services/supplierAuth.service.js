'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../models');
const { normalizeTokenVersion } = require('./tokenRevocation.service');

async function login(email, password) {
  const supplierUser = await db.SupplierUsers.findOne({
    where: { email: String(email).trim().toLowerCase(), status: 'ACTIVE' },
    include: [{ model: db.SupplierOrganizations, as: 'organization', required: true }]
  });

  if (!supplierUser || !supplierUser.organization) return null;

  const organizationStatus = String(supplierUser.organization.status || '').toUpperCase();
  if (!['ACTIVE', 'APPROVED'].includes(organizationStatus)) return null;

  const matches = await bcrypt.compare(password, supplierUser.password_hash);
  if (!matches) return null;

  const token = jwt.sign({
    sub: String(supplierUser.id),
    accountType: 'SUPPLIER',
    supplierOrganizationId: supplierUser.supplier_organization_id,
    jti: crypto.randomUUID(),
    tokenVersion: normalizeTokenVersion(supplierUser.token_version) ?? 1
  }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });

  await supplierUser.update({ last_login_at: new Date() });

  return {
    token,
    user: {
      id: supplierUser.id,
      full_name: supplierUser.full_name,
      email: supplierUser.email,
      supplier_organization_id: supplierUser.supplier_organization_id,
      organization_name: supplierUser.organization.organization_name,
      organization_status: supplierUser.organization.status
    }
  };
}

module.exports = { login };
