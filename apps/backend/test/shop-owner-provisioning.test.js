
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const db = require('../models');
const admin = require('../src/services/admin.service');
const organization = require('../src/services/organization.service');
const purchasing = require('../src/controllers/purchasing.controller');
const { loadDataScope } = require('../src/services/dataScope.service');
const { requireOperationalShopOwner, scopeShopOwnerPurchasingRead } = require('../src/middlewares/auth');

function fixture(t, { role = 'SHOP_OWNER', shops = [], status = 'ACTIVE' } = {}) {
  const assignments = new Map();
  const roleAssignments = new Set(role ? [role === 'SHOP_OWNER' ? 1 : 2] : []);
  const ownerRole = { id: 1, role_code: 'SHOP_OWNER', role_name: 'Shop Owner' };
  const user = {
    id: 7, association_id: 4, status,
    async update(values, { transaction }) {
      assert.equal(transaction.locked, true);
      Object.assign(this, values);
    }
  };
  function insert(shopId) {
    const row = {
      shop_id: Number(shopId), status: 'ACTIVE',
      async update(values, { transaction }) {
        assert.equal(transaction.locked, true);
        Object.assign(this, values);
      }
    };
    assignments.set(row.shop_id, row);
    return row;
  }
  shops.forEach(insert);

  // Simulate one row lock per user, held until the transaction callback settles.
  // A race can only serialize if the service actually asks for the update lock.
  let tail = Promise.resolve();
  t.mock.method(db.sequelize, 'transaction', async callback => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    try {
      return await callback(transaction);
    } finally {
      transaction.release?.();
    }
  });
  t.mock.method(db.Users, 'findOne', async ({ where, transaction, lock }) => {
    assert.deepEqual(where, { id: user.id, association_id: user.association_id });
    assert.equal(lock, transaction.LOCK.UPDATE);
    const previous = tail;
    tail = new Promise(resolve => { transaction.release = resolve; });
    await previous;
    transaction.locked = true;
    return user;
  });
  t.mock.method(db.Shops, 'findOne', async ({ where, include, transaction }) => {
    assert.equal(transaction.locked, true);
    assert.equal(include[0].where.association_id, user.association_id);
    return { id: where.id, status: where.id === 99 ? 'INACTIVE' : 'ACTIVE' };
  });
  t.mock.method(db.Shops, 'findAll', async ({ where, include }) => {
    assert.equal(include[0].where.association_id, user.association_id);
    return where.id[db.Sequelize.Op.in].map(id => ({ id, status: id === '99' ? 'INACTIVE' : 'ACTIVE' }));
  });
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  t.mock.method(db.ShopUserAssignments, 'findAll', async ({ where, transaction, lock }) => {
    assert.deepEqual(where, { user_id: user.id, status: 'ACTIVE' });
    if (transaction) {
      assert.equal(transaction.locked, true);
      assert.equal(lock, transaction.LOCK.UPDATE);
    }
    return [...assignments.values()].filter(row => row.status === 'ACTIVE');
  });
  t.mock.method(db.ShopUserAssignments, 'findOne', async ({ where, transaction }) => {
    assert.equal(transaction.locked, true);
    const row = assignments.get(Number(where.shop_id));
    return row && (!where.status || row.status === where.status) ? row : null;
  });
  t.mock.method(db.ShopUserAssignments, 'create', async ({ shop_id }, { transaction }) => {
    assert.equal(transaction.locked, true);
    return insert(shop_id);
  });
  t.mock.method(db.Roles, 'findAll', async () => [ownerRole]);
  t.mock.method(db.UserRoles, 'findOne', async ({ where, include, transaction }) => {
    assert.equal(transaction.locked, true);
    if (include) {
      assert.deepEqual(include[0].where, { role_code: 'SHOP_OWNER', status: 'ACTIVE' });
      return roleAssignments.has(1) ? {} : null;
    }
    return roleAssignments.has(where.role_id) ? {} : null;
  });
  t.mock.method(db.UserRoles, 'destroy', async ({ transaction }) => {
    assert.equal(transaction.locked, true);
    roleAssignments.clear();
  });
  t.mock.method(db.UserRoles, 'create', async ({ role_id }, { transaction }) => {
    assert.equal(transaction.locked, true);
    roleAssignments.add(role_id);
  });
  const request = (shopId, body = {}) => ({
    user: { id: 8, association_id: 4 }, params: { shopId, userId: 7 }, body
  });
  return {
    adminAssign: shopId => admin.assignShopUser(4, shopId, { user_id: 7 }),
    orgAssign: shopId => organization.assignShopUser(request(shopId)),
    adminRevoke: shopId => admin.revokeShopUser(4, shopId, 7),
    orgRevoke: shopId => organization.revokeShopUser(request(shopId)),
    addRole: () => admin.assignRoles(4, 8, 7, [1]),
    replaceRole: () => organization.replaceUserRoles(request(undefined, { role_codes: ['SHOP_OWNER'] })),
    activate: () => admin.updateUser(4, 7, { status: 'ACTIVE' }),
    orgActivate: () => organization.updateUser(request(undefined, { status: 'ACTIVE' })),
    scope: () => loadDataScope({ ...user, roles: [{ code: roleAssignments.has(1) ? 'SHOP_OWNER' : role }] })
  };
}

