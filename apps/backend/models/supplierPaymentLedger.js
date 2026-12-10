'use strict';

module.exports = (sequelize, S) => {
  const id = { type: S.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true };
  const fk = (model, key = 'id', allowNull = false, primaryKey = false) => ({
    type: S.BIGINT.UNSIGNED, allowNull, primaryKey,
    references: { model, key }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  });
  const required = type => ({ type, allowNull: false });
  const optional = type => ({ type, allowNull: true });
  const common = { freezeTableName: true, timestamps: false };

  const SupplierInvoiceLedgerVersions = sequelize.define('SupplierInvoiceLedgerVersions', {
    invoice_id: fk('supplier_invoices', 'id', false, true),
    policy_version: required(S.STRING(40)),
    activation_at: required(S.DATE),
    classified_at: required(S.DATE)
  }, {
    ...common,
    tableName: 'supplier_invoice_ledger_versions'
  });

  const SupplierPaymentLedgerCommands = sequelize.define('SupplierPaymentLedgerCommands', {
    id: id,
    association_id: fk('associations'),
    operation: required(S.STRING(40)),
    idempotency_key: required(S.STRING(128)),
    request_hash: required(S.CHAR(64)),
    actor_user_id: fk('users'),
    result: required(S.JSON),
    created_at: required(S.DATE)
  }, {
    ...common,
    tableName: 'supplier_payment_ledger_commands',
    indexes: [
      { name: 'uq_spl_command_scope', unique: true, fields: ['association_id', 'operation', 'idempotency_key'] }
    ]
  });

  const SupplierPaymentLedgerEvents = sequelize.define('SupplierPaymentLedgerEvents', {
    id: id,
    command_id: fk('supplier_payment_ledger_commands'),
    event_ordinal: required(S.INTEGER.UNSIGNED),
    invoice_id: fk('supplier_invoice_ledger_versions', 'invoice_id'),
    invoice_item_id: fk('supplier_invoice_items'),
    allocation_id: fk('supplier_payment_allocations', 'id', true),
    reservation_event_id: fk('supplier_payment_ledger_events', 'id', true),
    causal_event_id: fk('supplier_payment_ledger_events', 'id', true),
    reversal_id: fk('supplier_payment_allocation_reversals', 'id', true),
    event_type: required(S.STRING(24)),
    amount_cents: required(S.BIGINT.UNSIGNED),
    actor_user_id: fk('users'),
    reason_code: optional(S.STRING(64)),
    evidence_ref: optional(S.STRING(255)),
    occurred_at: required(S.DATE)
  }, {
    ...common,
    tableName: 'supplier_payment_ledger_events',
    indexes: [
      { name: 'uq_spl_event_command_ordinal', unique: true, fields: ['command_id', 'event_ordinal'] },
      { name: 'idx_spl_event_line', fields: ['invoice_id', 'invoice_item_id', 'id'] },
      { name: 'idx_spl_event_reservation', fields: ['reservation_event_id', 'id'] },
      { name: 'idx_spl_event_allocation', fields: ['allocation_id', 'id'] }
    ]
  });

  const SupplierInvoiceLineLedgerBalances = sequelize.define('SupplierInvoiceLineLedgerBalances', {
    invoice_item_id: fk('supplier_invoice_items', 'id', false, true),
    invoice_id: fk('supplier_invoice_ledger_versions', 'invoice_id'),
    authorized_cents: required(S.BIGINT.UNSIGNED),
    held_cents: required(S.BIGINT.UNSIGNED),
    active_pending_cents: required(S.BIGINT.UNSIGNED),
    active_verified_cents: required(S.BIGINT.UNSIGNED),
    verified_gross_cents: required(S.BIGINT.UNSIGNED),
    reversed_cents: required(S.BIGINT.UNSIGNED),
    last_event_id: fk('supplier_payment_ledger_events', 'id', true),
    projection_version: required(S.BIGINT.UNSIGNED)
  }, {
    ...common,
    tableName: 'supplier_invoice_line_ledger_balances',
    indexes: [
      { name: 'idx_spl_balance_invoice_line', fields: ['invoice_id', 'invoice_item_id'] }
    ]
  });

  const link = (db, source, target, foreignKey, as, inverse, one = false) => {
    const targetKey = target === 'SupplierInvoiceLedgerVersions' ? 'invoice_id' : 'id';
    const options = { foreignKey, onDelete: 'RESTRICT', onUpdate: 'CASCADE' };
    db[source].belongsTo(db[target], { ...options, targetKey, as });
    if (inverse) {
      db[target][one ? 'hasOne' : 'hasMany'](db[source], { ...options, sourceKey: targetKey, as: inverse });
    }
  };
  SupplierInvoiceLedgerVersions.associate = db => {
    link(db, 'SupplierInvoiceLedgerVersions', 'SupplierInvoices', 'invoice_id', 'invoice', 'ledgerVersion', true);
  };

  SupplierPaymentLedgerCommands.associate = db => {
    link(db, 'SupplierPaymentLedgerCommands', 'Associations', 'association_id', 'association');
    link(db, 'SupplierPaymentLedgerCommands', 'Users', 'actor_user_id', 'actor');
  };

  SupplierPaymentLedgerEvents.associate = db => {
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierPaymentLedgerCommands', 'command_id', 'command', 'events');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierInvoiceLedgerVersions', 'invoice_id', 'version', 'events');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierInvoiceItems', 'invoice_item_id', 'invoiceItem');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierPaymentAllocations', 'allocation_id', 'allocation');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierPaymentLedgerEvents', 'reservation_event_id', 'reservation');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierPaymentLedgerEvents', 'causal_event_id', 'cause');
    link(db, 'SupplierPaymentLedgerEvents', 'SupplierPaymentAllocationReversals', 'reversal_id', 'reversal');
    link(db, 'SupplierPaymentLedgerEvents', 'Users', 'actor_user_id', 'actor');
  };

  SupplierInvoiceLineLedgerBalances.associate = db => {
    link(db, 'SupplierInvoiceLineLedgerBalances', 'SupplierInvoiceLedgerVersions', 'invoice_id', 'version', 'lineBalances');
    link(db, 'SupplierInvoiceLineLedgerBalances', 'SupplierInvoiceItems', 'invoice_item_id', 'invoiceItem', 'ledgerBalance', true);
    link(db, 'SupplierInvoiceLineLedgerBalances', 'SupplierPaymentLedgerEvents', 'last_event_id', 'lastEvent');
  };

  return [SupplierInvoiceLedgerVersions, SupplierPaymentLedgerCommands, SupplierPaymentLedgerEvents, SupplierInvoiceLineLedgerBalances];
};

