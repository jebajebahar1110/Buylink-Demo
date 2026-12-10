'use strict';

const jwt = require('jsonwebtoken');
const db = require('../../models');
const {
  isValidJti,
  normalizeTokenVersion,
  assertTokenActive
} = require('../services/tokenRevocation.service');

function createSupplierAuthenticate({ allowRevoked = false } = {}) {
  return async function authenticateSupplier(req, res, next) {
    try {
      const header = req.headers.authorization || '';
      if (!header.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, message: 'Supplier authentication token is required.' });
      }

      const token = header.substring(7).trim();
      const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

      if (!Number.isFinite(payload?.exp)) {
        return res.status(401).json({ success: false, message: 'Invalid or expired supplier token.' });
      }
      if (payload.accountType !== 'SUPPLIER' ||
          typeof payload.sub !== 'string' || !/^[1-9]\d{0,19}$/.test(payload.sub) ||
          BigInt(payload.sub) > 18446744073709551615n) {
        return res.status(401).json({ success: false, message: 'A supplier account token is required.' });
      }

      const user = await db.SupplierUsers.findOne({
        where: { id: payload.sub, status: 'ACTIVE' },
        include: [{ model: db.SupplierOrganizations, as: 'organization', required: true }]
      });

      if (!user || String(user.supplier_organization_id) !== String(payload.supplierOrganizationId)) {
        return res.status(401).json({ success: false, message: 'Supplier account is inactive or no longer exists.' });
      }

      const orgStatus = String(user.organization.status || '').toUpperCase();
      if (!['ACTIVE', 'APPROVED'].includes(orgStatus)) {
        return res.status(403).json({ success: false, message: 'Supplier organization is not approved for operational access.' });
      }

      if (allowRevoked) {
        const expectedVersion = normalizeTokenVersion(user.token_version);
        const tokenVersion = normalizeTokenVersion(payload.tokenVersion);
        if (!isValidJti(payload.jti) || tokenVersion === null || expectedVersion === null || tokenVersion !== expectedVersion) {
          return res.status(401).json({ success: false, message: 'Invalid or expired supplier token.' });
        }
      } else {
        await assertTokenActive(payload, user.token_version);
      }

      req.supplierUser = {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        supplier_organization_id: user.supplier_organization_id
      };
      req.supplierOrganization = user.organization;
      req.supplierAuth = {
        jti: payload.jti,
        exp: payload.exp,
        tokenVersion: payload.tokenVersion
      };
      return next();
    } catch (error) {
      if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
        return res.status(401).json({ success: false, message: 'Invalid or expired supplier token.' });
      }
      if (error.statusCode === 401) {
        return res.status(401).json({ success: false, message: error.message });
      }
      return next(error);
    }
  };
}

const authenticateSupplier = createSupplierAuthenticate();
const authenticateSupplierForLogout = createSupplierAuthenticate({ allowRevoked: true });

module.exports = { authenticateSupplier, authenticateSupplierForLogout };
