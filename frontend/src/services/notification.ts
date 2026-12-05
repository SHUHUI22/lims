import api from './auth.api';

export type NotificationRow = {
   notification_id: string;
   user_id: string;
   message: string;
   message_code?: string | null;
   message_params?: Record<string, unknown> | null;
   type: string;
   is_read: boolean;
   created_at: string;
};

export const getNotifications = () => {
   return api.get<NotificationRow[]>('/notifications');
};

export const markNotificationAsRead = (id: string) => {
   return api.patch<NotificationRow>(`/notifications/${id}/read`);
};

export const markAllNotificationsAsRead = () => {
   return api.patch<{ success: boolean }>('/notifications/read-all');
};

export const deleteNotification = (id: string) => {
   return api.delete<{ success: boolean }>(`/notifications/${id}`);
};

export const clearAllNotifications = () => {
   return api.delete<{ success: boolean }>('/notifications/clear-all');
};
