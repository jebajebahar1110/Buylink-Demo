const db = require('../models');

async function check() {
  const associations = await db.Associations.findAll({
    attributes: ['id'],
    raw: true
  });

  const users = await db.Users.count();
  const roles = await db.Roles.count();
  const permissions = await db.Permissions.count();

  console.log('\n========== INITIAL DATABASE STATUS ==========');
  console.log('Associations:', JSON.stringify(associations));
  console.log('Users:', users);
  console.log('Roles:', roles);
  console.log('Permissions:', permissions);
}

check()
  .catch(console.error)
  .finally(() => db.sequelize.close());
