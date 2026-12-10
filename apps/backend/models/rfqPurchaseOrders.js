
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

  const define = (name, attributes, indexes = []) =>
    sequelize.define(name, {
      id,
      ...attributes,
      ...timestamps,
    }, {
      tableName: ({
        RFQs: 'rfqs',
        RFQItems: 'rfq_items',
        RFQSupplierInvitations: 'rfq_supplier_invitations',
      })[name] || name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`).replace(/^_/, ''),
      timestamps: false,
      indexes,
    });

  // 1. RFQs
  const RFQs = define('RFQs', {
    purchasing_cycle_id: fk(),
    consolidation_run_id: fk(),
    rfq_number: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    title: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    quotation_deadline: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    created_by: fk(),
    issued_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  });

  // 2. RFQ Items
  const RFQItems = define('RFQItems', {
    rfq_id: fk(),
    consolidation_item_id: fk(),
    product_id: fk(),
    requested_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    unit_id: fk(),
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [{
    name: 'uq_rfq_product',
    unique: true,
    fields: ['rfq_id', 'product_id'],
  }]);

  // 3. RFQ Supplier Invitations
  const RFQSupplierInvitations = define('RFQSupplierInvitations', {
    rfq_id: fk(),
    supplier_organization_id: fk(),
    invited_by: fk(),
    invited_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    response_deadline: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'INVITED',
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [{
    name: 'uq_rfq_supplier_invitation',
    unique: true,
    fields: ['rfq_id', 'supplier_organization_id'],
  }]);

  // 4. Supplier Quotations
  const SupplierQuotations = define('SupplierQuotations', {
    invitation_id: fk(),
    quotation_number: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    revision_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    is_current: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    submitted_by: fk(),
    submitted_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    valid_until: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    revision_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [
    {
      name: 'uq_supplier_quotation_revision',
      unique: true,
      fields: ['invitation_id', 'revision_number'],
    },
    {
      name: 'idx_supplier_quotation_current',
      fields: ['invitation_id', 'is_current'],
    },
  ]);

  // 5. Supplier Quotation Items
  const SupplierQuotationItems = define('SupplierQuotationItems', {
    quotation_id: fk(),
    rfq_item_id: fk(),
    offered_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    currency_code: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: 'LKR',
    },
    estimated_delivery_days: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [{
    name: 'uq_quotation_rfq_item',
    unique: true,
    fields: ['quotation_id', 'rfq_item_id'],
  }]);

  // 6. Quotation Decisions
  const QuotationDecisions = define('QuotationDecisions', {
    rfq_id: fk(),
    selected_quotation_id: fk(true),
    decision_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    is_current: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    decision_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    justification: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    decided_by: fk(),
    decided_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  }, [
    {
      name: 'uq_quotation_decision_number',
      unique: true,
      fields: ['rfq_id', 'decision_number'],
    },
    {
      name: 'idx_quotation_decision_current',
      fields: ['rfq_id', 'is_current'],
    },
  ]);

  // 7. Purchase Orders
  const PurchaseOrders = define('PurchaseOrders', {
    rfq_id: fk(),
    supplier_organization_id: fk(),
    replacement_for_po_id: fk(true),
    current_revision_id: fk(true),
    po_number: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
    },
    po_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    expected_delivery_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    issued_by: fk(),
    issued_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    total_goods_value: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [{
    name: 'idx_purchase_orders_rfq',
    fields: ['rfq_id'],
  }]);

  // 8. Purchase Order Items
  const PurchaseOrderItems = define('PurchaseOrderItems', {
    purchase_order_id: fk(),
    rfq_item_id: fk(),
    product_id: fk(),
    unit_id: fk(),
    ordered_quantity: {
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
  }, [{
    name: 'uq_po_rfq_item',
    unique: true,
    fields: ['purchase_order_id', 'rfq_item_id'],
  }]);

  // 9. Purchase Order Allocations
  const PurchaseOrderAllocations = define('PurchaseOrderAllocations', {
    po_item_id: fk(),
    consolidation_allocation_id: fk(),
    shop_id: fk(),
    allocated_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    allocated_goods_value: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
  }, [{
    name: 'uq_po_allocation_source',
    unique: true,
    fields: ['po_item_id', 'consolidation_allocation_id'],
  }]);

  // 10. Purchase Order Revisions
  const PurchaseOrderRevisions = define('PurchaseOrderRevisions', {
    purchase_order_id: fk(),
    revision_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    revision_reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    revision_type: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'DRAFT',
    },
    created_by: fk(),
    approved_by: fk(true),
    approved_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    issued_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, [{
    name: 'uq_po_revision_number',
    unique: true,
    fields: ['purchase_order_id', 'revision_number'],
  }]);

  // 11. Purchase Order Revision Items
  const PurchaseOrderRevisionItems = define('PurchaseOrderRevisionItems', {
    revision_id: fk(),
    po_item_id: fk(true),
    product_id: fk(),
    previous_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: true,
    },
    revised_quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
    },
    previous_unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
    revised_unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    line_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  });

  // 12. Purchase Order Revision Allocations
  const PurchaseOrderRevisionAllocations = define(
    'PurchaseOrderRevisionAllocations',
    {
      revision_item_id: fk(),
      po_allocation_id: fk(true),
      shop_id: fk(),
      previous_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },
      revised_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: false,
      },
      adjustment_reason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 13. Purchase Order Amendment Requests
  const PurchaseOrderAmendmentRequests = define(
    'PurchaseOrderAmendmentRequests',
    {
      purchase_order_id: fk(),
      requested_by: fk(),
      request_number: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      amendment_reason: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'SUBMITTED',
      },
      reviewed_by: fk(true),
      reviewed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      review_remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 14. Purchase Order Amendment Request Items
  const PurchaseOrderAmendmentRequestItems = define(
    'PurchaseOrderAmendmentRequestItems',
    {
      amendment_request_id: fk(),
      po_item_id: fk(true),
      product_id: fk(),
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
      previous_unit_price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
      },
      requested_unit_price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
      },
      remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 15. Purchase Order Amendment Request Allocations
  const PurchaseOrderAmendmentRequestAllocations = define(
    'PurchaseOrderAmendmentRequestAllocations',
    {
      amendment_request_item_id: fk(),
      po_allocation_id: fk(true),
      shop_id: fk(),
      previous_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },
      requested_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },
      adjustment_reason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    }
  );

  // 16. Shop Exclusion Decisions
  const ShopExclusionDecisions = define('ShopExclusionDecisions', {
    purchase_order_id: fk(),
    shop_id: fk(),
    purchase_request_id: fk(),
    decision_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    exclusion_reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    purchasing_decision: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    purchasing_decided_by: fk(),
    purchasing_decided_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    finance_decision: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    finance_decided_by: fk(true),
    finance_decided_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, [{
    name: 'uq_shop_exclusion_decision',
    unique: true,
    fields: ['purchase_order_id', 'shop_id', 'decision_number'],
  }]);

  // 17. Purchase Order Supplier Responses
  const PurchaseOrderSupplierResponses = define(
    'PurchaseOrderSupplierResponses',
    {
      purchase_order_id: fk(),
      purchase_order_revision_id: fk(true),
      supplier_user_id: fk(),
      response_type: {
        type: DataTypes.STRING(40),
        allowNull: false,
      },
      response_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
      },
      response_remarks: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      responded_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    }
  );

  // -----------------------------
  // Sequelize associations
  // -----------------------------

  const associate = (source, target, foreignKey, alias) => {
    source.belongsTo(target, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey, as: alias });
  };

  const hasMany = (source, target, foreignKey, alias) => {
    source.hasMany(target, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey, as: alias });
  };

  const {
    PurchasingCycles,
    ConsolidationRuns,
    ConsolidationItems,
    ConsolidationAllocations,
    Products,
    ProductUnits,
    SupplierOrganizations,
    SupplierUsers,
    Users,
    Shops,
    PurchaseRequests,
  } = sequelize.models;

  // RFQ
  associate(RFQs, PurchasingCycles, 'purchasing_cycle_id', 'purchasingCycle');
  associate(RFQs, ConsolidationRuns, 'consolidation_run_id', 'consolidationRun');
  associate(RFQs, Users, 'created_by', 'creator');
  hasMany(RFQs, RFQItems, 'rfq_id', 'items');
  hasMany(RFQs, RFQSupplierInvitations, 'rfq_id', 'supplierInvitations');
  hasMany(RFQs, QuotationDecisions, 'rfq_id', 'quotationDecisions');
  hasMany(RFQs, PurchaseOrders, 'rfq_id', 'purchaseOrders');

  // RFQ items
  associate(RFQItems, RFQs, 'rfq_id', 'rfq');
  associate(RFQItems, ConsolidationItems, 'consolidation_item_id', 'consolidationItem');
  associate(RFQItems, Products, 'product_id', 'product');
  associate(RFQItems, ProductUnits, 'unit_id', 'unit');
  hasMany(RFQItems, SupplierQuotationItems, 'rfq_item_id', 'supplierQuotationItems');
  hasMany(RFQItems, PurchaseOrderItems, 'rfq_item_id', 'purchaseOrderItems');

  // Supplier invitations
  associate(RFQSupplierInvitations, RFQs, 'rfq_id', 'rfq');
  associate(RFQSupplierInvitations, SupplierOrganizations, 'supplier_organization_id', 'supplierOrganization');
  associate(RFQSupplierInvitations, Users, 'invited_by', 'inviter');
  hasMany(RFQSupplierInvitations, SupplierQuotations, 'invitation_id', 'quotations');

  // Supplier quotations
  associate(SupplierQuotations, RFQSupplierInvitations, 'invitation_id', 'invitation');
  associate(SupplierQuotations, SupplierUsers, 'submitted_by', 'submitter');
  hasMany(SupplierQuotations, SupplierQuotationItems, 'quotation_id', 'items');

  // Supplier quotation items
  associate(SupplierQuotationItems, SupplierQuotations, 'quotation_id', 'quotation');
  associate(SupplierQuotationItems, RFQItems, 'rfq_item_id', 'rfqItem');

  // Quotation decisions
  associate(QuotationDecisions, RFQs, 'rfq_id', 'rfq');
  associate(QuotationDecisions, SupplierQuotations, 'selected_quotation_id', 'selectedQuotation');
  associate(QuotationDecisions, Users, 'decided_by', 'decider');

  // Purchase orders
  associate(PurchaseOrders, RFQs, 'rfq_id', 'rfq');
  associate(PurchaseOrders, SupplierOrganizations, 'supplier_organization_id', 'supplierOrganization');
  associate(PurchaseOrders, PurchaseOrders, 'replacement_for_po_id', 'replacementFor');
  associate(PurchaseOrders, PurchaseOrderRevisions, 'current_revision_id', 'currentRevision');
  associate(PurchaseOrders, Users, 'issued_by', 'issuer');
  hasMany(PurchaseOrders, PurchaseOrderItems, 'purchase_order_id', 'items');
  hasMany(PurchaseOrders, PurchaseOrderRevisions, 'purchase_order_id', 'revisions');
  hasMany(PurchaseOrders, PurchaseOrderAmendmentRequests, 'purchase_order_id', 'amendmentRequests');
  hasMany(PurchaseOrders, ShopExclusionDecisions, 'purchase_order_id', 'shopExclusionDecisions');
  hasMany(PurchaseOrders, PurchaseOrderSupplierResponses, 'purchase_order_id', 'supplierResponses');

  // Purchase order items
  associate(PurchaseOrderItems, PurchaseOrders, 'purchase_order_id', 'purchaseOrder');
  associate(PurchaseOrderItems, RFQItems, 'rfq_item_id', 'rfqItem');
  associate(PurchaseOrderItems, Products, 'product_id', 'product');
  associate(PurchaseOrderItems, ProductUnits, 'unit_id', 'unit');
  hasMany(PurchaseOrderItems, PurchaseOrderAllocations, 'po_item_id', 'allocations');
  hasMany(PurchaseOrderItems, PurchaseOrderRevisionItems, 'po_item_id', 'revisionItems');
  hasMany(PurchaseOrderItems, PurchaseOrderAmendmentRequestItems, 'po_item_id', 'amendmentRequestItems');

  // Purchase order allocations
  associate(PurchaseOrderAllocations, PurchaseOrderItems, 'po_item_id', 'purchaseOrderItem');
  associate(PurchaseOrderAllocations, ConsolidationAllocations, 'consolidation_allocation_id', 'consolidationAllocation');
  associate(PurchaseOrderAllocations, Shops, 'shop_id', 'shop');
  hasMany(PurchaseOrderAllocations, PurchaseOrderRevisionAllocations, 'po_allocation_id', 'revisionAllocations');
  hasMany(PurchaseOrderAllocations, PurchaseOrderAmendmentRequestAllocations, 'po_allocation_id', 'amendmentRequestAllocations');

  // PO revisions
  associate(PurchaseOrderRevisions, PurchaseOrders, 'purchase_order_id', 'purchaseOrder');
  associate(PurchaseOrderRevisions, Users, 'created_by', 'creator');
  associate(PurchaseOrderRevisions, Users, 'approved_by', 'approver');
  hasMany(PurchaseOrderRevisions, PurchaseOrderRevisionItems, 'revision_id', 'items');
  hasMany(PurchaseOrderRevisions, PurchaseOrderSupplierResponses, 'purchase_order_revision_id', 'supplierResponses');

  // PO revision items
  associate(PurchaseOrderRevisionItems, PurchaseOrderRevisions, 'revision_id', 'revision');
  associate(PurchaseOrderRevisionItems, PurchaseOrderItems, 'po_item_id', 'purchaseOrderItem');
  associate(PurchaseOrderRevisionItems, Products, 'product_id', 'product');
  hasMany(PurchaseOrderRevisionItems, PurchaseOrderRevisionAllocations, 'revision_item_id', 'allocations');

  // PO revision allocations
  associate(PurchaseOrderRevisionAllocations, PurchaseOrderRevisionItems, 'revision_item_id', 'revisionItem');
  associate(PurchaseOrderRevisionAllocations, PurchaseOrderAllocations, 'po_allocation_id', 'purchaseOrderAllocation');
  associate(PurchaseOrderRevisionAllocations, Shops, 'shop_id', 'shop');

  // PO amendment requests
  associate(PurchaseOrderAmendmentRequests, PurchaseOrders, 'purchase_order_id', 'purchaseOrder');
  associate(PurchaseOrderAmendmentRequests, Users, 'requested_by', 'requester');
  associate(PurchaseOrderAmendmentRequests, Users, 'reviewed_by', 'reviewer');
  hasMany(PurchaseOrderAmendmentRequests, PurchaseOrderAmendmentRequestItems, 'amendment_request_id', 'items');

  // PO amendment request items
  associate(PurchaseOrderAmendmentRequestItems, PurchaseOrderAmendmentRequests, 'amendment_request_id', 'amendmentRequest');
  associate(PurchaseOrderAmendmentRequestItems, PurchaseOrderItems, 'po_item_id', 'purchaseOrderItem');
  associate(PurchaseOrderAmendmentRequestItems, Products, 'product_id', 'product');
  hasMany(PurchaseOrderAmendmentRequestItems, PurchaseOrderAmendmentRequestAllocations, 'amendment_request_item_id', 'allocations');

  // PO amendment request allocations
  associate(PurchaseOrderAmendmentRequestAllocations, PurchaseOrderAmendmentRequestItems, 'amendment_request_item_id', 'amendmentRequestItem');
  associate(PurchaseOrderAmendmentRequestAllocations, PurchaseOrderAllocations, 'po_allocation_id', 'purchaseOrderAllocation');
  associate(PurchaseOrderAmendmentRequestAllocations, Shops, 'shop_id', 'shop');

  // Shop exclusion decisions
  associate(ShopExclusionDecisions, PurchaseOrders, 'purchase_order_id', 'purchaseOrder');
  associate(ShopExclusionDecisions, Shops, 'shop_id', 'shop');
  associate(ShopExclusionDecisions, PurchaseRequests, 'purchase_request_id', 'purchaseRequest');
  associate(ShopExclusionDecisions, Users, 'purchasing_decided_by', 'purchasingDecider');
  associate(ShopExclusionDecisions, Users, 'finance_decided_by', 'financeDecider');

  // Supplier responses
  associate(PurchaseOrderSupplierResponses, PurchaseOrders, 'purchase_order_id', 'purchaseOrder');
  associate(PurchaseOrderSupplierResponses, PurchaseOrderRevisions, 'purchase_order_revision_id', 'purchaseOrderRevision');
  associate(PurchaseOrderSupplierResponses, SupplierUsers, 'supplier_user_id', 'supplierUser');

  return {
    RFQs,
    RFQItems,
    RFQSupplierInvitations,
    SupplierQuotations,
    SupplierQuotationItems,
    QuotationDecisions,
    PurchaseOrders,
    PurchaseOrderItems,
    PurchaseOrderAllocations,
    PurchaseOrderRevisions,
    PurchaseOrderRevisionItems,
    PurchaseOrderRevisionAllocations,
    PurchaseOrderAmendmentRequests,
    PurchaseOrderAmendmentRequestItems,
    PurchaseOrderAmendmentRequestAllocations,
    ShopExclusionDecisions,
    PurchaseOrderSupplierResponses,
  };
};


