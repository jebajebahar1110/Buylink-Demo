'use strict';

module.exports = {
  async up(query, S) {
    const fk = (model, allowNull = false) => ({
      type: S.BIGINT.UNSIGNED, allowNull, references: { model, key: 'id' },
      onDelete: 'RESTRICT', onUpdate: 'CASCADE'
    });
    await query.createTable('next_cycle_demands', {
      id: { type: S.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      shop_id: fk('shops'),
      area_id: fk('areas'),
      created_by: fk('users'),
      purchasing_cycle_id: fk('purchasing_cycles', true),
      items: { type: S.JSON, allowNull: false },
      created_at: { type: S.DATE, allowNull: false }
    }, { engine: 'InnoDB', charset: 'utf8mb4' });
    await query.addIndex('next_cycle_demands', ['area_id', 'purchasing_cycle_id', 'shop_id'],
      { name: 'idx_next_cycle_demands_area_cycle_shop' });
  },
  async down(query) {
    await query.dropTable('next_cycle_demands');
  }
};
