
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

    // 1. Product Categories
    await queryInterface.createTable('product_categories', {
      id,
      parent_category_id: {
        type: BIGINT,
        allowNull: true,
        references: {
          model: 'product_categories',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      category_code: {
        type: Sequelize.STRING(40),
        allowNull: false,
        unique: true,
      },
      category_name: {
        type: Sequelize.STRING(120),
        allowNull: false,
      },
      description: {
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

    // 2. Brands
    await queryInterface.createTable('brands', {
      id,
      brand_code: {
        type: Sequelize.STRING(40),
        allowNull: false,
        unique: true,
      },
      brand_name: {
        type: Sequelize.STRING(120),
        allowNull: false,
        unique: true,
      },
      description: {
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

    // 3. Product Units
    await queryInterface.createTable('product_units', {
      id,
      unit_code: {
        type: Sequelize.STRING(30),
        allowNull: false,
        unique: true,
      },
      unit_name: {
        type: Sequelize.STRING(80),
        allowNull: false,
      },
      abbreviation: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      decimal_places: {
        type: Sequelize.TINYINT.UNSIGNED,
        allowNull: false,
        defaultValue: 3,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    // 4. Products
    await queryInterface.createTable('products', {
      id,
      category_id: {
        type: BIGINT,
        allowNull: false,
        references: {
          model: 'product_categories',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      brand_id: {
        type: BIGINT,
        allowNull: true,
        references: {
          model: 'brands',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      unit_id: {
        type: BIGINT,
        allowNull: false,
        references: {
          model: 'product_units',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      product_code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      product_name: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      size_or_variant: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      packaging_description: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('products', {
      fields: ['category_id'],
      name: 'idx_products_category',
    });

    // 5. Supplier Product Availability
    await queryInterface.createTable('supplier_product_availability', {
      id,
      supplier_organization_id: {
        type: BIGINT,
        allowNull: false,
        references: {
          model: 'supplier_organizations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      product_id: {
        type: BIGINT,
        allowNull: false,
        references: {
          model: 'products',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      supplier_product_code: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },
      supplier_product_name: {
        type: Sequelize.STRING(180),
        allowNull: true,
      },
      is_available: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      minimum_order_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true,
      },
      indicative_unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
      },
      currency_code: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'LKR',
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_product_availability', {
      fields: ['supplier_organization_id', 'product_id'],
      unique: true,
      name: 'uq_supplier_product_availability',
    });

    // 6. Supplier Product Availability History
    await queryInterface.createTable(
      'supplier_product_availability_history',
      {
        id,
        availability_id: {
          type: BIGINT,
          allowNull: false,
          references: {
            model: 'supplier_product_availability',
            key: 'id',
          },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        changed_by_supplier_user_id: {
          type: BIGINT,
          allowNull: true,
          references: {
            model: 'supplier_users',
            key: 'id',
          },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        previous_available: {
          type: Sequelize.BOOLEAN,
          allowNull: true,
        },
        new_available: {
          type: Sequelize.BOOLEAN,
          allowNull: true,
        },
        previous_moq: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        new_moq: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        previous_unit_price: {
          type: Sequelize.DECIMAL(15, 2),
          allowNull: true,
        },
        new_unit_price: {
          type: Sequelize.DECIMAL(15, 2),
          allowNull: true,
        },
        change_reason: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        changed_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        ...timestamps,
      },
      options
    );

    await queryInterface.addIndex(
      'supplier_product_availability_history',
      {
        fields: ['availability_id', 'changed_at'],
        name: 'idx_availability_history',
      }
    );
  },

  async down(queryInterface) {
    const tables = [
      'supplier_product_availability_history',
      'supplier_product_availability',
      'products',
      'product_units',
      'brands',
      'product_categories',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
