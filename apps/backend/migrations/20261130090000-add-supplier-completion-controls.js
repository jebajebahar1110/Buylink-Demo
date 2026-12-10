'use strict';

module.exports = {
  async up(query, S) {
    await query.addColumn('supplier_invoices', 'supplier_rejection_code', { type: S.STRING(32), allowNull: true });
    const reference = model => ({
      type: S.BIGINT.UNSIGNED, allowNull: false, references: { model, key: 'id' },
      onDelete: 'RESTRICT', onUpdate: 'CASCADE'
    });
    await query.createTable('supplier_delivery_proofs', {
      delivery_batch_id: { ...reference('delivery_batches'), primaryKey: true },
      file_metadata_id: { ...reference('file_metadata'), unique: true },
      supplier_user_id: reference('supplier_users')
    }, { engine: 'InnoDB', charset: 'utf8mb4' });
  },
  async down(query) {
    await query.dropTable('supplier_delivery_proofs');
    await query.removeColumn('supplier_invoices', 'supplier_rejection_code');
  }
};
