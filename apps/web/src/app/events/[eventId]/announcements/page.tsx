"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Megaphone,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Search,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { communicationClient } from "../../../../lib/communication/client";
import {
  type AnnouncementDto,
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/shared";
import { cn } from "../../../../lib/utils";

export default function EventAnnouncementsPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "PUBLISHED">("ALL");

  const canManage =
    (principal as any)?.isSuperAdmin ||
    principal?.roles?.some((r: string) =>
      ["CAMPUS_ADMIN", "ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "SUPER_ADMIN"].includes(r)
    ) ||
    principal?.permissions?.some((p: string) =>
      ["event.manage", "event.update", "announcement.publish"].includes(p)
    );

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const ev = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(ev);

      const res = await communicationClient.listEventAnnouncements(ev.id, {
        search: search.trim() || undefined,
        status: statusFilter,
        limit: 50,
      });
      setAnnouncements(res.items);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load event announcements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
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
      {event && (
        <EventWorkspaceHeader
          event={event}
          activeTab="announcements"
          canEdit={canManage}
        />
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Hub Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-display text-ef-text flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#238A91]" />
              Event Announcements & Communications
            </h2>
            <p className="text-xs text-ef-textMuted">
              Broadcast schedule updates, room changes, and important instructions to confirmed event registrants.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadData}
              className="p-2.5 rounded-xl border border-ef-border bg-ef-surface text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              title="Refresh"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>

            {canManage && event && (
              <Link
                href={`/announcements/new?eventId=${event.id}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                New Event Announcement
              </Link>
            )}
          </div>
        </div>

        {/* Filter bar */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-4 space-y-3 shadow-xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ef-textMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search event announcements..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text focus:outline-none focus:border-ef-teal"
              >
                <option value="ALL">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Drafts</option>
              </select>

              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border text-ef-text border border-ef-border transition-colors"
              >
                Search
              </button>
            </div>
          </form>
        </div>

        {/* Error Alert */}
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

        {/* Announcements List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-28 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : announcements.length === 0 ? (
          <div className="text-center py-16 bg-ef-surface border border-ef-border rounded-2xl p-8 space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#238A91]/10 text-[#238A91] flex items-center justify-center mx-auto">
              <Megaphone className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-ef-text">No Event Announcements Yet</h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                No announcements have been published specifically for this event yet. Organizers can send notices directly to registered attendees.
              </p>
            </div>
            {canManage && event && (
              <Link
                href={`/announcements/new?eventId=${event.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                Draft Event Announcement
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <Link
                key={ann.id}
                href={`/announcements/${ann.id}`}
                className="block bg-ef-surface hover:bg-ef-surfaceSecondary/50 border border-ef-border hover:border-ef-teal/40 rounded-2xl p-5 shadow-xs transition-all group"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {getPriorityBadge(ann.priority)}

                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-sage text-ef-sageFg border border-ef-border/40">
                        <Users className="w-3 h-3 text-ef-teal" />
                        {ann.targetAudience}
                      </span>

                      {ann.isPublished ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#1B6E4A]/15 text-[#1B6E4A]">
                          <CheckCircle2 className="w-3 h-3" />
                          Published
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border">
                          Draft
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                      {ann.title}
                    </h3>

                    <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
                      {ann.content}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-ef-border/50">
                    <div className="text-right text-[11px] text-ef-textMuted">
                      {ann.publishedAt ? (
                        <div>
                          <span>Sent </span>
                          <strong className="text-ef-text">
                            {new Date(ann.publishedAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </strong>
                        </div>
                      ) : (
                        <div>
                          <span>Drafted </span>
                          <strong className="text-ef-text">
                            {new Date(ann.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-xs font-semibold text-ef-teal group-hover:translate-x-0.5 transition-transform">
                      <span>View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
