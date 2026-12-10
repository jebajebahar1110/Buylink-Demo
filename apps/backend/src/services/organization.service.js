'use strict';

const db = require('../../models');
const { SHOP_OWNER, lockUser, hasShopOwnerRole, assertSingleShop } = require('./shopOwnerProvisioning.service');
const { invalidateAllUserTokens } = require('./tokenRevocation.service');
const bcrypt = require('bcryptjs');

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : value;
}

function validateId(value, label = 'ID') {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError(`A valid ${label} is required.`);
  }
  return id;
}

function associationWhere(req) {
  return { association_id: req.user.association_id };
}

async function getAssociation(req) {
  const association = await db.Associations.findByPk(req.user.association_id);
  if (!association) throw httpError('Association not found.', 404);
  return association;
}

async function updateAssociation(req) {
  const allowed = ['association_name', 'registration_number', 'email', 'phone', 'address'];
  const updates = {};

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      updates[field] = clean(req.body[field]);
    }
  }

  if (Object.keys(updates).length === 0) {
    throw httpError('No valid association fields were provided.');
  }

  const association = await getAssociation(req);
  await association.update(updates);
  return association;
}

async function listAreas(req) {
  return db.Areas.findAll({
    where: associationWhere(req),
    order: [['area_name', 'ASC']]
  });
}

async function createArea(req) {
  const area_code = clean(req.body.area_code);
  const area_name = clean(req.body.area_name);

  if (!area_code || !area_name) {
    throw httpError('Area code and area name are required.');
  }

  return db.Areas.create({
    association_id: req.user.association_id,
    area_code,
    area_name,
    description: clean(req.body.description) || null,
    status: 'ACTIVE'
  });
}

async function updateArea(req) {
  const areaId = validateId(req.params.areaId, 'area ID');
  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: req.user.association_id }
  });

  if (!area) throw httpError('Area not found.', 404);

  const allowed = ['area_code', 'area_name', 'description', 'status'];
  const updates = {};

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      updates[field] = clean(req.body[field]);
    }
  }

  if (Object.keys(updates).length === 0) {
    throw httpError('No valid area fields were provided.');
  }

  await area.update(updates);
  return area;
}

async function listShops(req) {
  return db.Shops.findAll({
    include: [{
      model: db.Areas,
      as: 'area',
      required: true,
      where: { association_id: req.user.association_id },
      attributes: ['id', 'area_code', 'area_name']
    }],
    order: [['shop_name', 'ASC']]
  });
}

async function createShop(req) {
  const areaId = validateId(req.body.area_id, 'area ID');
  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: req.user.association_id }
  });

  if (!area) throw httpError('Area not found in your association.', 404);

  const shop_code = clean(req.body.shop_code);
  const shop_name = clean(req.body.shop_name);

  if (!shop_code || !shop_name) {
    throw httpError('Shop code and shop name are required.');
  }

  return db.Shops.create({
    area_id: areaId,
    shop_code,
    shop_name,
    email: clean(req.body.email) || null,
    phone: clean(req.body.phone) || null,
    address: clean(req.body.address) || null,
    status: 'ACTIVE'
  });
}

async function updateShop(req) {
  const shopId = validateId(req.params.shopId, 'shop ID');

  const shop = await db.Shops.findOne({
    where: { id: shopId },
    include: [{
      model: db.Areas,
      as: 'area',
      required: true,
      where: { association_id: req.user.association_id }
    }]
  });

  if (!shop) throw httpError('Shop not found.', 404);

  const allowed = ['shop_code', 'shop_name', 'email', 'phone', 'address', 'status'];
  const updates = {};

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      updates[field] = clean(req.body[field]);
    }
  }

  if (req.body.area_id !== undefined) {
    const areaId = validateId(req.body.area_id, 'area ID');
    const area = await db.Areas.findOne({
      where: { id: areaId, association_id: req.user.association_id }
    });
    if (!area) throw httpError('Target area not found.', 404);
    updates.area_id = areaId;
  }

  if (Object.keys(updates).length === 0) {
    throw httpError('No valid shop fields were provided.');
  }

  await shop.update(updates);
  return shop;
}

