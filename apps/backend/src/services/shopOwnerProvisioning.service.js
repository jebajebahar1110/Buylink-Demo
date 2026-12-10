'use strict';

const db = require('../../models');
const SHOP_OWNER = 'SHOP_OWNER';

async function lockUser(associationId, userId, transaction) {
  return db.Users.findOne({
    where: { id: userId, association_id: associationId },
    transaction, lock: transaction.LOCK.UPDATE
  });
}

async function activeShopAssignments(userId, transaction) {
  return db.ShopUserAssignments.findAll({
    where: { user_id: userId, status: 'ACTIVE' },
    attributes: ['shop_id'], raw: true, transaction,
    ...(transaction && { lock: transaction.LOCK.UPDATE })
  });
}

async function hasShopOwnerRole(userId, transaction) {
  const assignment = await db.UserRoles.findOne({
    where: { user_id: userId },
    include: [{ model: db.Roles, as: 'role', required: true, where: { role_code: SHOP_OWNER, status: 'ACTIVE' } }],
    transaction
  });
  return Boolean(assignment);
}

// Call after locking the user row so assignments and role changes serialize per user.
async function assertSingleShop(userId, transaction, shop) {
  const assignments = await activeShopAssignments(userId, transaction);
  const shopIds = new Set(assignments.map(assignment => String(assignment.shop_id)));
  if (shop) {
    if (shop.status !== 'ACTIVE') {
      throw Object.assign(new Error('Shop Owner purchasing shop must be active.'), { statusCode: 409 });
    }
    shopIds.add(String(shop.id));
  }
  if (shopIds.size > 1) {
    throw Object.assign(new Error('A Shop Owner can have only one active purchasing shop.'), { statusCode: 409 });
  }
}

function resolvePurchasingShop(assignments, authorizedShops) {
  const ids = new Set(assignments.map(assignment => String(assignment.shop_id)));
  if (ids.size !== 1) return null;
  const shop = authorizedShops.find(shop => shop.status === 'ACTIVE' && ids.has(String(shop.id)));
  const id = Number(shop?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

module.exports = { SHOP_OWNER, lockUser, activeShopAssignments, hasShopOwnerRole, assertSingleShop, resolvePurchasingShop };
