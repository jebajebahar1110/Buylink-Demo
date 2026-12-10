'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../models');
const {
  isValidJti,
  normalizeTokenVersion,
  assertTokenActive,
  revokeToken
} = require('./tokenRevocation.service');

async function loadUserAccess(userId) {
  const assignments = await db.UserRoles.findAll({
    where: { user_id: userId },
    include: [{
      model: db.Roles,
      as: 'role',
      where: { status: 'ACTIVE' },
      required: true,
      include: [{
        model: db.Permissions,
        as: 'permissions',
        through: { attributes: [] },
        required: false
      }]
    }]
  });

  const roles = [];
  const permissions = new Map();

  for (const assignment of assignments) {
    const role = assignment.role;

    roles.push({
      id: role.id,
      code: role.role_code,
      name: role.role_name
    });

    for (const permission of role.permissions || []) {
      permissions.set(permission.permission_code, {
        code: permission.permission_code,
        name: permission.permission_name,
        module: permission.module_name
      });
    }
  }

  return {
    roles,
    permissions: Array.from(permissions.values())
  };
}

async function login(email, password) {
  const user = await db.Users.findOne({
    where: {
      email: email.trim().toLowerCase(),
      status: 'ACTIVE'
    }
  });

  if (!user) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordMatches) {
    return null;
  }

  const access = await loadUserAccess(user.id);

  if (access.roles.length === 0) {
    const error = new Error('No active role assigned to this account.');
    error.statusCode = 403;
    throw error;
  }

  const token = jwt.sign(
    {
      sub: String(user.id),
      accountType: 'ASSOCIATION',
      associationId: user.association_id,
      jti: crypto.randomUUID(),
      tokenVersion: normalizeTokenVersion(user.token_version) ?? 1
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '1d'
    }
  );

  await user.update(
    {
      last_login_at: new Date(),
      updated_at: db.sequelize.col('updated_at')
    },
    { fields: ['last_login_at', 'updated_at'] }
  );

  return {
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone ?? null,
      created_at: user.created_at ?? null,
      association_id: user.association_id,
      roles: access.roles,
      permissions: access.permissions
    }
  };
}

async function authenticateToken(token, { allowRevoked = false } = {}) {
  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

  if (!Number.isFinite(payload?.exp)) {
    const error = new Error('Invalid or expired authentication token.');
    error.statusCode = 401;
    throw error;
  }

  if (payload.accountType !== 'ASSOCIATION' ||
      typeof payload.sub !== 'string' || !/^[1-9]\d{0,19}$/.test(payload.sub) ||
      BigInt(payload.sub) > 18446744073709551615n) {
    const error = new Error('Invalid account type.');
    error.statusCode = 401;
    throw error;
  }

  const user = await db.Users.findOne({
    where: {
      id: payload.sub,
      status: 'ACTIVE'
    }
  });

  if (!user) {
    const error = new Error('Account is inactive or no longer exists.');
    error.statusCode = 401;
    throw error;
  }

  if (allowRevoked) {
    const expectedVersion = normalizeTokenVersion(user.token_version);
    const tokenVersion = normalizeTokenVersion(payload.tokenVersion);
    if (!isValidJti(payload.jti) || tokenVersion === null || expectedVersion === null || tokenVersion !== expectedVersion) {
      const error = new Error('Invalid or expired authentication token.');
      error.statusCode = 401;
      throw error;
    }
  } else {
    await assertTokenActive(payload, user.token_version);
  }

  const access = await loadUserAccess(user.id);
  if (access.roles.length === 0) {
    const error = new Error('No active role assigned to this account.');
    error.statusCode = 403;
    throw error;
  }

  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone ?? null,
    created_at: user.created_at ?? null,
    association_id: user.association_id,
    accountType: 'ASSOCIATION',
    roles: access.roles,
    permissions: access.permissions,
    _authMeta: { jti: payload.jti, exp: payload.exp, tokenVersion: payload.tokenVersion }
  };
}

async function logout(authMeta, userId) {
  await revokeToken({
    jti: authMeta?.jti,
    exp: authMeta?.exp,
    accountType: 'ASSOCIATION',
    userId,
    reason: 'LOGOUT'
  });
}

module.exports = {
  login,
  authenticateToken,
  logout
};
