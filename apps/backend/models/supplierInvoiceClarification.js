'use strict';

module.exports = (sequelize, S) => {
  const id = { type: S.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true };
  const fk = (model, key = 'id', allowNull = false) => ({
    type: S.BIGINT.UNSIGNED, allowNull,
    references: { model, key }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  });
  const required = type => ({ type, allowNull: false });
  const optional = type => ({ type, allowNull: true });
  const common = { freezeTableName: true, timestamps: false };

  const SupplierInvoiceClarifications = sequelize.define('SupplierInvoiceClarifications', {
    id: id,
    invoice_id: fk('supplier_invoice_ledger_versions', 'invoice_id'),
    created_by: fk('users'),
    create_key: required(S.STRING(128)),
    request_hash: required(S.CHAR(64)),
    created_at: required(S.DATE),
    closed_at: optional(S.DATE)
  }, {
    ...common,
    tableName: 'supplier_invoice_clarifications',
    indexes: [
      { name: 'uq_sic_invoice_key', unique: true, fields: ['invoice_id', 'create_key'] },
    ]
  });

  const SupplierInvoiceClarificationLines = sequelize.define('SupplierInvoiceClarificationLines', {
    id: id,
    clarification_id: fk('supplier_invoice_clarifications'),
    invoice_item_id: fk('supplier_invoice_items'),
    hold_event_id: fk('supplier_payment_ledger_events'),
    amount_cents: required(S.BIGINT.UNSIGNED),
    resolved_cents: required(S.BIGINT.UNSIGNED),
    reason: required(S.STRING(64)),
    evidence_ref: required(S.STRING(255))
  }, {
    ...common,
    tableName: 'supplier_invoice_clarification_lines',
    indexes: [
      { name: 'uq_sic_line', unique: true, fields: ['clarification_id', 'invoice_item_id'] },
      { name: 'uq_sic_hold', unique: true, fields: ['hold_event_id'] },
    ]
  });

  const SupplierInvoiceClarificationActions = sequelize.define('SupplierInvoiceClarificationActions', {
    id: id,
    clarification_id: fk('supplier_invoice_clarifications'),
    action_type: required(S.STRING(24)),
    action_key: required(S.STRING(128)),
    request_hash: required(S.CHAR(64)),
    finance_user_id: fk('users', 'id', true),
    supplier_user_id: fk('supplier_users', 'id', true),
    response_id: fk('supplier_invoice_clarification_actions', 'id', true),
    result: required(S.JSON),
    created_at: required(S.DATE)
  }, {
    ...common,
    tableName: 'supplier_invoice_clarification_actions',
    indexes: [
      { name: 'uq_sic_action_key', unique: true, fields: ['clarification_id', 'action_type', 'action_key'] },
    ]
  });

  const SupplierInvoiceClarificationOutbox = sequelize.define('SupplierInvoiceClarificationOutbox', {
    id: id,
    clarification_id: fk('supplier_invoice_clarifications'),
    event_type: required(S.STRING(24)),
    created_at: required(S.DATE),
    acknowledged_at: optional(S.DATE(3)),
    acknowledged_by_supplier_user_id: fk('supplier_users', 'id', true),
    due_at: optional(S.DATE(3))
  }, {
    ...common,
    tableName: 'supplier_invoice_clarification_outbox',
    indexes: [
      { name: 'uq_sic_outbox_event', unique: true, fields: ['clarification_id', 'event_type'] },
      { name: 'idx_sic_outbox_due', fields: ['event_type', 'due_at'] },
    ]
  });
  SupplierInvoiceClarifications.associate = db => {
    SupplierInvoiceClarifications.belongsTo(db.SupplierInvoiceLedgerVersions, {
      foreignKey: 'invoice_id', targetKey: 'invoice_id', as: 'version'
    });
    SupplierInvoiceClarifications.belongsTo(db.Users, { foreignKey: 'created_by', as: 'creator' });
  };
  SupplierInvoiceClarificationLines.associate = db => {
    SupplierInvoiceClarificationLines.belongsTo(SupplierInvoiceClarifications, { foreignKey: 'clarification_id' });
    SupplierInvoiceClarificationLines.belongsTo(db.SupplierInvoiceItems, { foreignKey: 'invoice_item_id' });
    SupplierInvoiceClarificationLines.belongsTo(db.SupplierPaymentLedgerEvents, { foreignKey: 'hold_event_id', as: 'hold' });
  };
  SupplierInvoiceClarificationActions.associate = db => {
    SupplierInvoiceClarificationActions.belongsTo(SupplierInvoiceClarifications, { foreignKey: 'clarification_id' });
    SupplierInvoiceClarificationActions.belongsTo(SupplierInvoiceClarificationActions, { foreignKey: 'response_id', as: 'response' });
    SupplierInvoiceClarificationActions.belongsTo(db.Users, { foreignKey: 'finance_user_id', as: 'financeActor' });
    SupplierInvoiceClarificationActions.belongsTo(db.SupplierUsers, { foreignKey: 'supplier_user_id', as: 'supplierActor' });
  };
  SupplierInvoiceClarificationOutbox.associate = db => {
    SupplierInvoiceClarificationOutbox.belongsTo(SupplierInvoiceClarifications, { foreignKey: 'clarification_id' });
    SupplierInvoiceClarificationOutbox.belongsTo(db.SupplierUsers, {
      foreignKey: 'acknowledged_by_supplier_user_id', as: 'acknowledgingSupplier'
    });
  };
  return [SupplierInvoiceClarifications, SupplierInvoiceClarificationLines, SupplierInvoiceClarificationActions, SupplierInvoiceClarificationOutbox];
};

