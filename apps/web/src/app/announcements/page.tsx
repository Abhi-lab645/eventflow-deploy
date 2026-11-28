"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Megaphone,
  Plus,
  Search,
  Filter,
  Calendar,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Send,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../hooks/useAuth";
import { communicationClient } from "../../lib/communication/client";
import {
  type AnnouncementDto,
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/shared";
import { cn } from "../../lib/utils";

export default function AnnouncementsIndexPage() {
  const { principal } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "PUBLISHED" | "SCHEDULED">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [audienceFilter, setAudienceFilter] = useState<string>("ALL");

  const canCreate =
    (principal as any)?.isSuperAdmin ||
    principal?.roles?.some((r: string) =>
      ["CAMPUS_ADMIN", "FACULTY_ADVISOR", "ORGANIZER", "CLUB_LEAD", "ADMIN", "UNIVERSITY_ADMIN", "SUPER_ADMIN"].includes(r)
    ) ||
    principal?.permissions?.some((p: string) =>
      ["announcement.manage", "announcement.publish", "announcement.draft"].includes(p)
    );

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await communicationClient.listAnnouncements({
        search: search.trim() || undefined,
        status: statusFilter,
        priority: priorityFilter !== "ALL" ? (priorityFilter as AnnouncementPriority) : undefined,
        targetAudience: audienceFilter !== "ALL" ? (audienceFilter as AnnouncementAudience) : undefined,
        limit: 50,
      });
      setAnnouncements(res.items);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load announcements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, [statusFilter, priorityFilter, audienceFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAnnouncements();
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

  const getAudienceLabel = (aud: AnnouncementAudience) => {
    switch (aud) {
      case "ALL":
        return "All Campus";
      case "STUDENTS":
        return "Students Only";
      case "FACULTY":
        return "Faculty & Staff";
      case "EVENT_REGISTRANTS":
        return "Event Registrants";
      case "CLUB_MEMBERS":
        return "Club Members";
      case "COMMITTEE_MEMBERS":
        return "Committee Members";
      default:
        return aud;
    }
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#238A91]/15 text-[#238A91]">
                Institutional Communications
              </span>
            </div>
            <h1 className="text-2xl font-bold font-display text-ef-text flex items-center gap-2">
              <Megaphone className="w-6 h-6 text-[#238A91]" />
              Campus Announcements
            </h1>
            <p className="text-xs text-ef-textMuted mt-0.5">
              Official university notices, campus-wide bulletins, and targeted event broadcasts.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={fetchAnnouncements}
              className="p-2.5 rounded-xl border border-ef-border bg-ef-surface text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              title="Refresh announcements"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>

            {canCreate && (
              <Link
                href="/announcements/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                New Announcement
              </Link>
            )}
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-4 space-y-4 shadow-xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ef-textMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search announcements by title or content..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text focus:outline-none focus:border-ef-teal"
              >
                <option value="ALL">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Drafts</option>
                <option value="SCHEDULED">Scheduled</option>
              </select>

              {/* Priority Filter */}
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text focus:outline-none focus:border-ef-teal"
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent / Critical</option>
                <option value="HIGH">High Priority</option>
                <option value="NORMAL">Normal Priority</option>
                <option value="LOW">Low Priority</option>
              </select>

              {/* Audience Filter */}
              <select
                value={audienceFilter}
                onChange={(e) => setAudienceFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text focus:outline-none focus:border-ef-teal"
              >
                <option value="ALL">All Audiences</option>
                <option value="ALL">All Campus</option>
                <option value="STUDENTS">Students</option>
                <option value="FACULTY">Faculty & Staff</option>
                <option value="EVENT_REGISTRANTS">Event Registrants</option>
                <option value="CLUB_MEMBERS">Club Members</option>
              </select>

              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border text-ef-text border border-ef-border transition-colors"
              >
                Apply
              </button>
            </div>
          </form>
        </div>

        {/* Error Feedback */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={fetchAnnouncements}
              className="underline font-semibold hover:opacity-80"
            >
              Retry
            </button>
          </div>
        )}

        {/* Content State: Loading, Empty, or List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 bg-ef-surface border border-ef-border rounded-2xl animate-pulse"
              />
            ))}
          </div>
        ) : announcements.length === 0 ? (
          <div className="text-center py-16 bg-ef-surface border border-ef-border rounded-2xl p-8 space-y-4 shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#238A91]/10 text-[#238A91] flex items-center justify-center mx-auto">
              <Megaphone className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-ef-text">No Announcements Found</h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                No institutional notices match your current filters. Adjust your search criteria or create a new announcement.
              </p>
            </div>
            {canCreate && (
              <Link
                href="/announcements/new"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                Draft Announcement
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
                        {getAudienceLabel(ann.targetAudience)}
                      </span>

                      {ann.isPublished ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#1B6E4A]/15 text-[#1B6E4A]">
                          <CheckCircle2 className="w-3 h-3" />
                          Published
                        </span>
                      ) : ann.isScheduled ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#9A680C]/15 text-[#9A680C]">
                          <Clock className="w-3 h-3" />
                          Scheduled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border">
                          Draft
                        </span>
                      )}

                      {ann.eventTitle && (
                        <span className="text-[11px] text-ef-textMuted">
                          • Event: <strong className="text-ef-text">{ann.eventTitle}</strong>
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                      {ann.title}
                    </h2>

                    <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
                      {ann.content}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-ef-border/50">
                    <div className="text-right text-[11px] text-ef-textMuted">
                      {ann.publishedAt ? (
                        <div>
                          <span>Published </span>
                          <strong className="text-ef-text">
                            {new Date(ann.publishedAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </strong>
                        </div>
                      ) : (
                        <div>
                          <span>Created </span>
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
                      <span>View Details</span>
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
