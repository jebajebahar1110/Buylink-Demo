'use strict';

module.exports = {
  async up(query, S) {
    const id = { type: S.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true };
    const fk = (model, key = 'id', allowNull = false) => ({
      type: S.BIGINT.UNSIGNED, allowNull,
      references: { model, key }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
    });
    const required = type => ({ type, allowNull: false });
    const optional = type => ({ type, allowNull: true });
    const options = { engine: 'InnoDB', charset: 'utf8mb4' };

    await query.createTable('supplier_invoice_clarifications', {
      id: id,
      invoice_id: fk('supplier_invoice_ledger_versions', 'invoice_id'),
      created_by: fk('users'),
      create_key: required(S.STRING(128)),
      request_hash: required(S.CHAR(64)),
      created_at: required(S.DATE),
      closed_at: optional(S.DATE)
    }, options);
    await query.addIndex('supplier_invoice_clarifications', ['invoice_id', 'create_key'], { name: 'uq_sic_invoice_key', unique: true });

    await query.createTable('supplier_invoice_clarification_lines', {
      id: id,
      clarification_id: fk('supplier_invoice_clarifications'),
      invoice_item_id: fk('supplier_invoice_items'),
      hold_event_id: fk('supplier_payment_ledger_events'),
      amount_cents: required(S.BIGINT.UNSIGNED),
      resolved_cents: required(S.BIGINT.UNSIGNED),
      reason: required(S.STRING(64)),
      evidence_ref: required(S.STRING(255))
    }, options);
    await query.addIndex('supplier_invoice_clarification_lines', ['clarification_id', 'invoice_item_id'], { name: 'uq_sic_line', unique: true });
    await query.addIndex('supplier_invoice_clarification_lines', ['hold_event_id'], { name: 'uq_sic_hold', unique: true });

    await query.createTable('supplier_invoice_clarification_actions', {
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
    }, options);
    await query.addIndex('supplier_invoice_clarification_actions', ['clarification_id', 'action_type', 'action_key'], { name: 'uq_sic_action_key', unique: true });

    await query.createTable('supplier_invoice_clarification_outbox', {
      id: id,
      clarification_id: fk('supplier_invoice_clarifications'),
      event_type: required(S.STRING(24)),
      created_at: required(S.DATE),
      acknowledged_at: optional(S.DATE(3)),
      acknowledged_by_supplier_user_id: fk('supplier_users', 'id', true),
      due_at: optional(S.DATE(3))
    }, options);
    await query.addIndex('supplier_invoice_clarification_outbox', ['clarification_id', 'event_type'], { name: 'uq_sic_outbox_event', unique: true });
    await query.addIndex('supplier_invoice_clarification_outbox', ['event_type', 'due_at'], { name: 'idx_sic_outbox_due' });
  },

  async down(query) {
    await query.dropTable('supplier_invoice_clarification_outbox');
    await query.dropTable('supplier_invoice_clarification_actions');
    await query.dropTable('supplier_invoice_clarification_lines');
    await query.dropTable('supplier_invoice_clarifications');
  }
};