test('Shop Owner can be created in both user services before any shop assignment', async t => {
  const transaction = {};
  const insertedRoles = [];
  t.mock.method(bcrypt, 'hash', async () => 'fixture-hash');
  t.mock.method(db.sequelize, 'transaction', callback => callback(transaction));
  t.mock.method(db.Roles, 'findAll', async () => [{ id: 1, role_code: 'SHOP_OWNER' }]);
  t.mock.method(db.Users, 'findOne', async () => null);
  t.mock.method(db.Users, 'create', async (values, options) => {
    assert.equal(options.transaction, transaction);
    return { id: 7, ...values };
  });
  t.mock.method(db.UserRoles, 'bulkCreate', async rows => insertedRoles.push(...rows));
  t.mock.method(db.UserRoles, 'create', async row => insertedRoles.push(row));
  t.mock.method(db.ShopUserAssignments, 'create', async () => assert.fail('Creation must not assign a shop'));
  t.mock.method(db.ShopUserAssignments, 'findAll', async () => []);
  t.mock.method(db.AreaRepresentativeAssignments, 'findAll', async () => []);
  const body = { full_name: 'Fixture', email: 'fixture@example.invalid', password: 'test-fixture-only' };
  await admin.createUser(4, 8, { ...body, role_ids: [1] });
  await organization.createUser({ user: { id: 8, association_id: 4 }, body: { ...body, role_codes: ['SHOP_OWNER'] } });
  assert.deepEqual(insertedRoles.map(row => row.role_id), [1, 1]);
  const scope = await loadDataScope({ id: 7, association_id: 4, roles: [{ code: 'SHOP_OWNER' }] });
  assert.equal(scope.shopOwnerStatus, 'PENDING');
  assert.deepEqual(scope.shopIds, []);
});

test('both assignment paths enforce one shop and revocation enables reassignment', async t => {
  const f = fixture(t);
  assert.equal((await f.scope()).shopOwnerStatus, 'PENDING');
  await assert.rejects(f.adminAssign(99), { statusCode: 409 });
  await f.adminAssign(10);
  await f.orgAssign(10);
  assert.equal((await f.scope()).shopOwnerStatus, 'OPERATIONAL');
  assert.deepEqual((await f.scope()).shopIds, [10]);
  await assert.rejects(f.orgAssign(11), { statusCode: 409 });
  await f.orgRevoke(10);
  assert.equal((await f.scope()).shopOwnerStatus, 'PENDING');
  await f.orgAssign(11);
  await assert.rejects(f.adminAssign(10), { statusCode: 409 });
  assert.deepEqual((await f.scope()).shopIds, [11]);
  await f.adminRevoke(11);
  assert.deepEqual((await f.scope()).shopIds, []);
});

