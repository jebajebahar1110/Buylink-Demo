'use strict';

const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const db = require('../../models');
const { SHOP_OWNER, lockUser, hasShopOwnerRole, assertSingleShop } = require('./shopOwnerProvisioning.service');
const { invalidateAllUserTokens } = require('./tokenRevocation.service');

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function timestamps() {
  const now = new Date();
  return { created_at: now, updated_at: now };
}

function pagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

function pageResult(result, page, limit) {
  return {
    items: result.rows,
    pagination: {
      page,
      limit,
      total: result.count,
      totalPages: Math.ceil(result.count / limit)
    }
  };
}

async function getAssociation(associationId) {
  const association = await db.Associations.findByPk(associationId);

  if (!association) {
    throw httpError('Association not found.', 404);
  }

  return association;
}

async function updateAssociation(associationId, input) {
  const association = await getAssociation(associationId);

  const allowed = [
    'association_name',
    'registration_number',
    'email',
    'phone',
    'address'
  ];

  const changes = {};

  for (const field of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, field)) {
      changes[field] = input[field];
    }
  }

  if (!Object.keys(changes).length) {
    throw httpError('No valid association fields supplied.');
  }

  changes.updated_at = new Date();

  await association.update(changes);
  return association;
}

// ---------------- AREAS ----------------

async function listAreas(associationId, query) {
  const { page, limit, offset } = pagination(query);

  const where = { association_id: associationId };

  if (query.status) where.status = query.status;

  if (query.search) {
    where[Op.or] = [
      { area_name: { [Op.like]: `%${query.search}%` } },
      { area_code: { [Op.like]: `%${query.search}%` } }
    ];
  }

  const result = await db.Areas.findAndCountAll({
    where,
    order: [['id', 'DESC']],
    limit,
    offset
  });

  return pageResult(result, page, limit);
}

async function createArea(associationId, input) {
  if (!input.area_code || !input.area_name) {
    throw httpError('Area code and area name are required.');
  }

  return db.Areas.create({
    association_id: associationId,
    area_code: input.area_code.trim(),
    area_name: input.area_name.trim(),
    description: input.description || null,
    status: 'ACTIVE',
    ...timestamps()
  });
}

async function updateArea(associationId, areaId, input) {
  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: associationId }
  });

  if (!area) throw httpError('Area not found.', 404);

  const allowed = ['area_code', 'area_name', 'description', 'status'];
  const changes = {};

  for (const field of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, field)) {
      changes[field] = input[field];
    }
  }

  if (!Object.keys(changes).length) {
    throw httpError('No valid area fields supplied.');
  }

  if (changes.status && !['ACTIVE', 'INACTIVE'].includes(changes.status)) {
    throw httpError('Area status must be ACTIVE or INACTIVE.');
  }

  changes.updated_at = new Date();
  await area.update(changes);

  return area;
}

// ---------------- SHOPS ----------------

async function listShops(associationId, query) {
  const { page, limit, offset } = pagination(query);

  const where = {};

  if (query.status) where.status = query.status;

  if (query.search) {
    where[Op.or] = [
      { shop_name: { [Op.like]: `%${query.search}%` } },
      { shop_code: { [Op.like]: `%${query.search}%` } }
    ];
  }

  const result = await db.Shops.findAndCountAll({
    where,
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: ['id', 'area_code', 'area_name'],
      where: { association_id: associationId },
      required: true
    }],
    order: [['id', 'DESC']],
    limit,
    offset,
    distinct: true
  });

  return pageResult(result, page, limit);
}

async function getAreaInAssociation(associationId, areaId) {
  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: associationId }
  });

  if (!area) throw httpError('Area not found in your association.', 404);
  return area;
}

async function createShop(associationId, input) {
  if (!input.area_id || !input.shop_code || !input.shop_name) {
    throw httpError('Area, shop code and shop name are required.');
  }

  await getAreaInAssociation(associationId, Number(input.area_id));

  return db.Shops.create({
    area_id: Number(input.area_id),
    shop_code: input.shop_code.trim(),
    shop_name: input.shop_name.trim(),
    email: input.email || null,
    phone: input.phone || null,
    address: input.address || null,
    status: 'ACTIVE',
    ...timestamps()
  });
}

async function updateShop(associationId, shopId, input) {
  const shop = await db.Shops.findOne({
    where: { id: shopId },
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: ['id'],
      where: { association_id: associationId },
      required: true
    }]
  });

  if (!shop) throw httpError('Shop not found.', 404);

  const allowed = [
    'area_id',
    'shop_code',
    'shop_name',
    'email',
    'phone',
    'address',
    'status'
  ];

  const changes = {};

  for (const field of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, field)) {
      changes[field] = input[field];
    }
  }

  if (!Object.keys(changes).length) {
    throw httpError('No valid shop fields supplied.');
  }

  if (changes.area_id !== undefined) {
    await getAreaInAssociation(associationId, Number(changes.area_id));
    changes.area_id = Number(changes.area_id);
  }

  if (changes.status && !['ACTIVE', 'INACTIVE'].includes(changes.status)) {
    throw httpError('Shop status must be ACTIVE or INACTIVE.');
  }

  changes.updated_at = new Date();
  await shop.update(changes);

  return shop;
}

