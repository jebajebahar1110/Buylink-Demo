import { apiRequest } from './api.js'
import { getToken } from '../../utils/authSession.js'

export const NOTIFICATION_PAGE_SIZE = 20

export async function getNotifications(offset, { signal } = {}, request = apiRequest) {
  const response = await request(
    `/notifications?limit=${NOTIFICATION_PAGE_SIZE}&offset=${offset}`,
    { token: getToken(), signal },
  )
  const data = response?.data
  if (response?.success !== true || !Array.isArray(data?.items) || !Number.isSafeInteger(data.pagination?.total)) {
    throw new Error('Invalid notification list returned by the backend.')
  }
  return data
}

export async function markNotificationRead(id, request = apiRequest) {
  const response = await request(`/notifications/${encodeURIComponent(id)}/read`, {
    token: getToken(),
    method: 'PATCH',
  })
  if (response?.success !== true || response.data?.read !== true) {
    throw new Error('The server did not confirm the notification read status.')
  }
  return response.data
}
