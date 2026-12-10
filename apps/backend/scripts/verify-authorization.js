'use strict';

require('dotenv').config();

const db = require('../models');
const { loadDataScope } = require('../src/services/dataScope.service');

const results = [];

function check(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(
    `${passed ? '[PASS]' : '[FAIL]'} ${name}${detail ? ' - ' + detail : ''}`
  );
}

async function run() {
  try {
    await db.sequelize.authenticate();
    check('Database connection', true);

    const requiredModels = [
      'Users',
      'Roles',
      'Permissions',
      'UserRoles',
      'RolePermissions',
      'Associations',
      'Areas',
      'Shops',
      'ShopUserAssignments',
      'AreaRepresentativeAssignments'
    ];

    for (const name of requiredModels) {
      check(`Model ${name}`, Boolean(db[name]));
    }

    const user = await db.Users.findByPk(1);

    check('Existing association user exists', Boolean(user));

    if (user) {
      const assignments = await db.UserRoles.findAll({
        where: { user_id: user.id },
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

      check(
        'User role assignments load',
        assignments.length > 0,
        `${assignments.length} active role assignment(s)`
      );

      const userData = {
        id: user.id,
        association_id: user.association_id,
        roles: assignments.map(item => ({
          code: item.role.role_code
        })),
        permissions: []
      };

      for (const assignment of assignments) {
        for (const permission of assignment.role.permissions || []) {
          userData.permissions.push({
            code: permission.permission_code
          });
        }
      }

      const scope = await loadDataScope(userData);

      check(
        'Association scope loads',
        scope.associationId === Number(user.association_id)
      );

      check(
        'Role scope loads',
        Array.isArray(scope.roleCodes)
      );

      check(
        'Shop scope loads',
        Array.isArray(scope.shopIds),
        `${scope.shopIds.length} authorized shop(s)`
      );

      check(
        'Representative area scope loads',
        Array.isArray(scope.representativeAreaIds),
        `${scope.representativeAreaIds.length} assigned area(s)`
      );

      check(
        'Association-wide role classification',
        typeof scope.isAssociationWide === 'boolean'
      );
    }

    // Check required associations used by middleware.
    check(
      'Users association model links',
      Boolean(db.Users.associations.association) &&
      Boolean(db.Users.associations.roles)
    );

    check(
      'Shops area association',
      Boolean(db.Shops.associations.area)
    );

    check(
      'Area representative assignment association',
      Boolean(db.AreaRepresentativeAssignments.associations.area)
    );

    check(
      'Shop user assignment model links',
      Boolean(db.ShopUserAssignments.associations.user) &&
      Boolean(db.ShopUserAssignments.associations.shop)
    );

  } catch (error) {
    check('Bundled verification execution', false, error.message);
  } finally {
    const passed = results.filter(item => item.passed).length;
    const failed = results.length - passed;

    console.log('\n========== AUTHORIZATION VERIFICATION ==========');
    console.log(`TOTAL: ${results.length}`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);

    await db.sequelize.close();

    if (failed > 0) {
      process.exitCode = 1;
    }
  }
}

run();
