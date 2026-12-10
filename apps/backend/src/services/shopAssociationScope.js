'use strict';

/**
 * `shops` has no `association_id` column. A shop belongs to an association
 * only through `shops.area_id -> areas.association_id`. These helpers build the
 * Shop -> Area include and read the resolved association id back.
 */

function shopScopeInclude({ attributes = ['id', 'area_id'], associationId = null, required = true, shopRef = { association: 'Shop' } } = {}) {
  const area = {
    association: 'area',
    attributes: ['id', 'association_id'],
    required: true
  };
  if (associationId !== null && associationId !== undefined) {
    area.where = { association_id: associationId };
  }
  return {
    ...shopRef,
    attributes: [...new Set(['id', 'area_id', ...attributes])],
    required,
    include: [area]
  };
}

function shopAssociationId(shop) {
  const value = shop?.area?.association_id;
  return value === null || value === undefined ? null : String(value);
}

module.exports = { shopScopeInclude, shopAssociationId };