// ---------------- USERS ----------------

async function listUsers(associationId, query) {
  const { page, limit, offset } = pagination(query);

  const where = { association_id: associationId };

  if (query.status) where.status = query.status;

  if (query.search) {
    where[Op.or] = [
      { full_name: { [Op.like]: `%${query.search}%` } },
      { email: { [Op.like]: `%${query.search}%` } }
    ];
  }

  const result = await db.Users.findAndCountAll({
    where,
    attributes: [
      'id',
      'association_id',
      'full_name',
      'email',
      'phone',
      'status',
      'last_login_at',
      'created_at',
      'updated_at'
    ],
    include: [
      {
        model: db.Roles,
        as: 'roles',
        attributes: ['id', 'role_code', 'role_name'],
        through: { attributes: ['assigned_at'] },
        required: false
      },
      {
        model: db.Shops,
        as: 'authorizedShops',
        attributes: ['id', 'shop_code', 'shop_name', 'status'],
        through: {
          attributes: ['assignment_type', 'is_primary', 'status', 'assigned_at'],
          where: { status: 'ACTIVE' }
        },
        required: false
      }
    ],
    order: [['id', 'DESC']],
    limit,
    offset,
    distinct: true
  });

  return pageResult(result, page, limit);
}

async function validateRoleIds(roleIds, transaction) {
  if (!Array.isArray(roleIds)) {
    throw httpError('role_ids must be an array.');
  }

  const uniqueIds = [...new Set(roleIds.map(Number))];

  if (uniqueIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw httpError('Invalid role ID supplied.');
  }

  const roles = await db.Roles.findAll({
    where: {
      id: { [Op.in]: uniqueIds },
      status: 'ACTIVE'
    },
    transaction
  });

  if (roles.length !== uniqueIds.length) {
    throw httpError('One or more roles do not exist or are inactive.');
  }

  return roles;
}

async function createUser(associationId, actorId, input) {
  if (
    !input.full_name ||
    !input.email ||
    typeof input.password !== 'string' ||
    input.password.length < 8
  ) {
    throw httpError(
      'Full name, email and a password of at least 8 characters are required.'
    );
  }

  const email = input.email.trim().toLowerCase();
  const phone = typeof input.phone === 'string' && input.phone.trim() ? input.phone.trim() : null;

  return db.sequelize.transaction(async transaction => {
    const existing = await db.Users.findOne({
      where: { email },
      transaction
    });

    if (existing) {
      throw httpError('An account with this email already exists.', 409);
    }

    let roles = [];

    if (input.role_ids !== undefined) {
      roles = await validateRoleIds(input.role_ids, transaction);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await db.Users.create({
      association_id: associationId,
      full_name: input.full_name.trim(),
      email,
      phone,
      password_hash: passwordHash,
      status: 'ACTIVE',
      last_login_at: null,
      ...timestamps()
    }, { transaction });

    if (roles.length) {
      const now = new Date();

      await db.UserRoles.bulkCreate(
        roles.map(role => ({
          user_id: user.id,
          role_id: role.id,
          assigned_by: actorId,
          assigned_at: now,
          created_at: now,
          updated_at: now
        })),
        { transaction }
      );
    }

    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      association_id: user.association_id,
      roles: roles.map(role => ({
        id: role.id,
        role_code: role.role_code,
        role_name: role.role_name
      }))
    };
  });
}

async function updateUser(associationId, userId, input) {
  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(associationId, userId, transaction);
    if (!user) throw httpError('User not found.', 404);

    const allowed = ['full_name', 'phone', 'status'];
    const changes = {};

    for (const field of allowed) {
      if (Object.prototype.hasOwnProperty.call(input, field)) {
        changes[field] = input[field];
      }
    }

    if (!Object.keys(changes).length) {
      throw httpError('No valid user fields supplied.');
    }

    if (changes.status && !['ACTIVE', 'INACTIVE'].includes(changes.status)) {
      throw httpError('User status must be ACTIVE or INACTIVE.');
    }

    changes.updated_at = new Date();
    const shouldInvalidate = Boolean(changes.status && changes.status !== 'ACTIVE' && user.status === 'ACTIVE');
    if (changes.status === 'ACTIVE' && user.status !== 'ACTIVE' &&
        await hasShopOwnerRole(user.id, transaction)) {
      await assertSingleShop(user.id, transaction);
    }
    await user.update(changes, { transaction });
    if (shouldInvalidate) {
      await invalidateAllUserTokens('ASSOCIATION', user.id, transaction);
    }

    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      association_id: user.association_id
    };
  });
}

// ---------------- ROLES ----------------

async function listRoles() {
  return db.Roles.findAll({
    where: { status: 'ACTIVE' },
    attributes: ['id', 'role_code', 'role_name', 'description', 'is_system_role'],
    include: [{
      model: db.Permissions,
      as: 'permissions',
      attributes: ['id', 'permission_code', 'permission_name', 'module_name'],
      through: { attributes: [] },
      required: false
    }],
    order: [['role_name', 'ASC']]
  });
}

