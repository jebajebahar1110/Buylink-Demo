
'use strict';

module.exports = (sequelize, DataTypes) => {
  const commonTimestamps = {
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  };

  const PurchasingCycles = sequelize.define('PurchasingCycles', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    area_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    cycle_code: {
      type: DataTypes.STRING(40),
      allowNull: false,
      unique: true,
    },
    cycle_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    request_open_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    request_close_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    created_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchasing_cycles',
    timestamps: false,
    indexes: [
      {
        name: 'idx_purchasing_cycles_area_status',
        fields: ['area_id', 'status'],
      },
    ],
  });

  const PurchaseRequests = sequelize.define('PurchaseRequests', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    purchasing_cycle_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    shop_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    submitted_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    submitted_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    reviewed_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    locked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchase_requests',
    timestamps: false,
    indexes: [
      {
        name: 'uq_purchase_request_cycle_shop',
        unique: true,
        fields: ['purchasing_cycle_id', 'shop_id'],
      },
    ],
  });

  const PurchaseRequestItems = sequelize.define('PurchaseRequestItems', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    purchase_request_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    product_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    requested_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    approved_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: true,
    },
    item_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'SUBMITTED',
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchase_request_items',
    timestamps: false,
    indexes: [
      {
        name: 'uq_purchase_request_product',
        unique: true,
        fields: ['purchase_request_id', 'product_id'],
      },
    ],
  });

  const PurchaseRequestChangeRequests = sequelize.define('PurchaseRequestChangeRequests', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    purchase_request_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    requested_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    reviewed_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    },
    change_reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'SUBMITTED',
    },
    requested_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    review_remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchase_request_change_requests',
    timestamps: false,
  });

  const PurchaseRequestChangeRequestItems = sequelize.define('PurchaseRequestChangeRequestItems', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    change_request_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    request_item_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    },
    product_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    action_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    previous_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: true,
    },
    requested_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchase_request_change_request_items',
    timestamps: false,
    indexes: [
      {
        name: 'idx_change_request_items_parent',
        fields: ['change_request_id'],
      },
    ],
  });

  const PurchaseRequestHistory = sequelize.define('PurchaseRequestHistory', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    purchase_request_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    changed_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    action_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    previous_status: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    new_status: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    change_summary: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    snapshot_data: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    changed_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    ...commonTimestamps,
  }, {
    tableName: 'purchase_request_history',
    timestamps: false,
    indexes: [
      {
        name: 'idx_purchase_request_history',
        fields: ['purchase_request_id', 'changed_at'],
      },
    ],
  });

  const ConsolidationRuns = sequelize.define('ConsolidationRuns', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    purchasing_cycle_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    run_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    initiated_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'IN_PROGRESS',
    },
    total_products: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    completed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'consolidation_runs',
    timestamps: false,
    indexes: [
      {
        name: 'uq_consolidation_cycle_run',
        unique: true,
        fields: ['purchasing_cycle_id', 'run_number'],
      },
    ],
  });

  const ConsolidationItems = sequelize.define('ConsolidationItems', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    consolidation_run_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    product_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    total_requested_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      defaultValue: 0,
    },
    eligible_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      defaultValue: 0,
    },
    rejected_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    ...commonTimestamps,
  }, {
    tableName: 'consolidation_items',
    timestamps: false,
    indexes: [
      {
        name: 'uq_consolidation_run_product',
        unique: true,
        fields: ['consolidation_run_id', 'product_id'],
      },
    ],
  });

  const ConsolidationAllocations = sequelize.define('ConsolidationAllocations', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    consolidation_item_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    purchase_request_item_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    shop_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    requested_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    eligible_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    rejected_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      defaultValue: 0,
    },
    allocation_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'ELIGIBLE',
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'consolidation_allocations',
    timestamps: false,
    indexes: [
      {
        name: 'uq_consolidation_source_allocation',
        unique: true,
        fields: ['consolidation_item_id', 'purchase_request_item_id'],
      },
    ],
  });

  const MOQEvaluations = sequelize.define('MOQEvaluations', {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    consolidation_item_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    availability_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    evaluation_version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    evaluated_demand_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    applicable_moq: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    evaluation_result: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    evaluated_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },
    evaluated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...commonTimestamps,
  }, {
    tableName: 'moq_evaluations',
    timestamps: false,
    indexes: [
      {
        name: 'uq_moq_evaluation_version',
        unique: true,
        fields: [
          'consolidation_item_id',
          'availability_id',
          'evaluation_version',
        ],
      },
    ],
  });

  // Purchasing cycle relationships
  PurchasingCycles.belongsTo(sequelize.models.Areas, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'area_id',
    as: 'area',
  });
  PurchasingCycles.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'created_by',
    as: 'creator',
  });
  PurchasingCycles.hasMany(PurchaseRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchasing_cycle_id',
    as: 'purchaseRequests',
  });
  PurchasingCycles.hasMany(ConsolidationRuns, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchasing_cycle_id',
    as: 'consolidationRuns',
  });

  // Purchase request relationships
  PurchaseRequests.belongsTo(PurchasingCycles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchasing_cycle_id',
    as: 'purchasingCycle',
  });
  PurchaseRequests.belongsTo(sequelize.models.Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });
  PurchaseRequests.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'submitted_by',
    as: 'submitter',
  });
  PurchaseRequests.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reviewed_by',
    as: 'reviewer',
  });
  PurchaseRequests.hasMany(PurchaseRequestItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'items',
  });
  PurchaseRequests.hasMany(PurchaseRequestChangeRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'changeRequests',
  });
  PurchaseRequests.hasMany(PurchaseRequestHistory, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'history',
  });

  // Purchase request item relationships
  PurchaseRequestItems.belongsTo(PurchaseRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'purchaseRequest',
  });
  PurchaseRequestItems.belongsTo(sequelize.models.Products, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'product_id',
    as: 'product',
  });
  PurchaseRequestItems.hasMany(PurchaseRequestChangeRequestItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'request_item_id',
    as: 'changeRequestItems',
  });
  PurchaseRequestItems.hasMany(ConsolidationAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_item_id',
    as: 'consolidationAllocations',
  });

  // Change request relationships
  PurchaseRequestChangeRequests.belongsTo(PurchaseRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'purchaseRequest',
  });
  PurchaseRequestChangeRequests.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'requested_by',
    as: 'requester',
  });
  PurchaseRequestChangeRequests.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reviewed_by',
    as: 'reviewer',
  });
  PurchaseRequestChangeRequests.hasMany(PurchaseRequestChangeRequestItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'change_request_id',
    as: 'items',
  });

  // Change request item relationships
  PurchaseRequestChangeRequestItems.belongsTo(PurchaseRequestChangeRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'change_request_id',
    as: 'changeRequest',
  });
  PurchaseRequestChangeRequestItems.belongsTo(PurchaseRequestItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'request_item_id',
    as: 'requestItem',
  });
  PurchaseRequestChangeRequestItems.belongsTo(sequelize.models.Products, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'product_id',
    as: 'product',
  });

  // Purchase request history relationships
  PurchaseRequestHistory.belongsTo(PurchaseRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_id',
    as: 'purchaseRequest',
  });
  PurchaseRequestHistory.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'changed_by',
    as: 'changedBy',
  });

  // Consolidation relationships
  ConsolidationRuns.belongsTo(PurchasingCycles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchasing_cycle_id',
    as: 'purchasingCycle',
  });
  ConsolidationRuns.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'initiated_by',
    as: 'initiator',
  });
  ConsolidationRuns.hasMany(ConsolidationItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_run_id',
    as: 'items',
  });

  ConsolidationItems.belongsTo(ConsolidationRuns, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_run_id',
    as: 'consolidationRun',
  });
  ConsolidationItems.belongsTo(sequelize.models.Products, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'product_id',
    as: 'product',
  });
  ConsolidationItems.hasMany(ConsolidationAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_item_id',
    as: 'allocations',
  });
  ConsolidationItems.hasMany(MOQEvaluations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_item_id',
    as: 'moqEvaluations',
  });

  ConsolidationAllocations.belongsTo(ConsolidationItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_item_id',
    as: 'consolidationItem',
  });
  ConsolidationAllocations.belongsTo(PurchaseRequestItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_request_item_id',
    as: 'purchaseRequestItem',
  });
  ConsolidationAllocations.belongsTo(sequelize.models.Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });

  // MOQ evaluation relationships
  MOQEvaluations.belongsTo(ConsolidationItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'consolidation_item_id',
    as: 'consolidationItem',
  });
  MOQEvaluations.belongsTo(sequelize.models.SupplierProductAvailability, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'availability_id',
    as: 'supplierAvailability',
  });
  MOQEvaluations.belongsTo(sequelize.models.Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'evaluated_by',
    as: 'evaluator',
  });

  return {
    PurchasingCycles,
    PurchaseRequests,
    PurchaseRequestItems,
    PurchaseRequestChangeRequests,
    PurchaseRequestChangeRequestItems,
    PurchaseRequestHistory,
    ConsolidationRuns,
    ConsolidationItems,
    ConsolidationAllocations,
    MOQEvaluations,
  };
};
