'use strict';

const { Op, Transaction } = require('sequelize');
const db = require('../../models');

const PROTECTED_SETTING_FIELDS = ['id', 'association_id', 'updated_by', 'created_at', 'updated_at'];
const SENSITIVE_KEY_RE = /(password|password_hash|token|token_version|secret|jwt|authorization)/i;

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function redactValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return raw;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return raw;
    const scrub = obj => {
      if (Array.isArray(obj)) return obj.map(scrub);
      if (!obj || typeof obj !== 'object') return obj;
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : scrub(v);
      }
      return out;
    };
    return JSON.stringify(scrub(parsed));
  } catch {
    return raw;
  }
}

async function getAssociationSettings(associationId) {
  const association = await db.Associations.findByPk(associationId, {
    attributes: ['id', 'association_name', 'registration_number', 'email', 'phone', 'status']
  });
  if (!association) {
    throw httpError(404, 'Association not found.');
  }

  const rows = await db.AssociationSettings.findAll({
    where: { association_id: associationId },
    attributes: ['id', 'setting_key', 'setting_value', 'description', 'updated_by', 'updated_at'],
    order: [['setting_key', 'ASC']]
  });

  return {
    association: {
      id: association.id,
      associationName: association.association_name,
      registrationNumber: association.registration_number,
      email: association.email,
      phone: association.phone,
      status: association.status
    },
    items: rows.map(row => ({
      id: row.id,
      settingKey: row.setting_key,
      settingValue: row.setting_value,
      description: row.description,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at
    }))
  };
}

async function updateAssociationSetting(associationId, actorUserId, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'A settings request body is required.');
  }

  for (const protectedKey of PROTECTED_SETTING_FIELDS) {
    if (Object.hasOwn(input, protectedKey)) {
      throw httpError(400, `Field ${protectedKey} is system-managed and cannot be modified.`);
    }
  }

  const allowedKeys = ['setting_key', 'setting_value', 'description'];
  if (Object.keys(input).some(key => !allowedKeys.includes(key))) {
    throw httpError(400, 'Unexpected settings fields.');
  }

  const settingKey = typeof input.setting_key === 'string' ? input.setting_key.trim() : '';
  if (!settingKey || settingKey.length > 100 || !/^[a-zA-Z0-9_.-]+$/.test(settingKey)) {
    throw httpError(400, 'A valid setting_key (1-100 safe characters) is required.');
  }

  let settingValue = null;
  if (input.setting_value !== undefined && input.setting_value !== null) {
    if (typeof input.setting_value !== 'string') {
      throw httpError(400, 'setting_value must be text or null.');
    }
    if (input.setting_value.length > 10000) {
      throw httpError(400, 'setting_value must be at most 10000 characters.');
    }
    settingValue = input.setting_value;
  }

  let description;
  if (input.description !== undefined) {
    if (input.description !== null && typeof input.description !== 'string') {
      throw httpError(400, 'description must be text or null.');
    }
    if (typeof input.description === 'string' && input.description.length > 1000) {
      throw httpError(400, 'description must be at most 1000 characters.');
    }
    description = input.description;
  }

  return db.sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async transaction => {
      const existing = await db.AssociationSettings.findOne({
        where: { association_id: associationId, setting_key: settingKey },
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      const oldValue = existing ? existing.setting_value : null;
      let saved;

      if (existing) {
        const changes = {
          setting_value: settingValue,
          updated_by: actorUserId
        };
        if (description !== undefined) {
          changes.description = description;
        }
        saved = await existing.update(changes, { transaction });
      } else {
        saved = await db.AssociationSettings.create(
          {
            association_id: associationId,
            setting_key: settingKey,
            setting_value: settingValue,
            description: description ?? null,
            updated_by: actorUserId
          },
          { transaction }
        );
      }

      await db.AuditLogs.create(
        {
          user_id: actorUserId,
          action: 'ASSOCIATION_SETTING_UPDATED',
          entity_type: 'association_setting',
          entity_id: saved.id,
          old_values: JSON.stringify({ setting_key: settingKey, setting_value: oldValue }),
          new_values: JSON.stringify({ setting_key: settingKey, setting_value: settingValue })
        },
        { transaction }
      );

      return {
        id: saved.id,
        settingKey: saved.setting_key,
        settingValue: saved.setting_value,
        description: saved.description,
        updatedBy: saved.updated_by,
        updatedAt: saved.updated_at
      };
    }
  );
}

async function listAuditLogs(associationId, query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000000) {
    throw httpError(400, 'Page must be a positive integer.');
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw httpError(400, 'Limit must be an integer between 1 and 100.');
  }

  const where = {};
  if (query.action !== undefined && query.action !== '') {
    if (typeof query.action !== 'string' || query.action.length > 80) {
      throw httpError(400, 'Invalid action filter.');
    }
    where.action = query.action.trim();
  }

  if (query.entityType !== undefined && query.entityType !== '') {
    if (typeof query.entityType !== 'string' || query.entityType.length > 100) {
      throw httpError(400, 'Invalid entityType filter.');
    }
    where.entity_type = query.entityType.trim();
  }

  if (query.search !== undefined && query.search !== '') {
    if (typeof query.search !== 'string' || query.search.length > 180) {
      throw httpError(400, 'Search query must be at most 180 characters.');
    }
    const like = `%${query.search.trim()}%`;
    where[Op.or] = [
      { action: { [Op.like]: like } },
      { entity_type: { [Op.like]: like } }
    ];
  }

  const { rows, count } = await db.AuditLogs.findAndCountAll({
    where,
    attributes: ['id', 'user_id', 'action', 'entity_type', 'entity_id', 'old_values', 'new_values', 'created_at'],
    include: [
      {
        model: db.Users,
        attributes: ['id', 'full_name', 'email'],
        where: { association_id: associationId },
        required: true
      }
    ],
    distinct: true,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit,
    offset: (page - 1) * limit
  });

  return {
    items: rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      actorName: row.User?.full_name || null,
      actorEmail: row.User?.email || null,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      oldValues: redactValue(row.old_values),
      newValues: redactValue(row.new_values),
      createdAt: row.created_at
    })),
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / limit))
    }
  };
}

module.exports = {
  getAssociationSettings,
  updateAssociationSetting,
  listAuditLogs
};