test('concurrent Admin and Organization assignments serialize on the user row', async t => {
  const f = fixture(t);
  const results = await Promise.allSettled([f.adminAssign(10), f.orgAssign(11)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.statusCode, 409);
  assert.equal((await f.scope()).shopIds.length, 1);
});

test('role grant and replacement reject multi-shop users and retain their existing scope', async t => {
  const f = fixture(t, { role: 'ASSOCIATION_ADMIN', shops: [10, 11] });
  await assert.rejects(f.addRole(), { statusCode: 409 });
  await assert.rejects(f.replaceRole(), { statusCode: 409 });
  assert.deepEqual((await f.scope()).shopIds, [10, 11]);
  assert.equal((await f.scope()).isAssociationWide, true);
  await f.orgRevoke(11);
  await f.addRole();
  await f.replaceRole();
  assert.deepEqual((await f.scope()).shopIds, [10]);
});

test('legacy conflicts block activation and resolve to no purchasing shop', async t => {
  const f = fixture(t, { shops: [10, 11], status: 'INACTIVE' });
  await assert.rejects(f.activate(), { statusCode: 409 });
  await assert.rejects(f.orgActivate(), { statusCode: 409 });
  const scope = await f.scope();
  assert.equal(scope.shopOwnerStatus, 'PENDING');
  assert.deepEqual(scope.shopIds, []);
});

test('non-owner accounts retain existing multi-shop assignment behavior', async t => {
  const f = fixture(t, { role: 'ASSOCIATION_ADMIN' });
  await f.adminAssign(10);
  await f.orgAssign(11);
  assert.deepEqual((await f.scope()).shopIds, [10, 11]);
});

test('only dedicated Shop Owner actions strip independently authorized scope', () => {
  function run(guard, scope) {
    const req = { accessScope: scope };
    const res = { status(value) { this.code = value; return this; }, json() {} };
    guard(req, res, () => { res.code = 200; });
    return { code: res.code, scope: req.accessScope };
  }
  const ownerScope = {
    associationId: 4, roleCodes: ['SHOP_OWNER', 'PURCHASING_OFFICER'],
    isAssociationWide: true, representativeAreaIds: [2], shopIds: [10], shopOwnerStatus: 'OPERATIONAL'
  };
  const dedicated = run(requireOperationalShopOwner, ownerScope);
  assert.equal(dedicated.code, 200);
  assert.deepEqual(dedicated.scope, { ...ownerScope, isAssociationWide: false, representativeAreaIds: [] });
  assert.equal(run(requireOperationalShopOwner, { ...ownerScope, shopIds: [10, 11] }).code, 403);
  assert.equal(run(requireOperationalShopOwner, { ...ownerScope, shopIds: [], shopOwnerStatus: 'PENDING' }).code, 403);
  assert.deepEqual(run(scopeShopOwnerPurchasingRead, ownerScope), { code: 200, scope: ownerScope });

  const areaRep = {
    ...ownerScope, roleCodes: ['SHOP_OWNER', 'ASSOCIATION_ADMIN'],
    shopIds: [], shopOwnerStatus: 'PENDING'
  };
  const shared = run(scopeShopOwnerPurchasingRead, areaRep);
  assert.equal(shared.code, 200);
  assert.deepEqual(shared.scope, { ...areaRep, isAssociationWide: false });
  for (const role of ['ASSOCIATION_ADMIN', 'PURCHASING_OFFICER', 'FINANCE_OFFICER']) {
    const scope = { ...ownerScope, roleCodes: [role] };
    assert.deepEqual(run(scopeShopOwnerPurchasingRead, scope), { code: 200, scope });
  }
});


test('mixed-role Shop Owner cannot create a request for another shop in the same area', async t => {
  t.mock.method(db.sequelize, 'transaction', callback => callback({}));
  t.mock.method(db.PurchasingCycles, 'findByPk', async () => ({ id: 30, area_id: 2 }));
  t.mock.method(db.Shops, 'findAll', async () => [{ id: 10 }]);
  t.mock.method(db.Shops, 'findOne', async () => ({ id: 11, area_id: 2 }));
  t.mock.method(db.PurchaseRequests, 'create', async () => assert.fail('Cross-shop write must not run'));
  const req = {
    user: { id: 7 }, params: { cycleId: 30 }, body: { shop_id: 11 },
    accessScope: { associationId: 4, shopIds: [10], shopOwnerStatus: 'OPERATIONAL',
      roleCodes: ['SHOP_OWNER', 'PURCHASING_OFFICER'], isAssociationWide: true, representativeAreaIds: [2] }
  };
  await assert.rejects(new Promise((resolve, reject) => {
    const res = { status() { return this; }, json: resolve };
    requireOperationalShopOwner(req, res, () => purchasing.createRequest(req, res, reject));
  }), { statusCode: 403, message: 'You do not have access to this shop.' });
});
