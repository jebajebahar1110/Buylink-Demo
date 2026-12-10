'use strict';

module.exports = (sequelize, S) => {
  const fk = (allowNull = false) => ({ type: S.BIGINT.UNSIGNED, allowNull });
  const id = () => ({ ...fk(), primaryKey: true, autoIncrement: true });
  const proposal = sequelize.define('ProductProposals', {
    id: id(),
    supplier_organization_id: fk(),
    status: { type: S.ENUM('DRAFT', 'PENDING_REVIEW', 'REJECTED', 'APPROVED'), allowNull: false },
    revision: { type: S.INTEGER.UNSIGNED, allowNull: false },
    product_name: { type: S.STRING(180), allowNull: false },
    category_id: fk(),
    unit_id: fk(),
    brand_id: fk(true),
    size_or_variant: S.STRING(100),
    packaging_description: S.STRING(150),
    description: S.TEXT,
    master_product_id: fk(true)
  }, { tableName: 'product_proposals', indexes: [{ unique: true, fields: ['master_product_id'] }], timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' });

  const review = sequelize.define('ProductProposalReviews', {
    id: id(),
    proposal_id: fk(),
    revision: { type: S.INTEGER.UNSIGNED, allowNull: false },
    submitted_product: { type: S.JSON, allowNull: false },
    submitted_at: { type: S.DATE, allowNull: false },
    decision: S.ENUM('APPROVED', 'REJECTED'),
    rejection_reason: S.STRING(1000),
    reviewed_by: fk(true),
    reviewed_at: S.DATE
  }, { tableName: 'product_proposal_reviews', indexes: [{ unique: true, fields: ['proposal_id', 'revision'] }], timestamps: false });

  proposal.associate = db => {
    proposal.belongsTo(db.SupplierOrganizations, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'supplier_organization_id', as: 'supplier' });
    proposal.belongsTo(db.ProductCategories, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'category_id', as: 'category' });
    proposal.belongsTo(db.Brands, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'brand_id', as: 'brand' });
    proposal.belongsTo(db.ProductUnits, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'unit_id', as: 'unit' });
    proposal.belongsTo(db.Products, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'master_product_id', as: 'masterProduct' });
    proposal.hasMany(review, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'proposal_id', as: 'history' });
  };
  review.associate = db => {
    review.belongsTo(proposal, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'proposal_id', as: 'proposal' });
    review.belongsTo(db.Users, { onDelete: 'RESTRICT', onUpdate: 'CASCADE', foreignKey: 'reviewed_by', as: 'reviewer' });
  };
  return [proposal, review];
};
