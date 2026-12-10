'use strict';

// These records are deliberately empty on rollout. Existing receipts and payments are not implicitly approved or published.
module.exports = {
  async up(query, S) {
    const fk = (model, primaryKey = false) => ({
      type: S.BIGINT.UNSIGNED, allowNull: false, primaryKey,
      references: { model, key: 'id' }, onUpdate: 'CASCADE', onDelete: 'RESTRICT'
    });
    const date = { type: S.DATE, allowNull: false, defaultValue: S.literal('CURRENT_TIMESTAMP') };
    const options = { engine: 'InnoDB', charset: 'utf8mb4' };
    await query.createTable('supplier_receipt_approvals', {
      receipt_item_id: fk('shop_receipt_items', true),
      approved_by: fk('users'),
      approved_quantity: { type: S.DECIMAL(12, 3), allowNull: false },
      approved_at: date
    }, options);
    await query.createTable('supplier_payment_publications', {
      payment_id: fk('supplier_payment_transactions', true),
      published_by: fk('users'),
      publication_hash: { type:S.CHAR(64), allowNull:false },
      published_at: date
    }, options);
    await query.createTable('supplier_notification_reads', {
      supplier_user_id: fk('supplier_users', true),
      event_type: { type: S.STRING(24), allowNull: false, primaryKey: true },
      entity_id: { type: S.BIGINT.UNSIGNED, allowNull: false, primaryKey: true },
      read_at: date
    }, options);
  },
  async down(query) {
    await query.dropTable('supplier_notification_reads');
    await query.dropTable('supplier_payment_publications');
    await query.dropTable('supplier_receipt_approvals');
  }
};
