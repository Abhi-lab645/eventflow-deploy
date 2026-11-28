"use client";

import React, { useEffect } from "react";
import {
  X,
  CheckCheck,
  BellOff,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  Calendar,
  Sparkles,
  Info,
  Radio,
} from "lucide-react";
import { useNotifications } from "../../hooks/useNotifications";
import { type NotificationItem } from "../../lib/notifications/client";
import { Skeleton } from "../ui/skeleton";
import { Badge } from "../ui/badge";
import { cn } from "../../lib/utils";

interface NotificationDrawerProps {
  isOpen?: boolean;
  onClose?: () => void;
  notifications?: NotificationItem[];
  unreadCount?: number;
  isLoading?: boolean;
  error?: string | null;
  isStreamConnected?: boolean;
  onMarkAsRead?: (id: string) => Promise<void>;
  onMarkAllAsRead?: () => Promise<void>;
}

function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    if (diffMs < 0 || isNaN(diffMs)) return "Just now";

    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHours = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSec < 60) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "Recently";
  }
}

function getNotificationBadge(type: string) {
  switch (type.toUpperCase()) {
    case "APPROVAL_REQUIRED":
    case "APPROVAL":
      return (
        <Badge variant="warning" size="sm" className="gap-1">
          <ShieldAlert className="h-3 w-3" />
          <span>Approval</span>
        </Badge>
      );
    case "EVENT_UPDATE":
    case "EVENT":
      return (
        <Badge variant="info" size="sm" className="gap-1">
          <Calendar className="h-3 w-3" />
          <span>Event</span>
        </Badge>
      );
    case "AGENT_MESSAGE":
    case "AGENT":
      return (
        <Badge variant="accent" size="sm" className="gap-1">
          <Sparkles className="h-3 w-3" />
          <span>Agent</span>
        </Badge>
      );
    case "SECURITY":
    case "CRITICAL":
      return (
        <Badge variant="danger" size="sm" className="gap-1">
          <AlertCircle className="h-3 w-3" />
          <span>Alert</span>
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral" size="sm" className="gap-1">
          <Info className="h-3 w-3" />
          <span>General</span>
        </Badge>
      );
  }
}

export function NotificationDrawer(props: NotificationDrawerProps) {
  const hook = useNotifications();

  const isOpen = props.isOpen !== undefined ? props.isOpen : hook.isDrawerOpen;
  const onClose = props.onClose || hook.closeDrawer;
  const notifications = props.notifications !== undefined ? props.notifications : hook.notifications;
  const unreadCount = props.unreadCount !== undefined ? props.unreadCount : hook.unreadCount;
  const isLoading = props.isLoading !== undefined ? props.isLoading : hook.isLoading;
  const error = props.error !== undefined ? props.error : hook.error;
  const isStreamConnected =
    props.isStreamConnected !== undefined ? props.isStreamConnected : hook.isStreamConnected;
  const markAsRead = props.onMarkAsRead || hook.markAsRead;
  const markAllAsRead = props.onMarkAllAsRead || hook.markAllAsRead;

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications panel"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Body */}
      <div className="fixed inset-y-0 right-0 z-50 flex w-full sm:w-[400px] flex-col bg-card border-l border-border-subtle shadow-card duration-base ease-out-expo animate-in slide-in-from-right">
        {/* Drawer Header */}
        <header className="flex items-center justify-between px-5 h-16 border-b border-border-subtle bg-surface/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display font-bold text-base text-foreground tracking-tight">
              Notifications
            </h2>

            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-brand text-[11px] font-mono font-bold text-white">
                {unreadCount} unread
              </span>
            )}

            {isStreamConnected && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-mono text-status-success font-medium"
                title="Real-time live notifications connected"
              >
                <Radio className="h-3 w-3 animate-pulse" />
                <span>Live</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => markAllAsRead()}
              disabled={unreadCount === 0 || isLoading}
              className={cn(
                "p-2 rounded-lg text-xs font-medium text-foreground-secondary hover:text-foreground hover:bg-elevated transition-colors",
                "disabled:opacity-40 disabled:pointer-events-none"
              )}
              title="Mark all as read"
              aria-label="Mark all notifications as read"
            >
              <CheckCheck className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-2 rounded-lg text-foreground-secondary hover:text-foreground hover:bg-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Drawer Body Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {error && (
            <div className="p-3 rounded-lg bg-status-danger-subtle border border-status-danger/20 text-status-danger-text text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading ? (
            <div className="space-y-3 pt-2">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl border border-border-subtle bg-elevated/20 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-24 rounded" />
                    <Skeleton className="h-3 w-12 rounded" />
                  </div>
                  <Skeleton className="h-3.5 w-full rounded" />
                  <Skeleton className="h-3.5 w-3/4 rounded" />
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated border border-border-subtle text-foreground-muted mb-3">
                <BellOff className="h-6 w-6" />
              </div>
              <h3 className="font-display font-semibold text-sm text-foreground">
                All caught up
              </h3>
              <p className="text-xs text-foreground-muted mt-1 max-w-xs leading-relaxed">
                You have no notifications right now. System events and approvals will appear here in real-time.
              </p>
            </div>
          ) : (
            notifications.map((notif) => {
              const isUnread = !notif.isRead;

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (isUnread) markAsRead(notif.id);
                  }}
                  className={cn(
                    "group relative p-3.5 rounded-xl border transition-all duration-fast text-left cursor-pointer",
                    isUnread
                      ? "bg-elevated/60 border-border-strong hover:bg-elevated"
                      : "bg-surface/60 border-border-subtle hover:bg-elevated/40"
                  )}
                >
                  {/* Top line: Badge, time, and unread indicator */}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      {getNotificationBadge(notif.notificationType)}
                      {isUnread && (
                        <span
                          className="h-2 w-2 rounded-full bg-brand shrink-0"
                          title="Unread"
                          aria-label="Unread notification"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-foreground-muted shrink-0">
                      {formatRelativeTime(notif.createdAt)}
                    </span>
                  </div>

                  {/* Title */}
                  <h4
                    className={cn(
                      "text-xs leading-snug tracking-tight mb-1",
                      isUnread
                        ? "font-semibold text-foreground"
                        : "font-medium text-foreground-secondary"
                    )}
                  >
                    {notif.title}
                  </h4>

                  {/* Message body */}
                  <p className="text-xs text-foreground-muted leading-relaxed line-clamp-3">
                    {notif.message}
                  </p>

                  {/* Optional action url */}
                  {notif.actionUrl && (
                    <div className="mt-2.5 pt-2 border-t border-border-subtle/50 flex items-center justify-end">
                      <a
                        href={notif.actionUrl}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline"
                      >
                        <span>View details</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Drawer Footer */}
        <footer className="px-5 py-3 border-t border-border-subtle bg-surface/50 text-[11px] text-foreground-muted flex items-center justify-between shrink-0">
          <span>Real-time university alerts</span>
          <span>SSE Protocol</span>
        </footer>
      </div>
    </div>
  );
}

