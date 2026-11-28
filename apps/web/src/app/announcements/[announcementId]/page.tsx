"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Megaphone,
  ArrowLeft,
  Calendar,
  Users,
  Send,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  User,
  ShieldCheck,
  Check,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import { communicationClient } from "../../../lib/communication/client";
import {
  type AnnouncementDetailDto,
  type AnnouncementDeliveryDto,
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/shared";
import { cn } from "../../../lib/utils";

export default function AnnouncementDetailPage() {
  const params = useParams();
  const router = useRouter();
  const announcementId = (Array.isArray(params.announcementId)
    ? params.announcementId[0]
    : (params.announcementId as string)) || "";

  const { principal } = useAuth();
  const [announcement, setAnnouncement] = useState<AnnouncementDetailDto | null>(null);
  const [deliveries, setDeliveries] = useState<AnnouncementDeliveryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canPublish =
    (principal as any)?.isSuperAdmin ||
    principal?.roles?.some((r: string) =>
      ["CAMPUS_ADMIN", "FACULTY_ADVISOR", "ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "SUPER_ADMIN"].includes(r)
    ) ||
    principal?.permissions?.some((p: string) =>
      ["announcement.manage", "announcement.publish"].includes(p)
    );

  const loadData = async () => {
    if (!announcementId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [annData, delRes] = await Promise.all([
        communicationClient.getAnnouncement(announcementId),
        communicationClient.getDeliveries(announcementId, { limit: 100 }).catch(() => ({ items: [] })),
      ]);
      setAnnouncement(annData);
      setDeliveries(delRes.items || []);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load announcement details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (announcementId) {
      loadData();
    }
  }, [announcementId]);

  const handlePublish = async () => {
    if (!announcementId) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);
      await communicationClient.publishAnnouncement(announcementId, {
        sendNotification: true,
      });
      setSuccessMsg("Announcement published successfully and delivered to audience.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to publish announcement.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetryDeliveries = async () => {
    if (!announcementId) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);
      const res = await communicationClient.retryDeliveries(announcementId);
      setSuccessMsg(`Retried ${res.retriedCount} deliveries.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to retry deliveries.");
    } finally {
      setActionLoading(false);
    }
  };

  const getPriorityBadge = (priority: AnnouncementPriority) => {
    switch (priority) {
      case "CRITICAL":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E05828]/15 text-[#E05828] border border-[#E05828]/30">
            <AlertTriangle className="w-3 h-3" />
            CRITICAL
          </span>
        );
      case "HIGH":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#9A680C]/15 text-[#9A680C] border border-[#9A680C]/30">
            <Clock className="w-3 h-3" />
            HIGH
          </span>
        );
      case "LOW":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border">
            LOW
          </span>
        );
      case "NORMAL":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#238A91]/15 text-[#238A91] border border-[#238A91]/30">
            NORMAL
          </span>
        );
    }
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href={announcement?.eventId ? `/events/${announcement.eventId}/announcements` : "/announcements"}
            className="inline-flex items-center gap-1.5 text-xs text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{announcement?.eventId ? "Back to Event Announcements" : "Back to Announcements"}</span>
          </Link>

          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-xl border border-ef-border bg-ef-surface text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            title="Refresh announcement"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          </button>
        </div>

        {/* Feedback alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={loadData} className="underline font-semibold hover:opacity-80">
              Retry
            </button>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl bg-[#1B6E4A]/10 border border-[#1B6E4A]/30 text-xs text-[#1B6E4A] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Content Loading Skeleton or View */}
        {loading && !announcement ? (
          <div className="space-y-4">
            <div className="h-40 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
            <div className="h-64 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
          </div>
        ) : !announcement ? (
          <div className="text-center py-16 bg-ef-surface border border-ef-border rounded-2xl p-8 space-y-3">
            <h3 className="font-display font-bold text-base text-ef-text">Announcement Not Found</h3>
            <p className="text-xs text-ef-textMuted">
              This announcement does not exist or you do not have permission to access it.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {getPriorityBadge(announcement.priority)}

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-sage text-ef-sageFg border border-ef-border/40">
                      <Users className="w-3 h-3 text-ef-teal" />
                      {announcement.targetAudience}
                    </span>

                    {announcement.isPublished ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1B6E4A]/15 text-[#1B6E4A]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        PUBLISHED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border">
                        DRAFT
                      </span>
                    )}
                  </div>

                  <h1 className="text-xl sm:text-2xl font-bold font-display text-ef-text">
                    {announcement.title}
                  </h1>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-ef-textMuted">
                    <span>
                      Author: <strong className="text-ef-text">{announcement.authorName}</strong> ({announcement.authorRole})
                    </span>
                    <span>•</span>
                    {announcement.publishedAt ? (
                      <span>
                        Published: <strong className="text-ef-text">{new Date(announcement.publishedAt).toLocaleString()}</strong>
                      </span>
                    ) : (
                      <span>
                        Created: <strong className="text-ef-text">{new Date(announcement.createdAt).toLocaleString()}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Publish Action for Drafts */}
                {!announcement.isPublished && canPublish && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handlePublish}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{actionLoading ? "Publishing..." : "Publish Announcement"}</span>
                  </button>
                )}
              </div>

              {/* Event Context Link */}
              {announcement.eventId && (
                <div className="p-3 rounded-xl bg-ef-surfaceSecondary/60 border border-ef-border/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-ef-textMuted">
                    <Calendar className="w-4 h-4 text-ef-teal shrink-0" />
                    <span>
                      Targeted to participants of event:{" "}
                      <strong className="text-ef-text">{announcement.eventTitle || announcement.eventId}</strong>
                    </span>
                  </div>
                  <Link
                    href={`/events/${announcement.eventId}`}
                    className="inline-flex items-center gap-1 text-ef-teal font-semibold hover:underline"
                  >
                    <span>View Event</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Announcement Message Content */}
            <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 space-y-3 shadow-xs">
              <h2 className="text-xs font-bold text-ef-textMuted uppercase tracking-wider">
                Message Body
              </h2>
              <div className="prose prose-sm max-w-none text-ef-text leading-relaxed whitespace-pre-line text-sm">
                {announcement.content}
              </div>
            </div>

            {/* Delivery Analytics & Dashboard */}
            <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 space-y-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold font-display text-ef-text">
                    Delivery & Reach Dashboard
                  </h2>
                  <p className="text-xs text-ef-textMuted">
                    Real-time in-app delivery execution and recipient confirmation status.
                  </p>
                </div>

                {announcement.deliveryStats.failed > 0 && canPublish && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRetryDeliveries}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E05828]/40 bg-[#E05828]/10 text-[#E05828] text-xs font-semibold hover:bg-[#E05828]/20 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry Failed ({announcement.deliveryStats.failed})</span>
                  </button>
                )}
              </div>

              {/* Stats Counters Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-ef-surfaceSecondary/50 border border-ef-border text-center space-y-1">
                  <div className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider">
                    Total Targeted
                  </div>
                  <div className="text-2xl font-bold font-display text-ef-text">
                    {announcement.deliveryStats.total}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#1B6E4A]/10 border border-[#1B6E4A]/30 text-center space-y-1">
                  <div className="text-[11px] font-semibold text-[#1B6E4A] uppercase tracking-wider">
                    Delivered
                  </div>
                  <div className="text-2xl font-bold font-display text-[#1B6E4A]">
                    {announcement.deliveryStats.delivered}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#9A680C]/10 border border-[#9A680C]/30 text-center space-y-1">
                  <div className="text-[11px] font-semibold text-[#9A680C] uppercase tracking-wider">
                    Pending
                  </div>
                  <div className="text-2xl font-bold font-display text-[#9A680C]">
                    {announcement.deliveryStats.pending}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-center space-y-1">
                  <div className="text-[11px] font-semibold text-[#E05828] uppercase tracking-wider">
                    Failed
                  </div>
                  <div className="text-2xl font-bold font-display text-[#E05828]">
                    {announcement.deliveryStats.failed}
                  </div>
                </div>
              </div>

              {/* Deliveries Table */}
              <div className="space-y-3 pt-2">
                <div className="text-xs font-bold text-ef-text">Recipient Deliveries ({deliveries.length})</div>

                {deliveries.length === 0 ? (
                  <div className="py-8 text-center text-xs text-ef-textMuted border border-dashed border-ef-border rounded-xl">
                    {announcement.isPublished
                      ? "No individual delivery records found."
                      : "Deliveries will be generated once this draft is published."}
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-ef-border rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-ef-surfaceSecondary border-b border-ef-border text-ef-textMuted uppercase font-semibold text-[10px]">
                        <tr>
                          <th className="px-4 py-2.5">Recipient</th>
                          <th className="px-4 py-2.5">Channel</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Delivered At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ef-border text-ef-text">
                        {deliveries.map((del) => (
                          <tr key={del.id} className="hover:bg-ef-surfaceSecondary/40 transition-colors">
                            <td className="px-4 py-2.5 font-medium">
                              <div>{del.recipientName || "Member"}</div>
                              <div className="text-[11px] text-ef-textMuted">{del.recipientEmail || del.recipientUserId}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-textMuted">
                                {del.channel}
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              {del.status === "DELIVERED" ? (
                                <span className="inline-flex items-center gap-1 text-[#1B6E4A] font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Delivered
                                </span>
                              ) : del.status === "FAILED" ? (
                                <span className="inline-flex items-center gap-1 text-[#E05828] font-semibold">
                                  <AlertTriangle className="w-3 h-3" />
                                  Failed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[#9A680C] font-semibold">
                                  <Clock className="w-3 h-3" />
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-ef-textMuted">
                              {del.deliveredAt ? new Date(del.deliveredAt).toLocaleTimeString() : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
