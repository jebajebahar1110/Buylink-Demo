const db = require('../models');

async function verify() {
  console.log('\n========== BUYLINK RBAC VERIFICATION ==========');

  const roles = await db.Roles.findAll({
    where: { status: 'ACTIVE' },
    include: [{
      model: db.Permissions,
      as: 'permissions',
      through: { attributes: [] }
    }]
  });

  for (const role of roles) {
    const codes = role.permissions.map(p => p.permission_code);

    console.log(`\n${role.role_code}: ${codes.length} permissions`);

    if (role.role_code === 'ASSOCIATION_ADMIN') {
      const forbidden = [
        'purchase_requests.review',
        'purchase_orders.issue',
        'shop_payments.verify',
        'supplier_invoices.verify',
        'supplier_payments.manage'
      ];

      const violations = forbidden.filter(code => codes.includes(code));

      console.log(
        'Purchasing/Finance separation:',
        violations.length === 0 ? 'PASSED' : `FAILED: ${violations.join(', ')}`
      );
    }
  }

  const permissionCount = await db.Permissions.count();
  const linkCount = await db.RolePermissions.count();

  console.log('\nTotal permissions:', permissionCount);
  console.log('Total role-permission links:', linkCount);
}

verify()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.sequelize.close());
