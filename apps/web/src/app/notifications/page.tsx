"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  Clock,
  Settings,
  Calendar,
  CheckSquare,
  ShieldCheck,
  Megaphone,
  ArrowRight,
  RefreshCw,
  Check,
  AlertCircle,
  Inbox,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../hooks/useAuth";
import { useNotifications } from "../../hooks/useNotifications";
import { communicationClient } from "../../lib/communication/client";
import {
  type NotificationDto,
  NotificationType,
} from "@eventflow/shared";
import { cn } from "../../lib/utils";

type FilterTab = "ALL" | "UNREAD" | "EVENTS" | "TASKS" | "APPROVALS";

export default function NotificationsInboxPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { markAsRead: hookMarkAsRead, markAllAsRead: hookMarkAllAsRead } = useNotifications();

  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchInbox = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      let unreadOnly: boolean | undefined = undefined;
      let notificationType: NotificationType | undefined = undefined;

      if (activeTab === "UNREAD") {
        unreadOnly = true;
      } else if (activeTab === "EVENTS") {
        notificationType = NotificationType.EVENT_UPDATE;
      } else if (activeTab === "TASKS") {
        notificationType = NotificationType.TASK_ASSIGNED;
      } else if (activeTab === "APPROVALS") {
        notificationType = NotificationType.APPROVAL_REQUIRED;
      }

      const res = await communicationClient.listNotifications({
        limit: 50,
        unreadOnly,
        notificationType,
      });

      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInbox();
  }, [activeTab]);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await communicationClient.markAsRead(id);
      hookMarkAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error("Failed to mark notification read:", err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await communicationClient.markAllAsRead();
      hookMarkAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      setActionSuccess("All notifications marked as read.");
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to mark all notifications as read.");
    }
  };

  const getNotificationIcon = (type: NotificationType) => {
    switch (type) {
      case "TASK_ASSIGNED":
        return <CheckSquare className="w-4 h-4 text-[#4C52A3]" />;
      case "APPROVAL_REQUIRED":
      case "APPROVAL_RESULT":
        return <ShieldCheck className="w-4 h-4 text-[#E05828]" />;
      case "EVENT_UPDATE":
        return <Calendar className="w-4 h-4 text-[#238A91]" />;
      case "GENERAL":
      default:
        return <Megaphone className="w-4 h-4 text-ef-teal" />;
    }
  };

  const getTypeLabel = (type: NotificationType) => {
    switch (type) {
      case "TASK_ASSIGNED":
        return "Task Assignment";
      case "APPROVAL_REQUIRED":
        return "Approval Request";
      case "APPROVAL_RESULT":
        return "Approval Decision";
      case "EVENT_UPDATE":
        return "Event Announcement";
      case "GENERAL":
      default:
        return "Campus Notice";
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#71357B]/15 text-[#71357B]">
                Personal Inbox
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ef-teal text-white">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold font-display text-ef-text flex items-center gap-2">
              <Bell className="w-6 h-6 text-ef-teal" />
              Notifications & Alerts
            </h1>
            <p className="text-xs text-ef-textMuted">
              Track task assignments, governance approvals, schedule shifts, and institutional notices.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchInbox}
              className="p-2.5 rounded-xl border border-ef-border bg-ef-surface text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              title="Refresh notifications"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors"
              >
                <Check className="w-4 h-4 text-ef-teal" />
                <span>Mark All Read</span>
              </button>
            )}

            <Link
              href="/settings/notifications"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-textMuted hover:text-ef-text transition-colors"
              title="Notification Settings"
            >
              <Settings className="w-4 h-4" />
              <span>Preferences</span>
            </Link>
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-2 border-b border-ef-border pb-2 overflow-x-auto">
          {[
            { id: "ALL", label: "All" },
            { id: "UNREAD", label: `Unread (${unreadCount})` },
            { id: "EVENTS", label: "Events" },
            { id: "TASKS", label: "Tasks" },
            { id: "APPROVALS", label: "Approvals" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as FilterTab)}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0",
                activeTab === tab.id
                  ? "bg-ef-teal text-white shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Action feedback */}
        {actionSuccess && (
          <div className="p-4 rounded-xl bg-[#1B6E4A]/10 border border-[#1B6E4A]/30 text-xs text-[#1B6E4A] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={fetchInbox} className="underline font-semibold hover:opacity-80">
              Retry
            </button>
          </div>
        )}

        {/* Notifications List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="text-center py-16 bg-ef-surface border border-ef-border rounded-2xl p-8 space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-ef-teal/10 text-ef-teal flex items-center justify-center mx-auto">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-ef-text">Your Inbox is Clear</h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                No notifications match your current filter. You will be alerted when new tasks, announcements, or approvals arrive.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((notif) => {
              const dateStr = new Date(notif.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              });

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (
                      notif.actionUrl &&
                      notif.actionUrl.startsWith("/") &&
                      !notif.actionUrl.startsWith("//")
                    ) {
                      if (!notif.isRead) communicationClient.markAsRead(notif.id).catch(() => {});
                      router.push(notif.actionUrl);
                    }
                  }}
                  className={cn(
                    "p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group cursor-pointer",
                    notif.isRead
                      ? "bg-ef-surface/60 border-ef-border text-ef-textMuted hover:border-ef-border/80"
                      : "bg-ef-surface border-ef-teal/40 hover:border-ef-teal shadow-xs"
                  )}
                >
                  <div className="flex items-start gap-3.5">
                    {/* Unread Indicator Dot */}
                    <div className="pt-1 flex items-center justify-center">
                      {!notif.isRead ? (
                        <span className="w-2.5 h-2.5 rounded-full bg-ef-teal shrink-0 shadow-xs animate-pulse" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-transparent shrink-0" />
                      )}
                    </div>

                    {/* Icon & Message Content */}
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-ef-surfaceSecondary border border-ef-border text-ef-text">
                          {getNotificationIcon(notif.notificationType)}
                          <span>{getTypeLabel(notif.notificationType)}</span>
                        </span>
                        <span className="text-[11px] text-ef-textMuted">{dateStr}</span>
                      </div>

                      <h3
                        className={cn(
                          "text-sm font-semibold transition-colors",
                          notif.isRead ? "text-ef-text" : "text-ef-text font-bold group-hover:text-ef-teal"
                        )}
                      >
                        {notif.title}
                      </h3>

                      <p className="text-xs text-ef-textMuted leading-relaxed max-w-2xl">
                        {notif.message}
                      </p>
                    </div>
                  </div>

                  {/* Actions on Item */}
                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0 pt-2 sm:pt-0">
                    {!notif.isRead && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(notif.id, e)}
                        className="px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surfaceSecondary hover:bg-ef-border text-[11px] font-semibold text-ef-text transition-colors"
                      >
                        Mark Read
                      </button>
                    )}

                    {notif.actionUrl && (
                      <div className="flex items-center gap-1 text-xs font-semibold text-ef-teal group-hover:translate-x-0.5 transition-transform">
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
