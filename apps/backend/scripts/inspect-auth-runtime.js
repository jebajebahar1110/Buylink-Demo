const db = require('../models');

async function inspect() {
  const names = ['Users', 'Roles', 'Permissions', 'UserRoles', 'RolePermissions'];

  for (const name of names) {
    const model = db[name];

    console.log('\n' + name);

    if (!model) {
      console.log('MODEL MISSING');
      continue;
    }

    console.log('Fields:', Object.keys(model.rawAttributes).join(', '));
    console.log(
      'Associations:',
      Object.entries(model.associations)
        .map(([alias, association]) => `${alias} -> ${association.target.name}`)
        .join(', ')
    );
  }

  console.log('\nDATABASE RECORD CHECK');

  const roles = await db.Roles.findAll({
    attributes: ['id', 'role_code', 'role_name', 'status'],
    raw: true
  });

  console.log('Roles:', JSON.stringify(roles, null, 2));

  const permissions = await db.Permissions.findAll({
    attributes: Object.keys(db.Permissions.rawAttributes)
      .filter(field => [
        'id', 'permission_code', 'permission_name', 'module_name'
      ].includes(field)),
    limit: 5,
    raw: true
  });

  console.log('Permission samples:', JSON.stringify(permissions, null, 2));

  const userCount = await db.Users.count();
  console.log('Total users:', userCount);
}

inspect()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.sequelize.close();
  });
