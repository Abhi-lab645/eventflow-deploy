"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Edit,
  ArrowLeft,
  CalendarDays,
  Mic2,
  FileText,
  Building2,
  CheckCircle2,
  CheckSquare,
  Wallet,
  Receipt,
  BookOpen,
  Megaphone,
  ListChecks,
  Activity,
  AlertTriangle,
  Radio,
  Trophy,
  Award,
  Scroll,
  MessageSquare,
  BarChart3,
  FileCheck2,
  Scale,
  Flag,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge } from "../ui/StatusBadge";
import { type EventDetailItem } from "../../lib/events/client";
import { useAuth } from "../../hooks/useAuth";
import { getVisibleEventTabs, type EventTabId } from "../../lib/auth/capabilities";

const TAB_ICON_MAP: Record<EventTabId, LucideIcon> = {
  overview: FileText,
  schedule: CalendarDays,
  sessions: Mic2,
  proposal: FileText,
  teams: Users,
  staff: CheckCircle2,
  tasks: CheckSquare,
  announcements: Megaphone,
  budget: Wallet,
  expenses: Receipt,
  ledger: BookOpen,
  readiness: ListChecks,
  "live-ops": Activity,
  incidents: AlertTriangle,
  updates: Radio,
  competition: Trophy,
  judging: Award,
  results: Trophy,
  certificates: Scroll,
  feedback: MessageSquare,
  "post-event": Flag,
  analytics: BarChart3,
  reports: FileCheck2,
  reconciliation: Scale,
  edit: Edit,
};

function useHeaderAuth() {
  try {
    return useAuth();
  } catch {
    return null;
  }
}

interface EventWorkspaceHeaderProps {
  event: EventDetailItem;
  activeTab:
    | "overview"
    | "schedule"
    | "sessions"
    | "edit"
    | "proposal"
    | "teams"
    | "staff"
    | "tasks"
    | "budget"
    | "expenses"
    | "ledger"
    | "announcements"
    | "readiness"
    | "live-ops"
    | "incidents"
    | "updates"
    | "competition"
    | "judging"
    | "results"
    | "certificates"
    | "feedback"
    | "post-event"
    | "analytics"
    | "reports"
    | "reconciliation";
  canEdit?: boolean;
}

export function EventWorkspaceHeader({
  event,
  activeTab,
  canEdit = false,
}: EventWorkspaceHeaderProps) {
  const pathname = usePathname();
  const auth = useHeaderAuth();
  const eventId = event.id;
  const principal = auth?.principal ?? null;
  const tabs = getVisibleEventTabs(event, principal, canEdit).map((tab) => ({
    ...tab,
    icon: TAB_ICON_MAP[tab.id] ?? FileText,
  }));

  const startDate = new Date(event.startTime);
  const endDate = new Date(event.endTime);

  const formattedDate = startDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const formattedTime = `${startDate.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })} - ${endDate.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })}`;

  const categoryCode = event.category?.code?.toUpperCase() || "";
  const categoryName = event.category?.name?.toLowerCase() || "";
  let defaultBanner: string | null = null;
  if (categoryCode.includes("CULTUR") || categoryName.includes("cultur") || categoryName.includes("art")) {
    defaultBanner = "/events/cultural-performing-arts.jpg";
  } else if (
    categoryCode.includes("TECH") ||
    categoryCode.includes("HACK") ||
    categoryName.includes("tech") ||
    categoryName.includes("hack")
  ) {
    defaultBanner = "/events/technical-hackathons.jpg";
  }
  const bannerSrc = event.bannerUrl || defaultBanner;

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/events"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Events Catalog</span>
        </Link>

        <div className="flex items-center gap-2.5">
          {canEdit && activeTab !== "edit" && (
            <Link
              href={`/events/${eventId}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
            >
              <Edit className="w-3.5 h-3.5 text-ef-textMuted" />
              <span>Edit Details</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Workspace Header Card */}
      <div className="bg-ef-surface border border-ef-border rounded-[18px] overflow-hidden shadow-xs">
        {/* Banner Strip */}
        <div className="relative h-24 sm:h-32 w-full bg-ef-surfaceSecondary border-b border-ef-border overflow-hidden">
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-ef-surfaceSecondary flex items-center justify-center">
              <Calendar className="w-8 h-8 text-ef-textMuted/40" />
            </div>
          )}

          {/* Badges Overlay */}
          <div className="absolute top-3 left-4 flex items-center gap-2">
            <StatusBadge status={event.status} size="sm" />
            {event.category && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-ef-surface text-ef-text border border-ef-border shadow-xs">
                {event.category.name}
              </span>
            )}
          </div>
        </div>

        {/* Content & Metadata */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="font-display font-semibold text-xl sm:text-2xl text-ef-text tracking-tight">
              {event.title}
            </h1>
            {event.shortDescription && (
              <p className="text-xs sm:text-sm text-ef-textMuted line-clamp-2 max-w-3xl">
                {event.shortDescription}
              </p>
            )}
          </div>

          {/* Compact Metadata Chips */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-ef-textMuted pt-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ef-surfaceSecondary font-medium text-ef-text tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-ef-teal" />
              <span>{formattedDate}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ef-surfaceSecondary font-medium text-ef-text tabular-nums">
              <Clock className="w-3.5 h-3.5 text-ef-teal" />
              <span>{formattedTime}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ef-surfaceSecondary font-medium text-ef-text">
              <MapPin className="w-3.5 h-3.5 text-ef-teal" />
              <span>{event.campus ? event.campus.name : "Main Campus"}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ef-surfaceSecondary font-medium text-ef-text tabular-nums">
              <Users className="w-3.5 h-3.5 text-ef-teal" />
              <span>{event.maxCapacity ? `${event.maxCapacity.toLocaleString()} max` : "Open capacity"}</span>
            </div>

            {event.club && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ef-surfaceSecondary font-medium text-ef-text">
                <Building2 className="w-3.5 h-3.5 text-ef-teal" />
                <span>{event.club.name}</span>
              </div>
            )}
          </div>

          {/* Sub-navigation Tabs Strip */}
          <nav
            aria-label="Event workspace sections"
            className="pt-3 border-t border-ef-border flex items-center md:flex-wrap gap-1.5 overflow-x-auto md:overflow-visible scrollbar-none pb-0.5"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-ef-sage text-ef-teal font-semibold border border-ef-teal/20"
                      : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? "text-ef-teal" : "text-ef-textMuted"}`} />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
