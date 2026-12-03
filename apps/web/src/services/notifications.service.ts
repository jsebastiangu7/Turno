import { api } from '../api/client';
import type { Notification } from '../types/domain';

export const notificationsService = {
  list: () => api<{ items: Notification[]; unreadCount: number }>('/notifications'),
  readAll: () => api('/notifications/read-all', { method: 'POST' }),
};