async function listUsers(req) {
  return db.Users.findAll({
    where: associationWhere(req),
    attributes: [
      'id', 'association_id', 'full_name', 'email',
      'phone', 'status', 'last_login_at', 'created_at'
    ],
    include: [
      {
        model: db.Roles,
        as: 'roles',
        through: { attributes: [] },
        attributes: ['id', 'role_code', 'role_name']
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
    order: [['full_name', 'ASC']]
  });
}

async function getActiveRoles(roleCodes, transaction) {
  if (!Array.isArray(roleCodes) || roleCodes.length === 0) {
    throw httpError('At least one role code must be provided.');
  }

  const codes = [...new Set(roleCodes.map(clean))];

  if (codes.some(code => typeof code !== 'string' || !code)) {
    throw httpError('Invalid role code.');
  }

  const roles = await db.Roles.findAll({
    where: { role_code: codes, status: 'ACTIVE' },
    transaction
  });

  if (roles.length !== codes.length) {
    throw httpError('One or more roles do not exist or are inactive.');
  }

  return roles;
}

async function createUser(req) {
  const full_name = clean(req.body.full_name);
  const email = clean(req.body.email)?.toLowerCase();
  const password = req.body.password;
  const phone = clean(req.body.phone) || null;

  if (!full_name || !email || typeof password !== 'string' || password.length < 8) {
    throw httpError('Full name, valid email and password (minimum 8 characters) are required.');
  }

  if (!Array.isArray(req.body.role_codes) || req.body.role_codes.length === 0) {
    throw httpError('At least one role must be assigned when creating a user.');
  }

  return db.sequelize.transaction(async transaction => {
    const existing = await db.Users.findOne({
      where: { email },
      transaction
    });

    if (existing) throw httpError('An account with this email already exists.', 409);

    const roles = await getActiveRoles(req.body.role_codes, transaction);
    const password_hash = await bcrypt.hash(password, 12);

    const user = await db.Users.create({
      association_id: req.user.association_id,
      full_name,
      email,
      phone,
      password_hash,
      status: 'ACTIVE'
    }, { transaction });

    for (const role of roles) {
      await db.UserRoles.create({
        user_id: user.id,
        role_id: role.id,
        assigned_by: req.user.id,
        assigned_at: new Date()
      }, { transaction });
    }

    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      roles: roles.map(role => ({
        role_code: role.role_code,
        role_name: role.role_name
      }))
    };
  });
}

async function updateUser(req) {
  const userId = validateId(req.params.userId, 'user ID');

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(req.user.association_id, userId, transaction);
    if (!user) throw httpError('User not found.', 404);

    const updates = {};

    for (const field of ['full_name', 'phone', 'status']) {
      if (req.body[field] !== undefined) {
        updates[field] = clean(req.body[field]);
      }
    }

    if (req.body.password !== undefined) {
      if (typeof req.body.password !== 'string' || req.body.password.length < 8) {
        throw httpError('Password must contain at least 8 characters.');
      }
      updates.password_hash = await bcrypt.hash(req.body.password, 12);
    }

    if (Object.keys(updates).length === 0) {
      throw httpError('No valid user fields were provided.');
    }

    const shouldInvalidate = Boolean(
      (updates.status && updates.status !== 'ACTIVE' && user.status === 'ACTIVE') ||
      updates.password_hash
    );
    if (updates.status === 'ACTIVE' && user.status !== 'ACTIVE' &&
        await hasShopOwnerRole(user.id, transaction)) {
      await assertSingleShop(user.id, transaction);
    }
    await user.update(updates, { transaction });
    if (shouldInvalidate) {
      await invalidateAllUserTokens('ASSOCIATION', user.id, transaction);
    }

    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      status: user.status
    };
  });
}

async function replaceUserRoles(req) {
  const userId = validateId(req.params.userId, 'user ID');

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(req.user.association_id, userId, transaction);

    if (!user) throw httpError('User not found.', 404);

    if (user.id === Number(req.user.id)) {
      throw httpError('You cannot change your own role assignments.', 403);
    }

    const roles = await getActiveRoles(req.body.role_codes, transaction);
    if (roles.some(role => role.role_code === SHOP_OWNER)) {
      await assertSingleShop(user.id, transaction);
    }

    await db.UserRoles.destroy({
      where: { user_id: userId },
      transaction
    });

    for (const role of roles) {
      await db.UserRoles.create({
        user_id: userId,
        role_id: role.id,
        assigned_by: req.user.id,
        assigned_at: new Date()
      }, { transaction });
    }

    return {
      user_id: userId,
      roles: roles.map(role => ({
        role_code: role.role_code,
        role_name: role.role_name
      }))
    };
  });
}

