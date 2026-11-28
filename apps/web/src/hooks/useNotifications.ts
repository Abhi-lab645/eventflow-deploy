"use client";

import {
  useOptionalNotifications,
  type NotificationsContextValue,
} from "../contexts/NotificationsContext";

const FALLBACK_NOTIFICATIONS: NotificationsContextValue = {
  notifications: [],
  unreadCount: 0,
  isDrawerOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  toggleDrawer: () => {},
  isLoading: false,
  error: null,
  isStreamConnected: false,
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  refreshNotifications: async () => {},
};

/**
 * Shared notification hook backed by NotificationsProvider so multiple
 * layout consumers (AppSidebar, AppHeader, NotificationDrawer) reuse
 * a single EventSource stream and unread counter.
 */
export function useNotifications(): NotificationsContextValue {
  const ctx = useOptionalNotifications();
  return ctx ?? FALLBACK_NOTIFICATIONS;
}
