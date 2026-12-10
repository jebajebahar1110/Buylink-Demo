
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

    // 1. Delivery Schedules
    await queryInterface.createTable('delivery_schedules', {
      id,
      purchase_order_id: fk('purchase_orders'),
      supplier_organization_id: fk('supplier_organizations'),
      schedule_number: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      planned_start_date: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      planned_end_date: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PROPOSED',
      },
      submitted_by_supplier_user_id: fk('supplier_users'),
      confirmed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 2. Delivery Schedule Revisions
    await queryInterface.createTable('delivery_schedule_revisions', {
      id,
      delivery_schedule_id: fk('delivery_schedules'),
      revision_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      revised_start_date: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      revised_end_date: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      revision_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      revised_by_supplier_user_id: fk('supplier_users'),
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PROPOSED',
      },
      reviewed_by: fk('users', true),
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('delivery_schedule_revisions', {
      fields: ['delivery_schedule_id', 'revision_number'],
      unique: true,
      name: 'uq_delivery_schedule_revision',
    });

    // 3. Delivery Batches
    await queryInterface.createTable('delivery_batches', {
      id,
      delivery_schedule_id: fk('delivery_schedules'),
      batch_number: {
        type: Sequelize.TINYINT.UNSIGNED,
        allowNull: false,
      },
      delivery_reference: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },
      dispatched_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      arrived_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PLANNED',
      },
      delivery_notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      recorded_by_supplier_user_id: fk('supplier_users'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('delivery_batches', {
      fields: ['delivery_schedule_id', 'batch_number'],
      unique: true,
      name: 'uq_delivery_schedule_batch',
    });

    // 4. Delivery Batch Items
    await queryInterface.createTable('delivery_batch_items', {
      id,
      delivery_batch_id: fk('delivery_batches'),
      po_allocation_id: fk('purchase_order_allocations'),
      quantity_dispatched: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_delivered: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true,
      },
      batch_item_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DISPATCHED',
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('delivery_batch_items', {
      fields: ['delivery_batch_id', 'po_allocation_id'],
      unique: true,
      name: 'uq_delivery_batch_allocation',
    });

    // 5. Shop Receipts
    await queryInterface.createTable('shop_receipts', {
      id,
      delivery_batch_id: fk('delivery_batches'),
      shop_id: fk('shops'),
      received_by: fk('users'),

      receipt_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },

      // FK is added after delivery_receiver_authorizations is created.
      receiver_authorization_id: {
        type: BIGINT,
        allowNull: true,
      },

      received_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      receipt_status: {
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

    // 6. Shop Receipt Items
    await queryInterface.createTable('shop_receipt_items', {
      id,
      shop_receipt_id: fk('shop_receipts'),
      delivery_batch_item_id: fk('delivery_batch_items'),
      po_allocation_id: fk('purchase_order_allocations'),
      quantity_expected: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_delivered: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_accepted: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_rejected: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_damaged: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_missing: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      discrepancy_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_receipt_items', {
      fields: ['shop_receipt_id', 'delivery_batch_item_id'],
      unique: true,
      name: 'uq_receipt_batch_item',
    });

    // 7. Receipt Corrections
    await queryInterface.createTable('receipt_corrections', {
      id,
      shop_receipt_item_id: fk('shop_receipt_items'),
      correction_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      previous_accepted_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      corrected_accepted_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      previous_rejected_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      corrected_rejected_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      correction_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      corrected_by: fk('users'),
      verified_by: fk('users', true),
      corrected_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('receipt_corrections', {
      fields: ['shop_receipt_item_id', 'correction_number'],
      unique: true,
      name: 'uq_receipt_correction_number',
    });

    // 8. Delivery Discrepancies
    await queryInterface.createTable('delivery_discrepancies', {
      id,
      shop_receipt_item_id: fk('shop_receipt_items'),
      discrepancy_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      reported_by: fk('users'),
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      reported_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'OPEN',
      },
      ...timestamps,
    }, options);

    // 9. Discrepancy Resolutions
    await queryInterface.createTable('discrepancy_resolutions', {
      id,
      discrepancy_id: fk('delivery_discrepancies'),
      resolution_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      resolution_description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      operational_decision: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      finance_decision: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      resolved_by: fk('users'),
      resolved_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 10. Delivery Exceptions
    await queryInterface.createTable('delivery_exceptions', {
      id,
      delivery_batch_id: fk('delivery_batches'),
      po_allocation_id: fk('purchase_order_allocations'),
      exception_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      expected_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      actual_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'OPEN',
      },
      reported_by: fk('users'),
      resolved_by: fk('users', true),
      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 11. Delivery Receiver Authorizations
    await queryInterface.createTable('delivery_receiver_authorizations', {
      id,
      shop_id: fk('shops'),
      authorized_receiver_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      authorized_receiver_phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      authorization_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      authorized_by: fk('users'),
      valid_from: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      valid_until: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    // Add receiver authorization FK after its table exists.
    await queryInterface.addConstraint('shop_receipts', {
      fields: ['receiver_authorization_id'],
      type: 'foreign key',
      name: 'fk_shop_receipts_receiver_authorization',
      references: {
        table: 'delivery_receiver_authorizations',
        field: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
  },

  async down(queryInterface) {
    const tables = [
      'delivery_exceptions',
      'discrepancy_resolutions',
      'delivery_discrepancies',
      'receipt_corrections',
      'shop_receipt_items',
      'shop_receipts',
      'delivery_receiver_authorizations',
      'delivery_batch_items',
      'delivery_batches',
      'delivery_schedule_revisions',
      'delivery_schedules',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
