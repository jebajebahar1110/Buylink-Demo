'use strict';

const db = require('../../models');

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function authError(message, statusCode = 401) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isValidJti(jti) {
  return typeof jti === 'string' && UUID_V4_RE.test(jti);
}

function normalizeTokenVersion(value) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 ? num : null;
}

/**
 * Verifies token claims (jti + tokenVersion) against persisted user token_version
 * and the revoked_tokens table. Fails closed on missing claims, mismatch, revocation,
 * or persistence lookup failure.
 */
async function assertTokenActive(payload, persistedVersion) {
  if (!isValidJti(payload?.jti)) {
    throw authError('Invalid or expired authentication token.', 401);
  }

  const tokenVersion = normalizeTokenVersion(payload?.tokenVersion);
  const expectedVersion = normalizeTokenVersion(persistedVersion);
  if (tokenVersion === null || expectedVersion === null || tokenVersion !== expectedVersion) {
    throw authError('Authentication session is no longer valid.', 401);
  }

  const revoked = await db.RevokedTokens.findOne({
    where: { jti: payload.jti },
    attributes: ['jti']
  });

  if (revoked) {
    throw authError('Authentication token has been revoked.', 401);
  }
}

/**
 * Persists a revoked token entry idempotently for the owning account type.
 */
async function revokeToken({ jti, exp, accountType, userId, reason = 'LOGOUT' }) {
  if (!isValidJti(jti) || !Number.isFinite(exp)) {
    throw authError('Invalid authentication token.', 401);
  }
  if (!['ASSOCIATION', 'SUPPLIER'].includes(accountType)) {
    throw authError('Unsupported account type.', 401);
  }

  const ownerColumn = accountType === 'ASSOCIATION' ? 'association_user_id' : 'supplier_user_id';
  const defaults = {
    jti,
    account_type: accountType,
    association_user_id: ownerColumn === 'association_user_id' ? userId : null,
    supplier_user_id: ownerColumn === 'supplier_user_id' ? userId : null,
    expires_at: new Date(exp * 1000),
    reason: String(reason || 'LOGOUT').slice(0, 50)
  };

  await db.RevokedTokens.findOrCreate({
    where: { jti },
    defaults
  });
}

/**
 * Increments token_version for global invalidation (password change, suspension, logout-all).
 */
async function invalidateAllUserTokens(accountType, userId, transaction) {
  const Model = accountType === 'ASSOCIATION' ? db.Users : accountType === 'SUPPLIER' ? db.SupplierUsers : null;
  if (!Model) {
    throw authError('Unsupported account type.', 400);
  }
  await Model.increment('token_version', {
    by: 1,
    where: { id: userId },
    transaction
  });
}

module.exports = {
  isValidJti,
  normalizeTokenVersion,
  assertTokenActive,
  revokeToken,
  invalidateAllUserTokens
};
