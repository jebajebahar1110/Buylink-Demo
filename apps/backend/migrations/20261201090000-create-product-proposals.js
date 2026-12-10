'use strict';

module.exports = {
  async up(query, S) {
    const id = () => ({ type: S.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, allowNull: false });
    const reference = (model, allowNull = false) => ({
      type: S.BIGINT.UNSIGNED, allowNull, references: { model, key: 'id' },
      onDelete: 'RESTRICT', onUpdate: 'CASCADE'
    });
    const date = () => ({ type: S.DATE, allowNull: false });
    const options = { engine: 'InnoDB', charset: 'utf8mb4' };
    await query.createTable('product_proposals', {
      id: id(),
      supplier_organization_id: reference('supplier_organizations'),
      status: { type: S.ENUM('DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED'), allowNull: false },
      revision: { type: S.INTEGER.UNSIGNED, allowNull: false },
      product_name: { type: S.STRING(180), allowNull: false },
      category_id: reference('product_categories'),
      brand_id: reference('brands', true),
      unit_id: reference('product_units'),
      size_or_variant: { type: S.STRING(100) },
      packaging_description: { type: S.STRING(150) },
      description: { type: S.TEXT },
      master_product_id: { ...reference('products', true), unique: true },
      created_at: date(),
      updated_at: date()
    }, options);
    await query.addIndex('product_proposals', ['supplier_organization_id', 'id']);
    await query.addIndex('product_proposals', ['status', 'id']);
    await query.createTable('product_proposal_reviews', {
      id: id(),
      proposal_id: reference('product_proposals'),
      revision: { type: S.INTEGER.UNSIGNED, allowNull: false },
      submitted_product: { type: S.JSON, allowNull: false },
      submitted_at: date(),
      decision: { type: S.ENUM('APPROVED', 'REJECTED') },
      rejection_reason: { type: S.STRING(1000) },
      reviewed_by: reference('users', true),
      reviewed_at: { type: S.DATE }
    }, options);
    await query.addIndex('product_proposal_reviews', ['proposal_id', 'revision'], { unique: true });
  },

  async down(query) {
    await query.dropTable('product_proposal_reviews');
    await query.dropTable('product_proposals');
  }
};
