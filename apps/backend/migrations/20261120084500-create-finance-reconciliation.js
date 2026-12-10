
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

    const money = {
      type: Sequelize.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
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

    // 1. Shop Advances
    await queryInterface.createTable('shop_advances', {
      id,
      po_allocation_id: fk('purchase_order_allocations'),
      shop_id: fk('shops'),
      purchase_order_id: fk('purchase_orders'),
      eligible_goods_value: money,
      advance_percentage: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 30.00,
      },
      required_advance_amount: money,
      verified_paid_amount: money,
      outstanding_advance_amount: money,
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      calculated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_advances', {
      fields: ['po_allocation_id'],
      unique: true,
      name: 'uq_shop_advance_allocation',
    });

    // 2. Shop Advance History
    await queryInterface.createTable('shop_advance_history', {
      id,
      shop_advance_id: fk('shop_advances'),
      calculation_version: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      previous_required_amount: money,
      revised_required_amount: money,
      previous_percentage: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: true,
      },
      revised_percentage: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: true,
      },
      change_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      changed_by: fk('users'),
      changed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_advance_history', {
      fields: ['shop_advance_id', 'calculation_version'],
      unique: true,
      name: 'uq_shop_advance_history_version',
    });

    // 3. Shop PO Liabilities
    await queryInterface.createTable('shop_po_liabilities', {
      id,
      shop_id: fk('shops'),
      purchase_order_id: fk('purchase_orders'),
      allocated_goods_value: money,
      allocated_transport_amount: money,
      other_charges: money,
      total_liability: money,
      verified_advance_amount: money,
      total_paid_amount: money,
      outstanding_amount: money,
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'OPEN',
      },
      last_calculated_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_po_liabilities', {
      fields: ['shop_id', 'purchase_order_id'],
      unique: true,
      name: 'uq_shop_po_liability',
    });

    // 4. Shop Payment Transactions
    await queryInterface.createTable('shop_payment_transactions', {
      id,
      shop_id: fk('shops'),
      transaction_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      payment_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      payment_method: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      payment_reference: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      payment_date: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      verification_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      verified_by: fk('users', true),
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      recorded_by: fk('users'),
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 5. Shop Payment Allocations
    await queryInterface.createTable('shop_payment_allocations', {
      id,
      shop_payment_transaction_id: fk('shop_payment_transactions'),
      shop_po_liability_id: fk('shop_po_liabilities'),
      allocation_purpose: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'GENERAL_LIABILITY',
      },
      allocated_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_date: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      allocated_by: fk('users'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_payment_allocations', {
      fields: ['shop_payment_transaction_id'],
      name: 'idx_shop_payment_allocation_transaction',
    });

    await queryInterface.addIndex('shop_payment_allocations', {
      fields: ['shop_po_liability_id'],
      name: 'idx_shop_payment_allocation_liability',
    });

    // 6. Shop Payment Allocation Reversals
    await queryInterface.createTable('shop_payment_allocation_reversals', {
      id,
      shop_payment_allocation_id: fk('shop_payment_allocations'),
      reversal_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      reversal_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      reversed_by: fk('users'),
      reversed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 7. Shop Credits
    await queryInterface.createTable('shop_credits', {
      id,
      shop_id: fk('shops'),
      credit_reference: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      original_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      available_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      credit_source: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      source_reference_id: {
        type: BIGINT,
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'AVAILABLE',
      },
      issued_at: {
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

    // 8. Shop Account Transactions
    await queryInterface.createTable('shop_account_transactions', {
      id,
      shop_id: fk('shops'),
      shop_credit_id: fk('shop_credits', true),
      shop_payment_transaction_id: fk('shop_payment_transactions', true),
      shop_po_liability_id: fk('shop_po_liabilities', true),
      transaction_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      direction: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },
      amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      balance_after: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
      },
      transfer_reference: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      transaction_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      recorded_by: fk('users'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('shop_account_transactions', {
      fields: ['shop_id', 'transaction_at'],
      name: 'idx_shop_account_shop_date',
    });

    await queryInterface.addIndex('shop_account_transactions', {
      fields: ['transfer_reference'],
      name: 'idx_shop_account_transfer_reference',
    });

    // 9. Supplier Invoices
    await queryInterface.createTable('supplier_invoices', {
      id,
      supplier_organization_id: fk('supplier_organizations'),
      purchase_order_id: fk('purchase_orders'),
      invoice_number: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      supersedes_invoice_id: fk('supplier_invoices', true),
      invoice_date: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      submitted_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      invoice_subtotal: money,
      additional_charges: money,
      invoice_total: money,
      verified_total: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
      },
      invoice_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      is_current: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      submitted_by_supplier_user_id: fk('supplier_users'),
      verified_by: fk('users', true),
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_invoices', {
      fields: ['supplier_organization_id', 'invoice_number'],
      unique: true,
      name: 'uq_supplier_invoice_number',
    });

    await queryInterface.addIndex('supplier_invoices', {
      fields: ['purchase_order_id'],
      name: 'idx_supplier_invoice_po',
    });

    // 10. Supplier Invoice Items
    await queryInterface.createTable('supplier_invoice_items', {
      id,
      supplier_invoice_id: fk('supplier_invoices'),
      purchase_order_item_id: fk('purchase_order_items'),
      invoiced_quantity: {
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
      verified_quantity: {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true,
      },
      verified_line_total: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 11. Supplier Invoice Corrections
    await queryInterface.createTable('supplier_invoice_corrections', {
      id,
      supplier_invoice_id: fk('supplier_invoices'),
      correction_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      correction_type: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      previous_invoice_total: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      corrected_invoice_total: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      correction_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      corrected_by: fk('users'),
      finance_verified_by: fk('users', true),
      finance_verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      corrected_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_invoice_corrections', {
      fields: ['supplier_invoice_id', 'correction_number'],
      unique: true,
      name: 'uq_supplier_invoice_correction',
    });

    // 12. Supplier Payment Transactions
    await queryInterface.createTable('supplier_payment_transactions', {
      id,
      supplier_organization_id: fk('supplier_organizations'),
      payment_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      payment_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      payment_method: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      payment_reference: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      payment_date: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      payment_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      recorded_by: fk('users'),
      verified_by: fk('users', true),
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 13. Supplier Payment Allocations
    await queryInterface.createTable('supplier_payment_allocations', {
      id,
      supplier_payment_transaction_id: fk('supplier_payment_transactions'),
      supplier_invoice_id: fk('supplier_invoices'),
      allocated_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_date: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      allocated_by: fk('users'),
      ...timestamps,
    }, options);

    await queryInterface.addIndex('supplier_payment_allocations', {
      fields: ['supplier_payment_transaction_id'],
      name: 'idx_supplier_payment_allocation_transaction',
    });

    await queryInterface.addIndex('supplier_payment_allocations', {
      fields: ['supplier_invoice_id'],
      name: 'idx_supplier_payment_allocation_invoice',
    });

    // 14. Supplier Payment Allocation Reversals
    await queryInterface.createTable('supplier_payment_allocation_reversals', {
      id,
      supplier_payment_allocation_id: fk('supplier_payment_allocations'),
      reversal_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      reversal_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      reversed_by: fk('users'),
      reversed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    // 15. PO Financial Reconciliations
    await queryInterface.createTable('po_financial_reconciliations', {
      id,
      purchase_order_id: fk('purchase_orders'),
      supplier_organization_id: fk('supplier_organizations'),
      supplier_invoice_id: fk('supplier_invoices', true),
      reconciliation_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      verified_invoice_total: money,
      approved_credits: money,
      approved_debits: money,
      final_payable_amount: money,
      verified_advance_amount: money,
      verified_payment_amount: money,
      outstanding_amount: money,
      reconciliation_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      unresolved_discrepancy_count: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      reconciled_by: fk('users', true),
      reconciled_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('po_financial_reconciliations', {
      fields: ['purchase_order_id', 'reconciliation_number'],
      unique: true,
      name: 'uq_po_financial_reconciliation',
    });

    // 16. Transport Charges
    await queryInterface.createTable('transport_charges', {
      id,
      purchase_order_id: fk('purchase_orders'),
      charge_reference: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      total_transport_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_basis: {
        type: Sequelize.STRING(40),
        allowNull: false,
        defaultValue: 'ACCEPTED_GOODS_VALUE',
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      calculated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      calculated_by: fk('users'),
      remarks: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ...timestamps,
    }, options);

    // 17. Transport Charge Allocations
    await queryInterface.createTable('transport_charge_allocations', {
      id,
      transport_charge_id: fk('transport_charges'),
      po_allocation_id: fk('purchase_order_allocations'),
      accepted_goods_value: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_percentage: {
        type: Sequelize.DECIMAL(7, 4),
        allowNull: false,
      },
      allocated_transport_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_version: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 1,
      },
      is_rounding_residual: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('transport_charge_allocations', {
      fields: ['transport_charge_id', 'po_allocation_id', 'allocation_version'],
      unique: true,
      name: 'uq_transport_allocation_version',
    });

    // 18. Transport Charge Allocation History
    await queryInterface.createTable('transport_charge_allocation_history', {
      id,
      transport_charge_allocation_id: fk('transport_charge_allocations'),
      history_version: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },
      previous_accepted_goods_value: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      revised_accepted_goods_value: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      previous_allocated_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      revised_allocated_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false,
      },
      adjustment_reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      adjusted_by: fk('users'),
      adjusted_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    }, options);

    await queryInterface.addIndex('transport_charge_allocation_history', {
      fields: ['transport_charge_allocation_id', 'history_version'],
      unique: true,
      name: 'uq_transport_allocation_history_version',
    });
  },

  async down(queryInterface) {
    const tables = [
      'transport_charge_allocation_history',
      'transport_charge_allocations',
      'transport_charges',
      'po_financial_reconciliations',
      'supplier_payment_allocation_reversals',
      'supplier_payment_allocations',
      'supplier_payment_transactions',
      'supplier_invoice_corrections',
      'supplier_invoice_items',
      'supplier_invoices',
      'shop_account_transactions',
      'shop_credits',
      'shop_payment_allocation_reversals',
      'shop_payment_allocations',
      'shop_payment_transactions',
      'shop_po_liabilities',
      'shop_advance_history',
      'shop_advances',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
