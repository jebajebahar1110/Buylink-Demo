
'use strict';

module.exports = (sequelize, DataTypes) => {
  const BIGINT = DataTypes.BIGINT.UNSIGNED;

  const id = {
    type: BIGINT,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  };

  const fk = (allowNull = false) => ({
    type: BIGINT,
    allowNull,
  });

  const timestamps = {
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

  const define = (modelName, tableName, fields, indexes = []) =>
    sequelize.define(modelName, {
      id,
      ...fields,
      ...timestamps,
    }, {
      tableName,
      timestamps: false,
      indexes,
    });

  // 1. Delivery Schedules
  const DeliverySchedules = define(
    'DeliverySchedules',
    'delivery_schedules',
    {
      purchase_order_id: fk(),
      supplier_organization_id: fk(),
      schedule_number: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      planned_start_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      planned_end_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PROPOSED',
      },
      submitted_by_supplier_user_id: fk(),
      confirmed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 2. Delivery Schedule Revisions
  const DeliveryScheduleRevisions = define(
    'DeliveryScheduleRevisions',
    'delivery_schedule_revisions',
    {
      delivery_schedule_id: fk(),
      revision_number: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      revised_start_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      revised_end_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      revision_reason: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      revised_by_supplier_user_id: fk(),
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PROPOSED',
      },
      reviewed_by: fk(true),
      reviewed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    [{
      name: 'uq_delivery_schedule_revision',
      unique: true,
      fields: ['delivery_schedule_id', 'revision_number'],
    }]
  );

  // 3. Delivery Batches
  const DeliveryBatches = define(
    'DeliveryBatches',
    'delivery_batches',
    {
      delivery_schedule_id: fk(),
      batch_number: {
        type: DataTypes.TINYINT.UNSIGNED,
        allowNull: false,
      },
      delivery_reference: {
        type: DataTypes.STRING(80),
        allowNull: true,
      },
      dispatched_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      arrived_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PLANNED',
      },
      delivery_notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      recorded_by_supplier_user_id: fk(),
    },
    [{
      name: 'uq_delivery_schedule_batch',
      unique: true,
      fields: ['delivery_schedule_id', 'batch_number'],
    }]
  );

  // 4. Delivery Batch Items
  const DeliveryBatchItems = define(
    'DeliveryBatchItems',
    'delivery_batch_items',
    {
      delivery_batch_id: fk(),
      po_allocation_id: fk(),
      quantity_dispatched: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_delivered: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },
      batch_item_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'DISPATCHED',
      },
      remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      batch_number: {
        type: DataTypes.TINYINT.UNSIGNED,
        allowNull: false,
      },
    },
    [{
      name: 'uq_delivery_batch_allocation',
      unique: true,
      fields: ['delivery_batch_id', 'po_allocation_id'],
    }, {
      name: 'uq_po_allocation_batch_number',
      unique: true,
      fields: ['po_allocation_id', 'batch_number'],
    }]
  );

  // 5. Shop Receipts
  const ShopReceipts = define(
    'ShopReceipts',
    'shop_receipts',
    {
      delivery_batch_id: fk(),
      shop_id: fk(),
      received_by: fk(),
      receipt_number: {
        type: DataTypes.STRING(60),
        allowNull: false,
        unique: true,
      },
      receiver_authorization_id: fk(true),
      received_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      receipt_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 6. Shop Receipt Items
  const ShopReceiptItems = define(
    'ShopReceiptItems',
    'shop_receipt_items',
    {
      shop_receipt_id: fk(),
      delivery_batch_item_id: fk(),
      po_allocation_id: fk(),
      quantity_expected: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_delivered: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      quantity_accepted: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_rejected: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_damaged: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      quantity_missing: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
        defaultValue: 0,
      },
      discrepancy_reason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    [{
      name: 'uq_receipt_batch_item',
      unique: true,
      fields: ['shop_receipt_id', 'delivery_batch_item_id'],
    }]
  );

  // 7. Receipt Corrections
  const ReceiptCorrections = define(
    'ReceiptCorrections',
    'receipt_corrections',
    {
      shop_receipt_item_id: fk(),
      correction_number: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      previous_accepted_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      corrected_accepted_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      previous_rejected_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      corrected_rejected_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      correction_reason: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      corrected_by: fk(),
      verified_by: fk(true),
      corrected_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    },
    [{
      name: 'uq_receipt_correction_number',
      unique: true,
      fields: ['shop_receipt_item_id', 'correction_number'],
    }]
  );

  // 8. Delivery Discrepancies
  const DeliveryDiscrepancies = define(
    'DeliveryDiscrepancies',
    'delivery_discrepancies',
    {
      shop_receipt_item_id: fk(),
      discrepancy_type: {
        type: DataTypes.STRING(40),
        allowNull: false,
      },
      reported_by: fk(),
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      reported_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'OPEN',
      },
    }
  );

  // 9. Discrepancy Resolutions
  const DiscrepancyResolutions = define(
    'DiscrepancyResolutions',
    'discrepancy_resolutions',
    {
      discrepancy_id: fk(),
      resolution_type: {
        type: DataTypes.STRING(40),
        allowNull: false,
      },
      resolution_description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      operational_decision: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      finance_decision: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      resolved_by: fk(),
      resolved_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    }
  );

  // 10. Delivery Exceptions
  const DeliveryExceptions = define(
    'DeliveryExceptions',
    'delivery_exceptions',
    {
      delivery_batch_id: fk(),
      po_allocation_id: fk(),
      exception_type: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      expected_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      actual_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'OPEN',
      },
      reported_by: fk(),
      resolved_by: fk(true),
      resolved_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    }
  );

  // 11. Delivery Receiver Authorizations
  const DeliveryReceiverAuthorizations = define(
    'DeliveryReceiverAuthorizations',
    'delivery_receiver_authorizations',
    {
      shop_id: fk(),
      authorized_receiver_name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      authorized_receiver_phone: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      authorization_reason: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      authorized_by: fk(),
      valid_from: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      valid_until: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
    }
  );

  // ---------------------------
  // Associations
  // ---------------------------

  const {
    PurchaseOrders,
    SupplierOrganizations,
    SupplierUsers,
    Users,
    PurchaseOrderAllocations,
    Shops,
  } = sequelize.models;

  // Delivery schedules
  DeliverySchedules.belongsTo(PurchaseOrders, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'purchase_order_id',
    as: 'purchaseOrder',
  });
  DeliverySchedules.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'supplierOrganization',
  });
  DeliverySchedules.belongsTo(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'submitted_by_supplier_user_id',
    as: 'submitter',
  });
  DeliverySchedules.hasMany(DeliveryScheduleRevisions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_schedule_id',
    as: 'revisions',
  });
  DeliverySchedules.hasMany(DeliveryBatches, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_schedule_id',
    as: 'batches',
  });

  // Schedule revisions
  DeliveryScheduleRevisions.belongsTo(DeliverySchedules, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_schedule_id',
    as: 'deliverySchedule',
  });
  DeliveryScheduleRevisions.belongsTo(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'revised_by_supplier_user_id',
    as: 'revisedBy',
  });
  DeliveryScheduleRevisions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reviewed_by',
    as: 'reviewer',
  });

  // Delivery batches
  DeliveryBatches.belongsTo(DeliverySchedules, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_schedule_id',
    as: 'deliverySchedule',
  });
  DeliveryBatches.belongsTo(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'recorded_by_supplier_user_id',
    as: 'recordedBy',
  });
  DeliveryBatches.hasMany(DeliveryBatchItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'items',
  });
  DeliveryBatches.hasMany(ShopReceipts, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'shopReceipts',
  });
  DeliveryBatches.hasMany(DeliveryExceptions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'exceptions',
  });

  // Delivery batch items
  DeliveryBatchItems.belongsTo(DeliveryBatches, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'deliveryBatch',
  });
  DeliveryBatchItems.belongsTo(PurchaseOrderAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'po_allocation_id',
    as: 'purchaseOrderAllocation',
  });
  DeliveryBatchItems.hasMany(ShopReceiptItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_item_id',
    as: 'receiptItems',
  });

  // Shop receipts
  ShopReceipts.belongsTo(DeliveryBatches, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'deliveryBatch',
  });
  ShopReceipts.belongsTo(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });
  ShopReceipts.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'received_by',
    as: 'receiver',
  });
  ShopReceipts.belongsTo(DeliveryReceiverAuthorizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'receiver_authorization_id',
    as: 'receiverAuthorization',
  });
  ShopReceipts.hasMany(ShopReceiptItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_id',
    as: 'items',
  });

  // Shop receipt items
  ShopReceiptItems.belongsTo(ShopReceipts, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_id',
    as: 'shopReceipt',
  });
  ShopReceiptItems.belongsTo(DeliveryBatchItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_item_id',
    as: 'deliveryBatchItem',
  });
  ShopReceiptItems.belongsTo(PurchaseOrderAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'po_allocation_id',
    as: 'purchaseOrderAllocation',
  });
  ShopReceiptItems.hasMany(ReceiptCorrections, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_item_id',
    as: 'corrections',
  });
  ShopReceiptItems.hasMany(DeliveryDiscrepancies, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_item_id',
    as: 'discrepancies',
  });

  // Receipt corrections
  ReceiptCorrections.belongsTo(ShopReceiptItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_item_id',
    as: 'shopReceiptItem',
  });
  ReceiptCorrections.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'corrected_by',
    as: 'corrector',
  });
  ReceiptCorrections.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'verified_by',
    as: 'verifier',
  });

  // Delivery discrepancies
  DeliveryDiscrepancies.belongsTo(ShopReceiptItems, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_receipt_item_id',
    as: 'shopReceiptItem',
  });
  DeliveryDiscrepancies.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reported_by',
    as: 'reporter',
  });
  DeliveryDiscrepancies.hasMany(DiscrepancyResolutions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'discrepancy_id',
    as: 'resolutions',
  });

  // Discrepancy resolutions
  DiscrepancyResolutions.belongsTo(DeliveryDiscrepancies, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'discrepancy_id',
    as: 'discrepancy',
  });
  DiscrepancyResolutions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'resolved_by',
    as: 'resolver',
  });

  // Delivery exceptions
  DeliveryExceptions.belongsTo(DeliveryBatches, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'delivery_batch_id',
    as: 'deliveryBatch',
  });
  DeliveryExceptions.belongsTo(PurchaseOrderAllocations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'po_allocation_id',
    as: 'purchaseOrderAllocation',
  });
  DeliveryExceptions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reported_by',
    as: 'reporter',
  });
  DeliveryExceptions.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'resolved_by',
    as: 'resolver',
  });

  // Receiver authorizations
  DeliveryReceiverAuthorizations.belongsTo(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });
  DeliveryReceiverAuthorizations.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'authorized_by',
    as: 'authorizer',
  });
  DeliveryReceiverAuthorizations.hasMany(ShopReceipts, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'receiver_authorization_id',
    as: 'shopReceipts',
  });

  return {
    DeliverySchedules,
    DeliveryScheduleRevisions,
    DeliveryBatches,
    DeliveryBatchItems,
    ShopReceipts,
    ShopReceiptItems,
    ReceiptCorrections,
    DeliveryDiscrepancies,
    DiscrepancyResolutions,
    DeliveryExceptions,
    DeliveryReceiverAuthorizations,
  };
};
