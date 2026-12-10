'use strict';

const db = require('../../models');
const { fail, recordId } = require('./financeValues');

function parseListQuery(query = {}) {
  const { limit = '50', offset = '0', unread } = query;
  if (
    typeof limit !== 'string' ||
    typeof offset !== 'string' ||
    !/^[1-9]\d{0,2}$/.test(limit) ||
    Number(limit) > 100 ||
    !/^\d{1,9}$/.test(offset)
  ) {
    fail('Invalid limit or offset.');
  }
  if (unread !== undefined && unread !== '' && !['true', 'false'].includes(String(unread))) {
    fail('Invalid unread filter.');
  }
  return {
    limit: Number(limit),
    offset: Number(offset),
    unread: unread === undefined || unread === '' ? null : String(unread) === 'true'
  };
}

function parseMessageMeta(message) {
  if (typeof message !== 'string') return null;
  const trimmed = message.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isNotificationInScope(recipientRow, req) {
  const userId = recordId(req.user?.id);
  const associationId = recordId(req.accessScope?.associationId);
  if (String(recipientRow?.user_id) !== userId) return false;

  const notification = recipientRow.Notification || recipientRow.notification;
  if (!notification) return false;

  const creator = notification.creator || notification.Creator;
  if (creator?.association_id != null && String(creator.association_id) !== associationId) {
    return false;
  }

  const meta = parseMessageMeta(notification.message);
  if (meta?.association_id != null && String(meta.association_id) !== associationId) {
    return false;
  }

  const roleCodes = req.accessScope?.roleCodes || [];
  const isShopOnly = roleCodes.includes('SHOP_OWNER') &&
    !roleCodes.some(r => r !== 'SHOP_OWNER');
  if (isShopOnly && meta?.shop_id != null) {
    const shopIds = new Set((req.accessScope?.shopIds || []).map(String));
    if (!shopIds.has(String(meta.shop_id))) return false;
  }

  return true;
}

function serializeNotification(recipientRow) {
  const n = recipientRow.Notification || recipientRow.notification;
  return {
    id: String(n.id),
    recipient_id: String(recipientRow.id),
    notification_type: n.notification_type,
    title: n.title,
    message: n.message,
    related_entity_type: n.related_entity_type ?? null,
    related_entity_id: n.related_entity_id != null ? String(n.related_entity_id) : null,
    priority: n.priority,
    delivery_status: recipientRow.delivery_status,
    read: Boolean(recipientRow.read_at),
    read_at: recipientRow.read_at ?? null,
    delivered_at: recipientRow.delivered_at ?? null,
    created_at: n.created_at ?? null
  };
}

function recipientInclude() {
  return [{
    model: db.Notifications,
    required: true,
    attributes: [
      'id', 'notification_type', 'title', 'message', 'related_entity_type',
      'related_entity_id', 'priority', 'created_by', 'scheduled_at', 'created_at'
    ],
    include: [{
      model: db.Users,
      as: 'creator',
      required: false,
      attributes: ['id', 'association_id']
    }]
  }];
}

async function listNotifications(req) {
  const userId = recordId(req.user?.id);
  const { limit, offset, unread } = parseListQuery(req.query || {});

  const rows = await db.NotificationRecipients.findAll({
    where: { user_id: userId },
    include: recipientInclude(),
    order: [['notification_id', 'DESC'], ['id', 'DESC']]
  });

  const scoped = (rows || []).filter(row => isNotificationInScope(row, req));
  const unreadCount = scoped.filter(row => !row.read_at).length;
  const filtered = unread === null
    ? scoped
    : scoped.filter(row => Boolean(row.read_at) === !unread);

  const pageRows = filtered.slice(offset, offset + limit);
  return {
    items: pageRows.map(serializeNotification),
    pagination: {
      total: filtered.length,
      limit,
      offset
    },
    unread_count: unreadCount
  };
}

async function markNotificationRead(req) {
  const userId = recordId(req.user?.id);
  const notificationId = recordId(req.params.id);

  const row = await db.NotificationRecipients.findOne({
    where: { notification_id: notificationId, user_id: userId },
    include: recipientInclude()
  });

  if (!row || !isNotificationInScope(row, req)) {
    fail('Notification not found.', 404);
  }

  if (!row.read_at) {
    const now = new Date();
    await row.update({
      read_at: now,
      delivery_status: 'READ',
      updated_at: now
    });
  }

  return serializeNotification(row);
}

module.exports = {
  listNotifications,
  markNotificationRead
};
