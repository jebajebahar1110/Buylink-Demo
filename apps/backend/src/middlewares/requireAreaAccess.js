'use strict';

const db = require('../../models');
const { Op } = require('sequelize');

const ASSOCIATION_ROLES = new Set([
  'ASSOCIATION_ADMIN',
  'PURCHASING_OFFICER',
  'FINANCE_OFFICER',
  'ASSOCIATION_COMMITTEE'
]);

function requireAreaAccess(options = {}) {
  return async function areaAccessMiddleware(req, res, next) {
    try {
      if (!req.user?.id || !req.user?.association_id) {
        return res.status(403).json({
          success: false,
          message: 'Authenticated association user is required.'
        });
      }

      const source = options.source || 'params';
      const key = options.key || 'areaId';

      let rawAreaId;

      if (source === 'body') rawAreaId = req.body?.[key];
      else if (source === 'query') rawAreaId = req.query?.[key];
      else rawAreaId = req.params?.[key];

      const areaId = Number(rawAreaId);

      if (
        rawAreaId === undefined ||
        rawAreaId === null ||
        rawAreaId === '' ||
        !Number.isSafeInteger(areaId) ||
        areaId <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'A valid area ID is required.'
        });
      }

      const area = await db.Areas.findByPk(areaId);

      if (!area) {
        return res.status(404).json({
          success: false,
          message: 'Area not found.'
        });
      }

      if (Number(area.association_id) !== Number(req.user.association_id)) {
        return res.status(403).json({
          success: false,
          message: 'You cannot access an area outside your association.'
        });
      }

      const roleCodes = new Set(
        (req.user.roles || []).map(role => role.code)
      );

      // Association-level roles can access areas in their association.
      if ([...ASSOCIATION_ROLES].some(code => roleCodes.has(code))) {
        req.authorizedArea = area;
        return next();
      }

      // Other users must have a currently active area assignment.
      const today = new Date().toISOString().slice(0, 10);

      const assignment = await db.AreaRepresentativeAssignments.findOne({
        where: {
          area_id: areaId,
          user_id: req.user.id,
          status: 'ACTIVE',
          start_date: { [Op.lte]: today },
          [Op.or]: [
            { end_date: null },
            { end_date: { [Op.gte]: today } }
          ]
        }
      });

      if (!assignment) {
        return res.status(403).json({
          success: false,
          message: 'You are not actively assigned to this area.'
        });
      }

      req.authorizedArea = area;
      req.authorizedAreaAssignment = assignment;

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = requireAreaAccess;
