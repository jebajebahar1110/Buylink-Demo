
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

    // 1. Purchasing Cycles
    await queryInterface.createTable('purchasing_cycles', {
      id,
      area_id: fk('areas'),
      cycle_code: {
        type: Sequelize.STRING(40),
        allowNull: false,
        unique: true,
      },
      cycle_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      request_open_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      request_close_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      created_by: fk('users'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchasing_cycles', {
      fields: ['area_id', 'status'],
      name: 'idx_purchasing_cycles_area_status',
    });

    // 2. Purchase Requests
    await queryInterface.createTable('purchase_requests', {
      id,
      purchasing_cycle_id: fk('purchasing_cycles'),
      shop_id: fk('shops'),
      submitted_by: fk('users'),
      submitted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      reviewed_by: fk('users', true),
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      locked_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_requests', {
      fields: ['purchasing_cycle_id', 'shop_id'],
      unique: true,
      name: 'uq_purchase_request_cycle_shop',
    });

    // 3. Purchase Request Items
    await queryInterface.createTable('purchase_request_items', {
      id,
      purchase_request_id: fk('purchase_requests'),
      product_id: fk('products'),
      requested_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      approved_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true,
      },
      item_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_request_items', {
      fields: ['purchase_request_id', 'product_id'],
      unique: true,
      name: 'uq_purchase_request_product',
    });

    // 4. Purchase Request Change Requests
    await queryInterface.createTable('purchase_request_change_requests', {
      id,
      purchase_request_id: fk('purchase_requests'),
      requested_by: fk('users'),
      reviewed_by: fk('users', true),
      change_reason: {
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
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      review_remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 5. Purchase Request Change Request Items
    await queryInterface.createTable(
      'purchase_request_change_request_items',
      {
        id,
        change_request_id: fk('purchase_request_change_requests'),
        request_item_id: fk('purchase_request_items', true),
        product_id: fk('products'),
        action_type: {
          type: Sequelize.STRING(20),
          allowNull: false,
        },
        previous_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        requested_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        remarks: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        ...timestamps,
      },
      options
    );

    await queryInterface.addIndex(
      'purchase_request_change_request_items',
      {
        fields: ['change_request_id'],
        name: 'idx_change_request_items_parent',
      }
    );

    // 6. Purchase Request History
    await queryInterface.createTable('purchase_request_history', {
      id,
      purchase_request_id: fk('purchase_requests'),
      changed_by: fk('users'),
      action_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      previous_status: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      new_status: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      change_summary: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      snapshot_data: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      changed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_request_history', {
      fields: ['purchase_request_id', 'changed_at'],
      name: 'idx_purchase_request_history',
    });

    // 7. Consolidation Runs
    await queryInterface.createTable('consolidation_runs', {
      id,
      purchasing_cycle_id: fk('purchasing_cycles'),
      run_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      initiated_by: fk('users'),
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'IN_PROGRESS',
      },
      total_products: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      completed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('consolidation_runs', {
      fields: ['purchasing_cycle_id', 'run_number'],
      unique: true,
      name: 'uq_consolidation_cycle_run',
    });

    // 8. Consolidation Items
    await queryInterface.createTable('consolidation_items', {
      id,
      consolidation_run_id: fk('consolidation_runs'),
      product_id: fk('products'),
      total_requested_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      eligible_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      rejected_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('consolidation_items', {
      fields: ['consolidation_run_id', 'product_id'],
      unique: true,
      name: 'uq_consolidation_run_product',
    });

    // 9. Consolidation Allocations
    await queryInterface.createTable('consolidation_allocations', {
      id,
      consolidation_item_id: fk('consolidation_items'),
      purchase_request_item_id: fk('purchase_request_items'),
      shop_id: fk('shops'),
      requested_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      eligible_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      rejected_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      allocation_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ELIGIBLE',
      },
      rejection_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('consolidation_allocations', {
      fields: ['consolidation_item_id', 'purchase_request_item_id'],
      unique: true,
      name: 'uq_consolidation_source_allocation',
    });

    // 10. MOQ Evaluations
    await queryInterface.createTable('moq_evaluations', {
      id,
      consolidation_item_id: fk('consolidation_items'),
      availability_id: fk('supplier_product_availability'),
      evaluation_version: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 1,
      },
      evaluated_demand_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      applicable_moq: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      evaluation_result: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      evaluated_by: fk('users'),
      evaluated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('moq_evaluations', {
      fields: [
        'consolidation_item_id',
        'availability_id',
        'evaluation_version',
      ],
      unique: true,
      name: 'uq_moq_evaluation_version',
    });
  },

  async down(queryInterface) {
    const tables = [
      'moq_evaluations',
      'consolidation_allocations',
      'consolidation_items',
      'consolidation_runs',
      'purchase_request_history',
      'purchase_request_change_request_items',
      'purchase_request_change_requests',
      'purchase_request_items',
      'purchase_requests',
      'purchasing_cycles',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
