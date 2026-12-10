
'use strict';

/** @type {import('sequelize-cli').Migration} */

module.exports = {
  async up(queryInterface, Sequelize) {
    const BIGINT = Sequelize.BIGINT.UNSIGNED;

    const id = {
      type: BIGINT,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true,
    };

    const fk = (table, nullable = false) => ({
      type: BIGINT,
      allowNull: nullable,
      references: { model: table, key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });

    const timestamps = {
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal(
          'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
        ),
      },
    };

    const options = {
      engine: 'InnoDB',
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci',
    };

    // 1. Shops
    await queryInterface.createTable('shops', {
      id,
      area_id: fk('areas'),
      shop_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      shop_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },
      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      address: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shops', {
      fields: ['area_id', 'shop_code'],
      unique: true,
      name: 'uq_shops_area_code',
    });

    // 2. Users
    await queryInterface.createTable('users', {
      id,
      association_id: fk('associations', true),
      full_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
        unique: true,
      },
      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      password_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      last_login_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 3. Roles
    await queryInterface.createTable('roles', {
      id,
      role_code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      role_name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      is_system_role: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    // 4. Permissions
    await queryInterface.createTable('permissions', {
      id,
      permission_code: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },
      permission_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      module_name: {
        type: Sequelize.STRING(80),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 5. User Roles
    await queryInterface.createTable('user_roles', {
      id,
      user_id: fk('users'),
      role_id: fk('roles'),
      assigned_by: fk('users', true),
      assigned_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('user_roles', {
      fields: ['user_id', 'role_id'],
      unique: true,
      name: 'uq_user_roles',
    });

    // 6. Role Permissions
    await queryInterface.createTable('role_permissions', {
      id,
      role_id: fk('roles'),
      permission_id: fk('permissions'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('role_permissions', {
      fields: ['role_id', 'permission_id'],
      unique: true,
      name: 'uq_role_permissions',
    });

    // 7. Shop User Assignments
    await queryInterface.createTable('shop_user_assignments', {
      id,
      shop_id: fk('shops'),
      user_id: fk('users'),
      assignment_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
        defaultValue: 'AUTHORIZED_USER',
      },
      is_primary: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      assigned_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_user_assignments', {
      fields: ['shop_id', 'user_id'],
      unique: true,
      name: 'uq_shop_user_assignments',
    });

    // 8. Supplier Organizations
    await queryInterface.createTable('supplier_organizations', {
      id,
      supplier_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
        unique: true,
      },
      organization_name: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      registration_number: {
        type: Sequelize.STRING(100),
        allowNull: true,
        unique: true,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      phone: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      address: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING_APPROVAL',
      },
      ...timestamps,
    }, options);

    // 9. Supplier Users
    await queryInterface.createTable('supplier_users', {
      id,
      supplier_organization_id: fk('supplier_organizations'),
      full_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      email: {
        type: Sequelize.STRING(150),
        allowNull: false,
        unique: true,
      },
      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      password_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      user_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
        defaultValue: 'SUPPLIER_USER',
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      last_login_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 10. Supplier Documents
    await queryInterface.createTable('supplier_documents', {
      id,
      supplier_organization_id: fk('supplier_organizations'),
      document_type: {
        type: Sequelize.STRING(80),
        allowNull: false,
      },
      file_metadata_id: {
        type: BIGINT,
        allowNull: true,
      },
      original_file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      storage_key: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      mime_type: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      uploaded_by_supplier_user_id: fk('supplier_users', true),
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      ...timestamps,
    }, options);

    // 11. Supplier Approval History
    await queryInterface.createTable('supplier_approval_history', {
      id,
      supplier_organization_id: fk('supplier_organizations'),
      reviewed_by: fk('users'),
      decision: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 12. Area Representative Assignments
    await queryInterface.createTable('area_representative_assignments', {
      id,
      area_id: fk('areas'),
      user_id: fk('users'),
      assigned_by: fk('users'),
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('area_representative_assignments', {
      fields: ['area_id', 'user_id'],
      unique: true,
      name: 'uq_area_representative_user',
    });

    // 13. Association Settings
    await queryInterface.createTable('association_settings', {
      id,
      association_id: fk('associations'),
      setting_key: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      setting_value: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      updated_by: fk('users', true),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('association_settings', {
      fields: ['association_id', 'setting_key'],
      unique: true,
      name: 'uq_association_settings_key',
    });

    // 14. Shop Closure Requests
    await queryInterface.createTable('shop_closure_requests', {
      id,
      shop_id: fk('shops'),
      requested_by: fk('users'),
      reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      requested_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 15. Shop Closure Reviews
    await queryInterface.createTable('shop_closure_reviews', {
      id,
      closure_request_id: fk('shop_closure_requests'),
      reviewer_user_id: fk('users'),
      review_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      decision: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 16. Shop Closure Liability Checks
    await queryInterface.createTable('shop_closure_liability_checks', {
      id,
      closure_request_id: fk('shop_closure_requests'),
      check_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      outstanding_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0,
      },
      pending_po_count: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      unpaid_invoice_count: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      shop_credit_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0,
      },
      check_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      checked_by: fk('users'),
      checked_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      snapshot_data: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      ...timestamps,
    }, options);
  },

  async down(queryInterface) {
    const tables = [
      'shop_closure_liability_checks',
      'shop_closure_reviews',
      'shop_closure_requests',
      'association_settings',
      'area_representative_assignments',
      'supplier_approval_history',
      'supplier_documents',
      'supplier_users',
      'supplier_organizations',
      'shop_user_assignments',
      'role_permissions',
      'user_roles',
      'permissions',
      'roles',
      'users',
      'shops',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
