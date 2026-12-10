'use strict';

const service = require('../services/admin.service');

function pathId(value) {
  const id = Number(value);
  if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
    throw Object.assign(new Error('A valid resource ID is required.'), { statusCode: 400 });
  }
  return id;
}

function handler(action) {
  return async (req, res, next) => {
    try {
      const result = await action(req);

      return res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      return next(error);
    }
  };
}

const getAssociation = handler(req =>
  service.getAssociation(req.accessScope.associationId)
);

const updateAssociation = handler(req =>
  service.updateAssociation(req.accessScope.associationId, req.body)
);

const listAreas = handler(req =>
  service.listAreas(req.accessScope.associationId, req.query)
);

const createArea = handler(async req => {
  const data = await service.createArea(req.accessScope.associationId, req.body);
  return { message: 'Area created successfully.', area: data };
});

const updateArea = handler(req =>
  service.updateArea(
    req.accessScope.associationId,
    pathId(req.params.areaId),
    req.body
  )
);

const listShops = handler(req =>
  service.listShops(req.accessScope.associationId, req.query)
);

const createShop = handler(async req => {
  const data = await service.createShop(req.accessScope.associationId, req.body);
  return { message: 'Shop created successfully.', shop: data };
});

const updateShop = handler(req =>
  service.updateShop(
    req.accessScope.associationId,
    pathId(req.params.shopId),
    req.body
  )
);

const listUsers = handler(req =>
  service.listUsers(req.accessScope.associationId, req.query)
);

const createUser = handler(req =>
  service.createUser(
    req.accessScope.associationId,
    req.user.id,
    req.body
  )
);

const updateUser = handler(req =>
  service.updateUser(
    req.accessScope.associationId,
    pathId(req.params.userId),
    req.body
  )
);

const listRoles = handler(() => service.listRoles());

const assignRoles = handler(req =>
  service.assignRoles(
    req.accessScope.associationId,
    req.user.id,
    pathId(req.params.userId),
    req.body.role_ids
  )
);

const revokeRole = handler(req =>
  service.revokeRole(
    req.accessScope.associationId,
    pathId(req.params.userId),
    pathId(req.params.roleId)
  )
);

const assignShopUser = handler(req =>
  service.assignShopUser(
    req.accessScope.associationId,
    pathId(req.params.shopId),
    req.body
  )
);

const revokeShopUser = handler(req =>
  service.revokeShopUser(
    req.accessScope.associationId,
    pathId(req.params.shopId),
    pathId(req.params.userId)
  )
);

const dashboard = handler(req =>
  service.dashboard(req.accessScope.associationId)
);

module.exports = {
  getAssociation,
  updateAssociation,
  listAreas,
  createArea,
  updateArea,
  listShops,
  createShop,
  updateShop,
  listUsers,
  createUser,
  updateUser,
  listRoles,
  assignRoles,
  revokeRole,
  assignShopUser,
  revokeShopUser,
  dashboard
};
