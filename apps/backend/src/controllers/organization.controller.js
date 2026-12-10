'use strict';

const service = require('../services/organization.service');

function handle(action, statusCode = 200) {
  return async (req, res, next) => {
    try {
      const data = await service[action](req);
      return res.status(statusCode).json({
        success: true,
        message: 'Request completed successfully.',
        data
      });
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  getAssociation: handle('getAssociation'),
  updateAssociation: handle('updateAssociation'),
  listAreas: handle('listAreas'),
  createArea: handle('createArea', 201),
  updateArea: handle('updateArea'),
  listShops: handle('listShops'),
  createShop: handle('createShop', 201),
  updateShop: handle('updateShop'),
  listUsers: handle('listUsers'),
  createUser: handle('createUser', 201),
  updateUser: handle('updateUser'),
  replaceUserRoles: handle('replaceUserRoles'),
  assignShopUser: handle('assignShopUser', 201),
  revokeShopUser: handle('revokeShopUser'),
  assignAreaRepresentative: handle('assignAreaRepresentative', 201),
  revokeAreaRepresentative: handle('revokeAreaRepresentative')
};
