import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './apiClient' && context.parentURL?.endsWith('/notificationService.ts')) {
      return {
        url: 'data:text/javascript,export const ApiClient = globalThis.mobileNotificationTestTransport',
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
const calls = [];
globalThis.mobileNotificationTestTransport = {
  async get(path) {
    calls.push(['GET', path]);
    return {
      data: {
        items: [
          { id: '2', related_entity_type: 'purchase_order', related_entity_id: '12', read: false },
          { id: '1', related_entity_type: 'delivery_discrepancy', related_entity_id: '8', read: true },
        ],
        pagination: { total: 52 },
      },
    };
  },
  async patch(path) {
    calls.push(['PATCH', path]);
    return { data: { read: path.endsWith('/2/read') } };
  },
};
const { NotificationService } = await import('../src/services/notificationService.ts')
  .finally(() => hooks.deregister());
delete globalThis.mobileNotificationTestTransport;

test('mobile notifications use the existing paginated list and confirmed read contracts', async () => {
  const { items, total } = await NotificationService.list(50);
  assert.equal(total, 52);
  assert.deepEqual(items.map(({ id, category, orderId, read }) => ({ id, category, orderId, read })), [
    { id: '2', category: 'Purchasing', orderId: '12', read: false },
    { id: '1', category: 'Delivery', orderId: undefined, read: true },
  ]);
  await NotificationService.markRead('2');
  await assert.rejects(NotificationService.markRead('1'), /could not be confirmed/);
  assert.deepEqual(calls, [
    ['GET', '/notifications?limit=50&offset=50'],
    ['PATCH', '/notifications/2/read'],
    ['PATCH', '/notifications/1/read'],
  ]);
});
