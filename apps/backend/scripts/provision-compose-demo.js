'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const bcrypt = require('bcryptjs');
const db = require('../models');

const owners = [
  ['admin', 'ASSOCIATION_ADMIN'],
  ['purchasing', 'PURCHASING_OFFICER'],
  ['finance', 'FINANCE_OFFICER'],
  ['committee', 'ASSOCIATION_COMMITTEE'],
  ['shop-a', 'SHOP_OWNER'],
  ['shop-b', 'SHOP_OWNER']
];

async function provision() {
  assert.equal(process.argv[2], '--synthetic-demo', 'Explicit synthetic demo opt-in required.');
  assert.deepEqual([process.env.DB_HOST, process.env.DB_PORT, process.env.DB_NAME, process.env.DB_USER],
    ['db', '3306', 'buylink_clone', 'buylink_runtime']);
  const [[target]] = await db.sequelize.query('SELECT DATABASE() AS name, @@port AS port');
  assert.equal(target.name, 'buylink_clone');
  assert.equal(Number(target.port), 3306);
  if (await db.Associations.count({ where: { association_code: 'SYNTHETIC-DEMO' } })) {
    throw new Error('Synthetic demo already exists.');
  }

  for (const code of new Set(owners.map(([, role]) => role))) {
    await db.Roles.findOrCreate({
      where: { role_code: code },
      defaults: { role_name: code.replaceAll('_', ' '), status: 'ACTIVE' }
    });
  }
  const seed = spawnSync(process.execPath, [require.resolve('./seed-rbac-permissions')], { stdio: 'inherit' });
  if (seed.status !== 0) throw new Error('RBAC provisioning failed.');

  const accounts = await db.sequelize.transaction(async transaction => {
    const options = { transaction };
    const association = await db.Associations.create({
      association_code: 'SYNTHETIC-DEMO', association_name: 'Synthetic BuyLink Demo'
    }, options);
    const area = await db.Areas.create({
      association_id: association.id, area_code: 'SYNTHETIC-AREA', area_name: 'Synthetic Demo Area'
    }, options);
    const category = await db.ProductCategories.create({
      category_code: 'DEMO-FOOD', category_name: 'Synthetic Food'
    }, options);
    const unit = await db.ProductUnits.create({
      unit_code: 'DEMO-KG', unit_name: 'Kilogram', abbreviation: 'kg'
    }, options);
    const product = await db.Products.create({
      category_id: category.id, unit_id: unit.id, product_code: 'DEMO-RICE', product_name: 'Synthetic Rice'
    }, options);
    const credentials = [];
    const identity = name => ({
      email: name + '@demo.example.invalid',
      password: randomBytes(18).toString('hex')
    });

    for (const [name, code] of owners) {
      const login = identity(name);
      const user = await db.Users.create({
        association_id: association.id, full_name: 'Synthetic ' + name, email: login.email,
        password_hash: await bcrypt.hash(login.password, 12)
      }, options);
      const role = await db.Roles.findOne({ where: { role_code: code, status: 'ACTIVE' }, transaction });
      await db.UserRoles.create({ user_id: user.id, role_id: role.id }, options);
      if (code === 'SHOP_OWNER') {
        const shop = await db.Shops.create({
          area_id: area.id, shop_code: name.toUpperCase(), shop_name: 'Synthetic ' + name
        }, options);
        await db.ShopUserAssignments.create({
          shop_id: shop.id, user_id: user.id, assignment_type: 'SHOP_OWNER', is_primary: true
        }, options);
      }
      credentials.push(login);
    }
    for (const index of [1, 2]) {
      const name = 'supplier-' + index;
      const login = identity(name);
      const supplier = await db.SupplierOrganizations.create({
        supplier_code: name.toUpperCase(), organization_name: 'Synthetic ' + name,
        email: login.email, phone: '+1202555010' + index, status: 'APPROVED'
      }, options);
      await db.SupplierUsers.create({
        supplier_organization_id: supplier.id, full_name: 'Synthetic ' + name, email: login.email,
        user_type: 'SUPPLIER_ADMIN', password_hash: await bcrypt.hash(login.password, 12)
      }, options);
      await db.SupplierProductAvailability.create({
        supplier_organization_id: supplier.id, product_id: product.id, is_available: true,
        minimum_order_quantity: 1, indicative_unit_price: 100 + index
      }, options);
      credentials.push(login);
    }
    return credentials;
  });

  // The provisioning command is run interactively in a disposable container.
  for (const { email, password } of accounts) console.log(email + '  ' + password);
}

provision().catch(error => {
  console.error(error.name === 'SequelizeUniqueConstraintError'
    ? 'Synthetic demo already exists or conflicts with existing data. Existing credentials were preserved.'
    : error.message === 'Synthetic demo already exists.' ? error.message
      : 'Demo provisioning failed: ' + error.name);
  process.exitCode = 1;
}).finally(() => db.sequelize.close());
