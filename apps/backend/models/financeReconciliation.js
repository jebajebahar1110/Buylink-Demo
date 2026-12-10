
'use strict';

/**
 * BuyLink - Module 6: Finance & Reconciliation
 *
 * Based on migration:
 * 20261120084500-create-finance-reconciliation.js
 *
 * 18 tables.
 */

module.exports = (sequelize, DataTypes) => {
  const common = {
    freezeTableName: true,
    timestamps: false,
  };

  const id = {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  };

  const fk = (allowNull = false) => ({
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull,
  });

  const money = () => ({
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
  });

  const timestamps = {
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  };

  // 1. Shop Advances
  const ShopAdvances = sequelize.define('ShopAdvances', {
    id,
    po_allocation_id: fk(),
    shop_id: fk(),
    purchase_order_id: fk(),
    eligible_goods_value: money(),
    advance_percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 30.00,
    },
    required_advance_amount: money(),
    verified_paid_amount: money(),
    outstanding_advance_amount: money(),
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    calculated_at: { type: DataTypes.DATE, allowNull: false },
    ...timestamps,
  }, { ...common, tableName: 'shop_advances', indexes: [{ name: 'uq_shop_advance_allocation', unique: true, fields: ['po_allocation_id'] }] });

  // 2. Shop Advance History
  const ShopAdvanceHistory = sequelize.define('ShopAdvanceHistory', {
    id,
    shop_advance_id: fk(),
    calculation_version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    previous_required_amount: money(),
    revised_required_amount: money(),
    previous_percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
    },
    revised_percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
    },
    change_reason: { type: DataTypes.TEXT, allowNull: false },
    changed_by: fk(),
    changed_at: { type: DataTypes.DATE, allowNull: false },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_advance_history',
    indexes: [{
      unique: true,
      name: 'uq_shop_advance_history_version',
      fields: ['shop_advance_id', 'calculation_version'],
    }],
  });

  // 2b. Shop Advance Payments
  const ShopAdvancePayments = sequelize.define('ShopAdvancePayments', {
    id,
    shop_advance_id: fk(),
    shop_id: fk(),
    payment_reference_number: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
    },
    payment_method: { type: DataTypes.STRING(30), allowNull: false },
    evidence_reference: { type: DataTypes.STRING(120), allowNull: false },
    evidence_notes: { type: DataTypes.TEXT, allowNull: true },
    payment_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    payment_date: { type: DataTypes.DATE, allowNull: false },
    verification_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    escalation_notified_at: { type: DataTypes.DATE, allowNull: true },
    submitted_by: fk(),
    verified_by: fk(true),
    verified_at: { type: DataTypes.DATE, allowNull: true },
    verification_remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_advance_payments',
    indexes: [
      { name: 'idx_shop_advance_payments_advance', fields: ['shop_advance_id'] },
      { name: 'idx_shop_advance_payments_sla', fields: ['verification_status', 'created_at'] },
    ],
  });

  // 2c. Shop Advance Excess Requests
  const ShopAdvanceExcessRequests = sequelize.define('ShopAdvanceExcessRequests', {
    id,
    shop_advance_id: fk(),
    shop_id: fk(),
    resolution_type: { type: DataTypes.STRING(30), allowNull: false },
    excess_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'REQUESTED' },
    shop_credit_id: fk(true),
    target_purchase_order_id: fk(true),
    target_po_liability_id: fk(true),
    requested_by: fk(),
    approved_by: fk(true),
    approved_at: { type: DataTypes.DATE, allowNull: true },
    approval_remarks: { type: DataTypes.TEXT, allowNull: true },
    committee_recommendation: { type: DataTypes.STRING(30), allowNull: true },
    committee_comment: { type: DataTypes.TEXT, allowNull: true },
    committee_reviewed_by: fk(true),
    committee_reviewed_at: { type: DataTypes.DATE, allowNull: true },
    idempotency_key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_advance_excess_requests',
    indexes: [
      { name: 'idx_excess_req_advance_status', fields: ['shop_advance_id', 'status'] },
      { name: 'idx_excess_req_shop_status', fields: ['shop_id', 'status'] },
    ],
  });

  // 2d. Shop Advance Refunds
  const ShopAdvanceRefunds = sequelize.define('ShopAdvanceRefunds', {
    id,
    excess_request_id: { ...fk(), unique: true },
    shop_advance_id: fk(),
    shop_id: fk(),
    refund_method: { type: DataTypes.STRING(30), allowNull: false },
    refund_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    refund_reference_number: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    proof_reference: { type: DataTypes.STRING(120), allowNull: false },
    recipient_name: { type: DataTypes.STRING(120), allowNull: true },
    recipient_identification: { type: DataTypes.STRING(120), allowNull: true },
    refund_date: { type: DataTypes.DATE, allowNull: false },
    proof_notes: { type: DataTypes.TEXT, allowNull: true },
    executed_by: fk(),
    executed_at: { type: DataTypes.DATE, allowNull: false },
    verified_by: fk(true),
    verified_at: { type: DataTypes.DATE, allowNull: true },
    verification_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING_VERIFICATION' },
    verification_remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_advance_refunds',
    indexes: [
      { name: 'idx_advance_refund_status_exec', fields: ['verification_status', 'executed_at'] },
    ],
  });

  // 3. Shop PO Liabilities
  const ShopPOLiabilities = sequelize.define('ShopPOLiabilities', {
    id,
    shop_id: fk(),
    purchase_order_id: fk(),
    allocated_goods_value: money(),
    allocated_transport_amount: money(),
    other_charges: money(),
    total_liability: money(),
    verified_advance_amount: money(),
    total_paid_amount: money(),
    outstanding_amount: money(),
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'OPEN',
    },
    last_calculated_at: { type: DataTypes.DATE, allowNull: true },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_po_liabilities',
    indexes: [{
      unique: true,
      name: 'uq_shop_po_liability',
      fields: ['shop_id', 'purchase_order_id'],
    }],
  });

  // 4. Shop Payment Transactions
  const ShopPaymentTransactions = sequelize.define('ShopPaymentTransactions', {
    id,
    shop_id: fk(),
    transaction_number: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
    },
    payment_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    payment_method: { type: DataTypes.STRING(30), allowNull: false },
    payment_reference: { type: DataTypes.STRING(120), allowNull: true },
    payment_date: { type: DataTypes.DATE, allowNull: false },
    verification_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    verified_by: fk(true),
    verified_at: { type: DataTypes.DATE, allowNull: true },
    recorded_by: fk(),
    remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, { ...common, tableName: 'shop_payment_transactions' });

  // 5. Shop Payment Allocations
  const ShopPaymentAllocations = sequelize.define('ShopPaymentAllocations', {
    id,
    shop_payment_transaction_id: fk(),
    shop_po_liability_id: fk(),
    allocation_purpose: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'GENERAL_LIABILITY',
    },
    allocated_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    allocation_date: { type: DataTypes.DATE, allowNull: false },
    allocated_by: fk(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_payment_allocations',
    indexes: [
      {
        name: 'idx_shop_payment_allocation_transaction',
        fields: ['shop_payment_transaction_id'],
      },
      {
        name: 'idx_shop_payment_allocation_liability',
        fields: ['shop_po_liability_id'],
      },
    ],
  });

  // 6. Shop Payment Allocation Reversals
  const ShopPaymentAllocationReversals = sequelize.define(
    'ShopPaymentAllocationReversals',
    {
      id,
      shop_payment_allocation_id: fk(),
      reversal_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      reversal_reason: { type: DataTypes.TEXT, allowNull: false },
      reversed_by: fk(),
      reversed_at: { type: DataTypes.DATE, allowNull: false },
      ...timestamps,
    },
    { ...common, tableName: 'shop_payment_allocation_reversals' }
  );

  // 7. Shop Credits
  const ShopCredits = sequelize.define('ShopCredits', {
    id,
    shop_id: fk(),
    credit_reference: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
    },
    original_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    available_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    credit_source: { type: DataTypes.STRING(40), allowNull: false },
    source_reference_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'AVAILABLE',
    },
    issued_at: { type: DataTypes.DATE, allowNull: false },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, { ...common, tableName: 'shop_credits' });

  // 8. Shop Account Transactions
  const ShopAccountTransactions = sequelize.define('ShopAccountTransactions', {
    id,
    shop_id: fk(),
    shop_credit_id: fk(true),
    shop_payment_transaction_id: fk(true),
    shop_po_liability_id: fk(true),
    transaction_type: { type: DataTypes.STRING(40), allowNull: false },
    direction: { type: DataTypes.STRING(10), allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    balance_after: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    transfer_reference: { type: DataTypes.STRING(80), allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    transaction_at: { type: DataTypes.DATE, allowNull: false },
    recorded_by: fk(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_account_transactions',
    indexes: [
      {
        name: 'idx_shop_account_shop_date',
        fields: ['shop_id', 'transaction_at'],
      },
      {
        name: 'idx_shop_account_transfer_reference',
        fields: ['transfer_reference'],
      },
    ],
  });

  // 9. Supplier Invoices
  const SupplierInvoices = sequelize.define('SupplierInvoices', {
    id,
    supplier_organization_id: fk(),
    purchase_order_id: fk(),
    invoice_number: { type: DataTypes.STRING(100), allowNull: false },
    supersedes_invoice_id: fk(true),
    invoice_date: { type: DataTypes.DATE, allowNull: false },
    submitted_at: { type: DataTypes.DATE, allowNull: false },
    invoice_subtotal: money(),
    additional_charges: money(),
    invoice_total: money(),
    verified_total: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    supplier_rejection_code: {
      type: DataTypes.STRING(32),
      allowNull: true,
      field: 'supplier_rejection_code',
    },
    invoice_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'SUBMITTED',
    },
    is_current: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    submitted_by_supplier_user_id: fk(),
    verified_by: fk(true),
    verified_at: { type: DataTypes.DATE, allowNull: true },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, {
    ...common,
    tableName: 'supplier_invoices',
    indexes: [
      {
        unique: true,
        name: 'uq_supplier_invoice_number',
        fields: ['supplier_organization_id', 'invoice_number'],
      },
      {
        name: 'idx_supplier_invoice_po',
        fields: ['purchase_order_id'],
      },
    ],
  });

  // 10. Supplier Invoice Items
  const SupplierInvoiceItems = sequelize.define('SupplierInvoiceItems', {
    id,
    supplier_invoice_id: fk(),
    purchase_order_item_id: fk(),
    invoiced_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    line_total: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    verified_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: true,
    },
    verified_line_total: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, { ...common, tableName: 'supplier_invoice_items' });

  // 11. Supplier Invoice Corrections
  const SupplierInvoiceCorrections = sequelize.define(
    'SupplierInvoiceCorrections',
    {
      id,
      supplier_invoice_id: fk(),
      correction_number: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      correction_type: { type: DataTypes.STRING(30), allowNull: false },
      previous_invoice_total: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      corrected_invoice_total: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      correction_reason: { type: DataTypes.TEXT, allowNull: false },
      corrected_by: fk(),
      finance_verified_by: fk(true),
      finance_verified_at: { type: DataTypes.DATE, allowNull: true },
      corrected_at: { type: DataTypes.DATE, allowNull: false },
      ...timestamps,
    },
    {
      ...common,
      tableName: 'supplier_invoice_corrections',
      indexes: [{
        unique: true,
        name: 'uq_supplier_invoice_correction',
        fields: ['supplier_invoice_id', 'correction_number'],
      }],
    }
  );

  // 12. Supplier Payment Transactions
  const SupplierPaymentTransactions = sequelize.define(
    'SupplierPaymentTransactions',
    {
      id,
      supplier_organization_id: fk(),
      payment_number: {
        type: DataTypes.STRING(60),
        allowNull: false,
        unique: true,
      },
      payment_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      payment_method: { type: DataTypes.STRING(30), allowNull: false },
      payment_reference: { type: DataTypes.STRING(120), allowNull: true },
      payment_date: { type: DataTypes.DATE, allowNull: false },
      payment_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      recorded_by: fk(),
      verified_by: fk(true),
      verified_at: { type: DataTypes.DATE, allowNull: true },
      remarks: { type: DataTypes.TEXT, allowNull: true },
      ...timestamps,
    },
    { ...common, tableName: 'supplier_payment_transactions' }
  );

  // 13. Supplier Payment Allocations
  const SupplierPaymentAllocations = sequelize.define(
    'SupplierPaymentAllocations',
    {
      id,
      supplier_payment_transaction_id: fk(),
      supplier_invoice_id: fk(),
      allocated_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_date: { type: DataTypes.DATE, allowNull: false },
      allocated_by: fk(),
      ...timestamps,
    },
    {
      ...common,
      tableName: 'supplier_payment_allocations',
      indexes: [
        {
          name: 'idx_supplier_payment_allocation_transaction',
          fields: ['supplier_payment_transaction_id'],
        },
        {
          name: 'idx_supplier_payment_allocation_invoice',
          fields: ['supplier_invoice_id'],
        },
      ],
    }
  );

  // 14. Supplier Payment Allocation Reversals
  const SupplierPaymentAllocationReversals = sequelize.define(
    'SupplierPaymentAllocationReversals',
    {
      id,
      supplier_payment_allocation_id: fk(),
      reversal_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      reversal_reason: { type: DataTypes.TEXT, allowNull: false },
      reversed_by: fk(),
      reversed_at: { type: DataTypes.DATE, allowNull: false },
      ...timestamps,
    },
    {
      ...common,
      tableName: 'supplier_payment_allocation_reversals',
    }
  );

  // 15. PO Financial Reconciliations
  const POFinancialReconciliations = sequelize.define(
    'POFinancialReconciliations',
    {
      id,
      purchase_order_id: fk(),
      supplier_organization_id: fk(),
      supplier_invoice_id: fk(true),
      reconciliation_number: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      verified_invoice_total: money(),
      approved_credits: money(),
      approved_debits: money(),
      final_payable_amount: money(),
      verified_advance_amount: money(),
      verified_payment_amount: money(),
      outstanding_amount: money(),
      reconciliation_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      unresolved_discrepancy_count: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      reconciled_by: fk(true),
      reconciled_at: { type: DataTypes.DATE, allowNull: true },
      remarks: { type: DataTypes.TEXT, allowNull: true },
      ...timestamps,
    },
    {
      ...common,
      tableName: 'po_financial_reconciliations',
      indexes: [{
        unique: true,
        name: 'uq_po_financial_reconciliation',
        fields: ['purchase_order_id', 'reconciliation_number'],
      }],
    }
  );

  // 16. Transport Charges
  const TransportCharges = sequelize.define('TransportCharges', {
    id,
    purchase_order_id: fk(),
    charge_reference: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
    },
    total_transport_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    allocation_basis: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'ACCEPTED_GOODS_VALUE',
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    calculated_at: { type: DataTypes.DATE, allowNull: false },
    calculated_by: fk(),
    remarks: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps,
  }, { ...common, tableName: 'transport_charges' });

  // 17. Transport Charge Allocations
  const TransportChargeAllocations = sequelize.define(
    'TransportChargeAllocations',
    {
      id,
      transport_charge_id: fk(),
      po_allocation_id: fk(),
      accepted_goods_value: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_percentage: {
        type: DataTypes.DECIMAL(7, 4),
        allowNull: false,
      },
      allocated_transport_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      allocation_version: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 1,
      },
      is_rounding_residual: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      ...timestamps,
    },
    {
      ...common,
      tableName: 'transport_charge_allocations',
      indexes: [{
        unique: true,
        name: 'uq_transport_allocation_version',
        fields: [
          'transport_charge_id',
          'po_allocation_id',
          'allocation_version',
        ],
      }],
    }
  );

  // 18. Transport Charge Allocation History
  const TransportChargeAllocationHistory = sequelize.define(
    'TransportChargeAllocationHistory',
    {
      id,
      transport_charge_allocation_id: fk(),
      history_version: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      previous_accepted_goods_value: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      revised_accepted_goods_value: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      previous_allocated_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      revised_allocated_amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
      },
      adjustment_reason: { type: DataTypes.TEXT, allowNull: false },
      adjusted_by: fk(),
      adjusted_at: { type: DataTypes.DATE, allowNull: false },
      ...timestamps,
    },
    {
      ...common,
      tableName: 'transport_charge_allocation_history',
      indexes: [{
        unique: true,
        name: 'uq_transport_allocation_history_version',
        fields: ['transport_charge_allocation_id', 'history_version'],
      }],
    }
  );

  // Associations
  const {
    Shops,
    Users,
    PurchaseOrders,
    PurchaseOrderAllocations,
    PurchaseOrderItems,
    SupplierOrganizations,
    SupplierUsers,
  } = sequelize.models;

  ShopAdvances.belongsTo(PurchaseOrderAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'po_allocation_id',
  });
  ShopAdvances.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopAdvances.belongsTo(PurchaseOrders, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'purchase_order_id' });
  ShopAdvances.hasMany(ShopAdvanceHistory, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_advance_id',
  });
  ShopAdvances.hasMany(ShopAdvancePayments, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_advance_id',
  });

  ShopAdvancePayments.belongsTo(ShopAdvances, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_advance_id',
  });
  ShopAdvancePayments.belongsTo(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
  });
  ShopAdvancePayments.belongsTo(Users, {
    as: 'SubmittedByUser',
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'submitted_by',
  });
  ShopAdvancePayments.belongsTo(Users, {
    as: 'VerifiedByUser',
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'verified_by',
  });

  ShopAdvanceHistory.belongsTo(ShopAdvances, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_advance_id',
  });
  ShopAdvanceHistory.belongsTo(Users, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'changed_by' });

  ShopAdvances.hasMany(ShopAdvanceExcessRequests, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_advance_id' });
  ShopAdvanceExcessRequests.belongsTo(ShopAdvances, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_advance_id' });
  ShopAdvanceExcessRequests.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopAdvanceExcessRequests.belongsTo(ShopCredits, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_credit_id' });
  ShopAdvanceExcessRequests.belongsTo(PurchaseOrders, { as: 'TargetPurchaseOrder', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'target_purchase_order_id' });
  ShopAdvanceExcessRequests.belongsTo(ShopPOLiabilities, { as: 'TargetPOLiability', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'target_po_liability_id' });
  ShopAdvanceExcessRequests.belongsTo(Users, { as: 'RequestedByUser', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'requested_by' });
  ShopAdvanceExcessRequests.belongsTo(Users, { as: 'ApprovedByUser', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'approved_by' });
  ShopAdvanceExcessRequests.belongsTo(Users, { as: 'CommitteeReviewedByUser', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'committee_reviewed_by' });
  ShopAdvanceExcessRequests.hasOne(ShopAdvanceRefunds, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'excess_request_id' });

  ShopAdvanceRefunds.belongsTo(ShopAdvanceExcessRequests, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'excess_request_id' });
  ShopAdvanceRefunds.belongsTo(ShopAdvances, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_advance_id' });
  ShopAdvanceRefunds.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopAdvanceRefunds.belongsTo(Users, { as: 'ExecutedByUser', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'executed_by' });
  ShopAdvanceRefunds.belongsTo(Users, { as: 'VerifiedByUser', onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'verified_by' });

  ShopPOLiabilities.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopPOLiabilities.belongsTo(PurchaseOrders, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_id',
  });

  ShopPaymentTransactions.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopPaymentTransactions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'verified_by',
    as: 'verifier',
  });
  ShopPaymentTransactions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'recorded_by',
    as: 'recorder',
  });

  ShopPaymentAllocations.belongsTo(ShopPaymentTransactions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_payment_transaction_id',
  });
  ShopPaymentAllocations.belongsTo(ShopPOLiabilities, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_po_liability_id',
  });
  ShopPaymentAllocations.belongsTo(Users, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'allocated_by' });
  ShopPaymentAllocations.hasMany(ShopPaymentAllocationReversals, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_payment_allocation_id',
  });

  ShopPaymentAllocationReversals.belongsTo(ShopPaymentAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_payment_allocation_id',
  });
  ShopPaymentAllocationReversals.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reversed_by',
  });

  ShopCredits.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });

  ShopAccountTransactions.belongsTo(Shops, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'shop_id' });
  ShopAccountTransactions.belongsTo(ShopCredits, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_credit_id',
  });
  ShopAccountTransactions.belongsTo(ShopPaymentTransactions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_payment_transaction_id',
  });
  ShopAccountTransactions.belongsTo(ShopPOLiabilities, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_po_liability_id',
  });
  ShopAccountTransactions.belongsTo(Users, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'recorded_by' });

  SupplierInvoices.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
  });
  SupplierInvoices.belongsTo(PurchaseOrders, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_id',
  });
  SupplierInvoices.belongsTo(SupplierInvoices, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supersedes_invoice_id',
    as: 'supersededInvoice',
  });
  SupplierInvoices.belongsTo(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'submitted_by_supplier_user_id',
  });
  SupplierInvoices.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'verified_by',
    as: 'verifier',
  });
  SupplierInvoices.hasMany(SupplierInvoiceItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });
  SupplierInvoices.hasMany(SupplierInvoiceCorrections, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });

  SupplierInvoiceItems.belongsTo(SupplierInvoices, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });
  SupplierInvoiceItems.belongsTo(PurchaseOrderItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_item_id',
  });

  SupplierInvoiceCorrections.belongsTo(SupplierInvoices, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });
  SupplierInvoiceCorrections.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'corrected_by',
    as: 'corrector',
  });
  SupplierInvoiceCorrections.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'finance_verified_by',
    as: 'financeVerifier',
  });

  SupplierPaymentTransactions.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
  });
  SupplierPaymentTransactions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'recorded_by',
    as: 'recorder',
  });
  SupplierPaymentTransactions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'verified_by',
    as: 'verifier',
  });
  SupplierPaymentTransactions.hasMany(SupplierPaymentAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_payment_transaction_id',
  });

  SupplierPaymentAllocations.belongsTo(SupplierPaymentTransactions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_payment_transaction_id',
  });
  SupplierPaymentAllocations.belongsTo(SupplierInvoices, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });
  SupplierPaymentAllocations.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'allocated_by',
  });
  SupplierPaymentAllocations.hasMany(SupplierPaymentAllocationReversals, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_payment_allocation_id',
  });

  SupplierPaymentAllocationReversals.belongsTo(SupplierPaymentAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_payment_allocation_id',
  });
  SupplierPaymentAllocationReversals.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reversed_by',
  });

  POFinancialReconciliations.belongsTo(PurchaseOrders, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_id',
  });
  POFinancialReconciliations.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
  });
  POFinancialReconciliations.belongsTo(SupplierInvoices, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_invoice_id',
  });
  POFinancialReconciliations.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reconciled_by',
  });

  TransportCharges.belongsTo(PurchaseOrders, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_id',
  });
  TransportCharges.belongsTo(Users, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'calculated_by' });
  TransportCharges.hasMany(TransportChargeAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'transport_charge_id',
  });

  TransportChargeAllocations.belongsTo(TransportCharges, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'transport_charge_id',
  });
  TransportChargeAllocations.belongsTo(PurchaseOrderAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'po_allocation_id',
  });
  TransportChargeAllocations.hasMany(TransportChargeAllocationHistory, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'transport_charge_allocation_id',
  });

  TransportChargeAllocationHistory.belongsTo(TransportChargeAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'transport_charge_allocation_id',
  });
  TransportChargeAllocationHistory.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'adjusted_by',
  });

  return {
    ShopAdvances,
    ShopAdvanceHistory,
    ShopAdvancePayments,
    ShopAdvanceExcessRequests,
    ShopAdvanceRefunds,
    ShopPOLiabilities,
    ShopPaymentTransactions,
    ShopPaymentAllocations,
    ShopPaymentAllocationReversals,
    ShopCredits,
    ShopAccountTransactions,
    SupplierInvoices,
    SupplierInvoiceItems,
    SupplierInvoiceCorrections,
    SupplierPaymentTransactions,
    SupplierPaymentAllocations,
    SupplierPaymentAllocationReversals,
    POFinancialReconciliations,
    TransportCharges,
    TransportChargeAllocations,
    TransportChargeAllocationHistory,
  };
};