async function assignShopUser(req) {
  const shopId = validateId(req.params.shopId, 'shop ID');
  const userId = validateId(req.params.userId, 'user ID');

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(req.user.association_id, userId, transaction);
    if (!user) throw httpError('User not found in your association.', 404);

    const shop = await db.Shops.findOne({
      where: { id: shopId },
      include: [{
        model: db.Areas,
        as: 'area',
        required: true,
        where: { association_id: req.user.association_id }
      }],
      transaction
    });

    if (!shop) throw httpError('Shop not found.', 404);

    if (await hasShopOwnerRole(user.id, transaction)) {
      await assertSingleShop(user.id, transaction, shop);
    }

    const existing = await db.ShopUserAssignments.findOne({
      where: { shop_id: shopId, user_id: userId },
      transaction
    });

    if (existing) {
      await existing.update({
        assignment_type: clean(req.body.assignment_type) || existing.assignment_type,
        is_primary: req.body.is_primary === true,
        status: 'ACTIVE',
        assigned_at: new Date()
      }, { transaction });
      return existing;
    }

    return db.ShopUserAssignments.create({
      shop_id: shopId,
      user_id: userId,
      assignment_type: clean(req.body.assignment_type) || 'SHOP_USER',
      is_primary: req.body.is_primary === true,
      status: 'ACTIVE',
      assigned_at: new Date()
    }, { transaction });
  });
}

async function revokeShopUser(req) {
  const shopId = validateId(req.params.shopId, 'shop ID');
  const userId = validateId(req.params.userId, 'user ID');

  return db.sequelize.transaction(async transaction => {
    const user = await lockUser(req.user.association_id, userId, transaction);
    if (!user) throw httpError('Active shop assignment not found.', 404);

    const shop = await db.Shops.findOne({
      where: { id: shopId },
      include: [{
        model: db.Areas,
        as: 'area',
        required: true,
        where: { association_id: req.user.association_id }
      }],
      transaction
    });

    if (!shop) throw httpError('Shop not found.', 404);

    const assignment = await db.ShopUserAssignments.findOne({
      where: { shop_id: shopId, user_id: userId, status: 'ACTIVE' },
      transaction
    });

    if (!assignment) throw httpError('Active shop assignment not found.', 404);

    await assignment.update({ status: 'INACTIVE' }, { transaction });
    return { message: 'Shop user assignment revoked.' };
  });
}

async function assignAreaRepresentative(req) {
  const areaId = validateId(req.params.areaId, 'area ID');
  const userId = validateId(req.params.userId, 'user ID');

  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: req.user.association_id }
  });

  if (!area) throw httpError('Area not found.', 404);

  const user = await db.Users.findOne({
    where: { id: userId, association_id: req.user.association_id },
    include: [{
      model: db.Roles,
      as: 'roles',
      through: { attributes: [] },
      where: { role_code: 'SHOP_OWNER', status: 'ACTIVE' },
      required: true
    }]
  });

  if (!user) {
    throw httpError('The representative must be an active Shop Owner in your association.');
  }

  const start_date = req.body.start_date || new Date().toISOString().slice(0, 10);
  const end_date = req.body.end_date || null;

  if (end_date && end_date < start_date) {
    throw httpError('End date cannot be earlier than start date.');
  }

  const existing = await db.AreaRepresentativeAssignments.findOne({
    where: { area_id: areaId, user_id: userId, status: 'ACTIVE' }
  });

  if (existing) throw httpError('This user already has an active assignment in this area.', 409);

  return db.AreaRepresentativeAssignments.create({
    area_id: areaId,
    user_id: userId,
    assigned_by: req.user.id,
    status: 'ACTIVE',
    start_date,
    end_date
  });
}

async function revokeAreaRepresentative(req) {
  const areaId = validateId(req.params.areaId, 'area ID');
  const userId = validateId(req.params.userId, 'user ID');

  const area = await db.Areas.findOne({
    where: { id: areaId, association_id: req.user.association_id }
  });

  if (!area) throw httpError('Area not found.', 404);

  const assignment = await db.AreaRepresentativeAssignments.findOne({
    where: { area_id: areaId, user_id: userId, status: 'ACTIVE' }
  });

  if (!assignment) throw httpError('Active representative assignment not found.', 404);

  await assignment.update({ status: 'INACTIVE' });
  return { message: 'Area Representative assignment revoked.' };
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
  replaceUserRoles,
  assignShopUser,
  revokeShopUser,
  assignAreaRepresentative,
  revokeAreaRepresentative
};
