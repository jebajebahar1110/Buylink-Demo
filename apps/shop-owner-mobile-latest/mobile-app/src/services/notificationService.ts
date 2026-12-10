import { ApiClient } from './apiClient';

interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  created_at: string | null;
  read: boolean;
}

export interface ShopNotification {
  id: string;
  category: 'Purchasing' | 'Delivery' | 'System';
  title: string;
  summary: string;
  message: string;
  date: string;
  orderId?: string;
  read: boolean;
}

export const NOTIFICATION_PAGE_SIZE = 50;

export const NotificationService = {
  async list(offset: number) {
    const response = await ApiClient.get<{
      items: NotificationRecord[];
      pagination: { total: number };
    }>(`/notifications?limit=${NOTIFICATION_PAGE_SIZE}&offset=${offset}`);
    const data = response.data;
    if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.pagination?.total)) {
      throw new Error('Invalid notification list.');
    }
    const items = data.items.map((row): ShopNotification => {
      const entity = row.related_entity_type?.toLowerCase() ?? '';
      const isOrder = entity === 'purchase_order';
      const category = entity.startsWith('delivery') || entity.startsWith('shop_receipt')
        ? 'Delivery'
        : isOrder || entity === 'next_cycle_demand' || entity.startsWith('purchase_request') || entity.startsWith('purchasing_cycle')
          ? 'Purchasing'
          : 'System';
      return {
        id: row.id,
        category,
        title: row.title,
        summary: row.message,
        message: row.message,
        date: row.created_at ? new Date(row.created_at).toLocaleString() : '',
        orderId: isOrder ? row.related_entity_id ?? undefined : undefined,
        read: row.read,
      };
    });
    return { items, total: data.pagination.total };
  },

  async markRead(id: string) {
    const response = await ApiClient.patch<NotificationRecord>(`/notifications/${encodeURIComponent(id)}/read`);
    if (response.data?.read !== true) throw new Error('Notification read status could not be confirmed.');
  },
};
