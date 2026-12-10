'use strict';

module.exports = (sequelize, S) => ({
  NextCycleDemands: sequelize.define('NextCycleDemands', {
    id: { type: S.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    shop_id: { type: S.BIGINT.UNSIGNED, allowNull: false },
    area_id: { type: S.BIGINT.UNSIGNED, allowNull: false },
    created_by: { type: S.BIGINT.UNSIGNED, allowNull: false },
    purchasing_cycle_id: { type: S.BIGINT.UNSIGNED, allowNull: true },
    items: { type: S.JSON, allowNull: false },
    created_at: { type: S.DATE, allowNull: false }
  }, { tableName: 'next_cycle_demands', timestamps: false })
});