async function assignRoles(associationId, actorId, userId, roleIds) {
  if (!Array.isArray(roleIds) || roleIds.length === 0) {
    throw httpError('Provide at least one role ID.');
  }

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(associationId, userId, transaction);

    if (!user) throw httpError('User not found.', 404);

    const roles = await validateRoleIds(roleIds, transaction);
    if (roles.some(role => role.role_code === SHOP_OWNER)) {
      await assertSingleShop(user.id, transaction);
    }
    const now = new Date();

    for (const role of roles) {
      const existing = await db.UserRoles.findOne({
        where: { user_id: userId, role_id: role.id },
        transaction
      });

      if (!existing) {
        await db.UserRoles.create({
          user_id: userId,
          role_id: role.id,
          assigned_by: actorId,
          assigned_at: now,
          created_at: now,
          updated_at: now
        }, { transaction });
      }
    }

    return roles.map(role => ({
      id: role.id,
      role_code: role.role_code,
      role_name: role.role_name
    }));
  });
}

async function revokeRole(associationId, userId, roleId) {
  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(associationId, userId, transaction);

    if (!user) throw httpError('User not found.', 404);

    const assignment = await db.UserRoles.findOne({
      where: { user_id: userId, role_id: roleId },
      transaction
    });

    if (!assignment) throw httpError('Role assignment not found.', 404);

    await assignment.destroy({ transaction });

    return { user_id: Number(userId), role_id: Number(roleId) };
  });
}

// ---------------- SHOP USER ASSIGNMENTS ----------------

async function assignShopUser(associationId, shopId, input) {
  if (!input.user_id) throw httpError('user_id is required.');

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(associationId, input.user_id, transaction);
    if (!user) throw httpError('User not found in your association.', 404);

    const shop = await db.Shops.findOne({
      where: { id: shopId },
      include: [{
        model: db.Areas,
        as: 'area',
        attributes: ['id'],
        where: { association_id: associationId },
        required: true
      }],
      transaction
    });

    if (!shop) throw httpError('Shop not found.', 404);

    if (await hasShopOwnerRole(user.id, transaction)) {
      await assertSingleShop(user.id, transaction, shop);
    }

    const existing = await db.ShopUserAssignments.findOne({
      where: { shop_id: shopId, user_id: user.id },
      transaction
    });

    if (existing) {
      await existing.update({
        assignment_type: input.assignment_type || 'AUTHORIZED_USER',
        is_primary: Boolean(input.is_primary),
        status: 'ACTIVE',
        assigned_at: new Date(),
        updated_at: new Date()
      }, { transaction });

      return existing;
    }

    return db.ShopUserAssignments.create({
      shop_id: shopId,
      user_id: user.id,
      assignment_type: input.assignment_type || 'AUTHORIZED_USER',
      is_primary: Boolean(input.is_primary),
      status: 'ACTIVE',
      assigned_at: new Date(),
      ...timestamps()
    }, { transaction });
  });
}

async function revokeShopUser(associationId, shopId, userId) {
  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(associationId, userId, transaction);
    if (!user) throw httpError('Shop user assignment not found.', 404);

    const shop = await db.Shops.findOne({
      where: { id: shopId },
      include: [{
        model: db.Areas,
        as: 'area',
        attributes: ['id'],
        where: { association_id: associationId },
        required: true
      }],
      transaction
    });

    if (!shop) throw httpError('Shop not found.', 404);

    const assignment = await db.ShopUserAssignments.findOne({
      where: { shop_id: shopId, user_id: userId },
      transaction
    });

    if (!assignment) throw httpError('Shop user assignment not found.', 404);

    await assignment.update({
      status: 'INACTIVE',
      updated_at: new Date()
    }, { transaction });

    return { shop_id: Number(shopId), user_id: Number(userId) };
  });
}

// ---------------- DASHBOARD ----------------

async function dashboard(associationId) {
  const areas = await db.Areas.count({
    where: { association_id: associationId }
  });

  const activeAreas = await db.Areas.count({
    where: { association_id: associationId, status: 'ACTIVE' }
  });

  const shops = await db.Shops.count({
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: [],
      where: { association_id: associationId },
      required: true
    }]
  });

  const activeShops = await db.Shops.count({
    where: { status: 'ACTIVE' },
    include: [{
      model: db.Areas,
      as: 'area',
      attributes: [],
      where: { association_id: associationId },
      required: true
    }]
  });

  const users = await db.Users.count({
    where: { association_id: associationId }
  });

  const activeUsers = await db.Users.count({
    where: { association_id: associationId, status: 'ACTIVE' }
  });

  return {
    areas: { total: areas, active: activeAreas },
    shops: { total: shops, active: activeShops },
    users: { total: users, active: activeUsers }
  };
}

module.exports = {
  getAssociation,
  updateAssociation,
  listAreas,
  createArea,
  updateArea,
  listShops,
  createShop,
  updateShop,
  listUsers,
  createUser,
  updateUser,
  listRoles,
  assignRoles,
  revokeRole,
  assignShopUser,
  revokeShopUser,
  dashboard
};
