'use strict';

module.exports = {
  async up(query, S) {
    const id = { type: S.BIGINT.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true };
    const fk = (model, key = 'id', allowNull = false, primaryKey = false) => ({
      type: S.BIGINT.UNSIGNED, allowNull, primaryKey,
      references: { model, key }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
    });
    const required = type => ({ type, allowNull: false });
    const optional = type => ({ type, allowNull: true });
    const options = { engine: 'InnoDB', charset: 'utf8mb4' };

    await query.createTable('supplier_invoice_ledger_versions', {
      invoice_id: fk('supplier_invoices', 'id', false, true),
      policy_version: required(S.STRING(40)),
      activation_at: required(S.DATE),
      classified_at: required(S.DATE)
    }, options);

    await query.createTable('supplier_payment_ledger_commands', {
      id: id,
      association_id: fk('associations'),
      operation: required(S.STRING(40)),
      idempotency_key: required(S.STRING(128)),
      request_hash: required(S.CHAR(64)),
      actor_user_id: fk('users'),
      result: required(S.JSON),
      created_at: required(S.DATE)
    }, options);
    await query.addIndex('supplier_payment_ledger_commands', ['association_id', 'operation', 'idempotency_key'], {
      name: 'uq_spl_command_scope', unique: true
    });

    await query.createTable('supplier_payment_ledger_events', {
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
    }, options);
    await query.addIndex('supplier_payment_ledger_events', ['command_id', 'event_ordinal'], {
      name: 'uq_spl_event_command_ordinal', unique: true
    });
    await query.addIndex('supplier_payment_ledger_events', ['invoice_id', 'invoice_item_id', 'id'], {
      name: 'idx_spl_event_line'
    });
    await query.addIndex('supplier_payment_ledger_events', ['reservation_event_id', 'id'], {
      name: 'idx_spl_event_reservation'
    });
    await query.addIndex('supplier_payment_ledger_events', ['allocation_id', 'id'], {
      name: 'idx_spl_event_allocation'
    });

    await query.createTable('supplier_invoice_line_ledger_balances', {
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
    }, options);
    await query.addIndex('supplier_invoice_line_ledger_balances', ['invoice_id', 'invoice_item_id'], {
      name: 'idx_spl_balance_invoice_line'
    });
  },

  async down(query) {
    await query.dropTable('supplier_invoice_line_ledger_balances');
    await query.dropTable('supplier_payment_ledger_events');
    await query.dropTable('supplier_payment_ledger_commands');
    await query.dropTable('supplier_invoice_ledger_versions');
  }
};

