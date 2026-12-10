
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

    // 1. RFQs
    await queryInterface.createTable('rfqs', {
      id,
      purchasing_cycle_id: fk('purchasing_cycles'),
      consolidation_run_id: fk('consolidation_runs'),
      rfq_number: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      title: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      quotation_deadline: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      created_by: fk('users'),
      issued_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 2. RFQ Items
    await queryInterface.createTable('rfq_items', {
      id,
      rfq_id: fk('rfqs'),
      consolidation_item_id: fk('consolidation_items'),
      product_id: fk('products'),
      requested_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      unit_id: fk('product_units'),
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('rfq_items', {
      fields: ['rfq_id', 'product_id'],
      unique: true,
      name: 'uq_rfq_product',
    });

    // 3. RFQ Supplier Invitations
    await queryInterface.createTable('rfq_supplier_invitations', {
      id,
      rfq_id: fk('rfqs'),
      supplier_organization_id: fk('supplier_organizations'),
      invited_by: fk('users'),
      invited_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      response_deadline: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'INVITED',
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('rfq_supplier_invitations', {
      fields: ['rfq_id', 'supplier_organization_id'],
      unique: true,
      name: 'uq_rfq_supplier_invitation',
    });

    // 4. Supplier Quotations
    await queryInterface.createTable('supplier_quotations', {
      id,
      invitation_id: fk('rfq_supplier_invitations'),
      quotation_number: {
        type: Sequelize.STRING(60),
        allowNull: true,
      },
      revision_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 1,
      },
      is_current: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      submitted_by: fk('supplier_users'),
      submitted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      valid_until: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      revision_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_quotations', {
      fields: ['invitation_id', 'revision_number'],
      unique: true,
      name: 'uq_supplier_quotation_revision',
    });

    await queryInterface.addIndex('supplier_quotations', {
      fields: ['invitation_id', 'is_current'],
      name: 'idx_supplier_quotation_current',
    });

    // 5. Supplier Quotation Items
    await queryInterface.createTable('supplier_quotation_items', {
      id,
      quotation_id: fk('supplier_quotations'),
      rfq_item_id: fk('rfq_items'),
      offered_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      currency_code: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'LKR',
      },
      estimated_delivery_days: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_quotation_items', {
      fields: ['quotation_id', 'rfq_item_id'],
      unique: true,
      name: 'uq_quotation_rfq_item',
    });

    // 6. Quotation Decisions
    await queryInterface.createTable('quotation_decisions', {
      id,
      rfq_id: fk('rfqs'),
      selected_quotation_id: fk('supplier_quotations', true),
      decision_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      is_current: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      decision_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      justification: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      decided_by: fk('users'),
      decided_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('quotation_decisions', {
      fields: ['rfq_id', 'decision_number'],
      unique: true,
      name: 'uq_quotation_decision_number',
    });

    await queryInterface.addIndex('quotation_decisions', {
      fields: ['rfq_id', 'is_current'],
      name: 'idx_quotation_decision_current',
    });

    // 7. Purchase Orders
    await queryInterface.createTable('purchase_orders', {
      id,
      rfq_id: fk('rfqs'),
      supplier_organization_id: fk('supplier_organizations'),
      replacement_for_po_id: fk('purchase_orders', true),
      po_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      po_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      expected_delivery_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      issued_by: fk('users'),
      issued_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      total_goods_value: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_orders', {
      fields: ['rfq_id'],
      name: 'idx_purchase_orders_rfq',
    });

    // 8. Purchase Order Items
    await queryInterface.createTable('purchase_order_items', {
      id,
      purchase_order_id: fk('purchase_orders'),
      rfq_item_id: fk('rfq_items'),
      product_id: fk('products'),
      unit_id: fk('product_units'),
      ordered_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      line_total: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_order_items', {
      fields: ['purchase_order_id', 'rfq_item_id'],
      unique: true,
      name: 'uq_po_rfq_item',
    });

    // 9. Purchase Order Allocations
    await queryInterface.createTable('purchase_order_allocations', {
      id,
      po_item_id: fk('purchase_order_items'),
      consolidation_allocation_id: fk('consolidation_allocations'),
      shop_id: fk('shops'),
      allocated_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocated_goods_value: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_order_allocations', {
      fields: ['po_item_id', 'consolidation_allocation_id'],
      unique: true,
      name: 'uq_po_allocation_source',
    });

    // 10. Purchase Order Revisions
    await queryInterface.createTable('purchase_order_revisions', {
      id,
      purchase_order_id: fk('purchase_orders'),
      revision_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      revision_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      revision_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      created_by: fk('users'),
      approved_by: fk('users', true),
      approved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      issued_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('purchase_order_revisions', {
      fields: ['purchase_order_id', 'revision_number'],
      unique: true,
      name: 'uq_po_revision_number',
    });

    // 11. Purchase Order Revision Items
    await queryInterface.createTable('purchase_order_revision_items', {
      id,
      revision_id: fk('purchase_order_revisions'),
      po_item_id: fk('purchase_order_items', true),
      product_id: fk('products'),
      previous_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true,
      },
      revised_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false,
      },
      previous_unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
      },
      revised_unit_price: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      line_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 12. Purchase Order Revision Allocations
    await queryInterface.createTable(
      'purchase_order_revision_allocations',
      {
        id,
        revision_item_id: fk('purchase_order_revision_items'),
        po_allocation_id: fk('purchase_order_allocations', true),
        shop_id: fk('shops'),
        previous_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        revised_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: false,
        },
        adjustment_reason: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        ...timestamps,
      },
      options
    );

    // 13. Purchase Order Amendment Requests
    await queryInterface.createTable(
      'purchase_order_amendment_requests',
      {
        id,
        purchase_order_id: fk('purchase_orders'),
        requested_by: fk('users'),
        request_number: {
          type: Sequelize.STRING(50),
          allowNull: false,
          unique: true,
        },
        amendment_reason: {
          type: Sequelize.TEXT,
          allowNull: false,
        },
        status: {
          type: Sequelize.STRING(30),
          allowNull: false,
          defaultValue: 'SUBMITTED',
        },
        reviewed_by: fk('users', true),
        reviewed_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        review_remarks: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        ...timestamps,
      },
      options
    );

    // 14. Purchase Order Amendment Request Items
    await queryInterface.createTable(
      'purchase_order_amendment_request_items',
      {
        id,
        amendment_request_id: fk('purchase_order_amendment_requests'),
        po_item_id: fk('purchase_order_items', true),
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
        previous_unit_price: {
          type: Sequelize.DECIMAL(15, 2),
          allowNull: true,
        },
        requested_unit_price: {
          type: Sequelize.DECIMAL(15, 2),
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

    // 15. Purchase Order Amendment Request Allocations
    await queryInterface.createTable(
      'purchase_order_amendment_request_allocations',
      {
        id,
        amendment_request_item_id: fk(
          'purchase_order_amendment_request_items'
        ),
        po_allocation_id: fk('purchase_order_allocations', true),
        shop_id: fk('shops'),
        previous_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        requested_quantity: {
          type: Sequelize.DECIMAL(12, 3),
          allowNull: true,
        },
        adjustment_reason: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        ...timestamps,
      },
      options
    );

    // 16. Shop Exclusion Decisions
    await queryInterface.createTable('shop_exclusion_decisions', {
      id,
      purchase_order_id: fk('purchase_orders'),
      shop_id: fk('shops'),
      purchase_request_id: fk('purchase_requests'),
      decision_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      exclusion_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      purchasing_decision: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      purchasing_decided_by: fk('users'),
      purchasing_decided_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      finance_decision: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      finance_decided_by: fk('users', true),
      finance_decided_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_exclusion_decisions', {
      fields: ['purchase_order_id', 'shop_id', 'decision_number'],
      unique: true,
      name: 'uq_shop_exclusion_decision',
    });

    // 17. Purchase Order Supplier Responses
    await queryInterface.createTable(
      'purchase_order_supplier_responses',
      {
        id,
        purchase_order_id: fk('purchase_orders'),
        purchase_order_revision_id: fk('purchase_order_revisions', true),
        supplier_user_id: fk('supplier_users'),
        response_type: {
          type: Sequelize.STRING(40),
          allowNull: false,
        },
        response_status: {
          type: Sequelize.STRING(30),
          allowNull: false,
        },
        response_remarks: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        responded_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        ...timestamps,
      },
      options
    );

    // Add current revision pointer after revision table exists.
    await queryInterface.addColumn('purchase_orders', 'current_revision_id', {
      type: BIGINT,
      allowNull: true,
    });

    await queryInterface.addConstraint('purchase_orders', {
      fields: ['current_revision_id'],
      type: 'foreign key',
      name: 'fk_purchase_orders_current_revision',
      references: {
        table: 'purchase_order_revisions',
        field: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeConstraint(
      'purchase_orders',
      'fk_purchase_orders_current_revision'
    );

    await queryInterface.removeColumn(
      'purchase_orders',
      'current_revision_id'
    );

    const tables = [
      'purchase_order_supplier_responses',
      'shop_exclusion_decisions',
      'purchase_order_amendment_request_allocations',
      'purchase_order_amendment_request_items',
      'purchase_order_amendment_requests',
      'purchase_order_revision_allocations',
      'purchase_order_revision_items',
      'purchase_order_revisions',
      'purchase_order_allocations',
      'purchase_order_items',
      'purchase_orders',
      'quotation_decisions',
      'supplier_quotation_items',
      'supplier_quotations',
      'rfq_supplier_invitations',
      'rfq_items',
      'rfqs',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
