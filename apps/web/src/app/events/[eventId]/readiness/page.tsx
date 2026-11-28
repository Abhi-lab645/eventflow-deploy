"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ListChecks,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  RefreshCw,
  Building2,
  CheckSquare,
  Users,
  ShieldAlert,
  ArrowRight,
  Trash2,
  Undo2,
  AlertCircle,
  FileCheck,
} from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { liveOpsClient } from "../../../../lib/live-ops/client";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import {
  ReadinessStatus,
  type EventReadinessChecklistDto,
  type ReadinessSummaryDto,
} from "@eventflow/shared";
import { cn } from "../../../../lib/utils";

export default function EventReadinessPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { user, principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [summary, setSummary] = useState<ReadinessSummaryDto | null>(null);
  const [checklists, setChecklists] = useState<EventReadinessChecklistDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals state
  const [showChecklistModal, setShowChecklistModal] = useState<boolean>(false);
  const [newChecklistName, setNewChecklistName] = useState<string>("");
  const [savingChecklist, setSavingChecklist] = useState<boolean>(false);

  const [showItemModal, setShowItemModal] = useState<boolean>(false);
  const [activeChecklistId, setActiveChecklistId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState<string>("");
  const [itemCategory, setItemCategory] = useState<string>("General");
  const [itemDescription, setItemDescription] = useState<string>("");
  const [itemMandatory, setItemMandatory] = useState<boolean>(true);
  const [savingItem, setSavingItem] = useState<boolean>(false);

  const [verifyingItemId, setVerifyingItemId] = useState<string | null>(null);

  const isOrganizer = Boolean(
    principal?.roles.includes("ORGANIZER") ||
      principal?.roles.includes("UNIVERSITY_ADMIN") ||
      principal?.roles.includes("SUPER_ADMIN") ||
      principal?.permissions.includes("event.update")
  );

  const loadData = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [ev, readinessData] = await Promise.all([
        eventsClient.getEvent(eventId),
        liveOpsClient.getReadiness(eventId),
      ]);
      setEvent(ev);
      setSummary(readinessData.summary);
      setChecklists(readinessData.checklists);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load event readiness data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleCreateChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistName.trim()) return;

    try {
      setSavingChecklist(true);
      await liveOpsClient.createChecklist(eventId, { name: newChecklistName.trim() });
      setNewChecklistName("");
      setShowChecklistModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to create checklist");
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChecklistId || !itemTitle.trim()) return;

    try {
      setSavingItem(true);
      await liveOpsClient.addReadinessItem(eventId, activeChecklistId, {
        title: itemTitle.trim(),
        category: itemCategory.trim() || "General",
        description: itemDescription.trim() || undefined,
        isMandatory: itemMandatory,
      });
      setItemTitle("");
      setItemDescription("");
      setShowItemModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to add item");
    } finally {
      setSavingItem(false);
    }
  };

  const handleVerifyItem = async (itemId: string) => {
    try {
      setVerifyingItemId(itemId);
      await liveOpsClient.verifyReadinessItem(eventId, itemId);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Verification failed");
    } finally {
      setVerifyingItemId(null);
    }
  };

  const handleReopenItem = async (itemId: string) => {
    try {
      setVerifyingItemId(itemId);
      await liveOpsClient.reopenReadinessItem(eventId, itemId);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Reopen failed");
    } finally {
      setVerifyingItemId(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm("Are you sure you want to remove this readiness requirement?")) return;
    try {
      await liveOpsClient.deleteReadinessItem(eventId, itemId);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Delete failed");
    }
  };

  if (loading) {
    return (
      <AppShell title="Event Readiness">
        <div className="max-w-7xl mx-auto py-4 space-y-6">
          <div className="h-40 bg-ef-surface border border-ef-border rounded-2xl motion-safe:animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-ef-surface border border-ef-border rounded-2xl motion-safe:animate-pulse" />
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event) {
    return (
      <AppShell title="Event Readiness">
        <div className="max-w-7xl mx-auto py-8">
          <div className="p-6 rounded-2xl bg-ef-coralSubtle border border-ef-coralBorder text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-ef-coral mx-auto" />
            <h2 className="font-display text-base font-semibold text-ef-text">Readiness Workspace Unavailable</h2>
            <p className="text-xs text-ef-textMuted max-w-md mx-auto">
              {errorMsg || "The event could not be found or you do not have permission to view operational readiness."}
            </p>
            <div className="pt-2">
              <Link
                href={`/events/${eventId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover transition-colors"
              >
                Return to Event Overview
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const hasChecklistItems = (summary?.totalItems ?? 0) > 0;

  return (
    <AppShell title={`Readiness: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* Workspace Header */}
      <EventWorkspaceHeader event={event} activeTab="readiness" canEdit={isOrganizer} />

      {/* Main Title & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display font-semibold text-xl sm:text-2xl text-ef-text">Event Readiness Review</h2>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                summary?.isReady
                  ? "bg-ef-sage text-ef-sageFg border-ef-teal/20"
                  : !hasChecklistItems
                  ? "bg-ef-surfaceSecondary text-ef-textMuted border-ef-border"
                  : summary?.blockers && summary.blockers.length > 0
                  ? "bg-ef-coralSubtle text-ef-coral border-ef-coralBorder"
                  : "bg-ef-sage text-ef-teal border-ef-teal/20"
              )}
            >
              {summary?.isReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>READY FOR OPERATIONS</span>
                </>
              ) : !hasChecklistItems ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>NO CHECKLIST ITEMS (0%)</span>
                </>
              ) : summary?.blockers && summary.blockers.length > 0 ? (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{summary.blockers.length} OPERATIONAL BLOCKERS</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>IN PREPARATION</span>
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-ef-textMuted">
            Verify mandatory pre-flight requirements, monitor active operational blockers, and assess event readiness.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            className="p-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text transition-colors"
            title="Refresh Readiness Telemetry"
          >
            <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
          </button>

          <Link
            href={`/events/${eventId}/live-ops`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors"
          >
            <span>Live Command Center</span>
            <ArrowRight className="w-4 h-4 text-ef-teal" />
          </Link>

          {isOrganizer && (
            <button
              type="button"
              onClick={() => setShowChecklistModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Checklist</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Strip */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Mandatory Progress */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Mandatory Requirements</span>
              <FileCheck className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {summary.completedMandatory} / {summary.totalMandatory}
              </span>
              <span className="text-xs font-bold text-ef-teal">
                {summary.mandatoryCompletionPercent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-ef-surfaceSecondary overflow-hidden">
              <div
                className="h-full bg-ef-teal rounded-full transition-all duration-300"
                style={{ width: `${summary.mandatoryCompletionPercent}%` }}
              />
            </div>
          </div>

          {/* Card 2: Overall Item Progress */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Overall Preparation</span>
              <ListChecks className="w-4 h-4 text-ef-textMuted" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {summary.completedItems} / {summary.totalItems}
              </span>
              <span className="text-xs font-bold text-ef-textMuted">
                {summary.overallCompletionPercent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-ef-surfaceSecondary overflow-hidden">
              <div
                className="h-full bg-ef-textMuted rounded-full transition-all duration-300"
                style={{ width: `${summary.overallCompletionPercent}%` }}
              />
            </div>
          </div>

          {/* Card 3: Active Blockers */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Operational Blockers</span>
              <ShieldAlert className="w-4 h-4 text-[#E05828]" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {summary.blockers.length}
              </span>
              <span
                className={cn(
                  "text-xs font-bold",
                  summary.blockers.length === 0 ? "text-[#1B6E4A]" : "text-[#E05828]"
                )}
              >
                {summary.blockers.length === 0 ? "All Clear" : "Action Needed"}
              </span>
            </div>
            <p className="text-[11px] text-ef-textMuted">
              Unresolved mandatory items, incidents, or overdue tasks.
            </p>
          </div>

          {/* Card 4: Staff on Duty */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Assigned Event Staff</span>
              <Users className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {summary.staffCoverage.totalStaff}
              </span>
              <span className="text-xs font-bold text-ef-teal">
                {summary.staffCoverage.activeDuties.length} Duties
              </span>
            </div>
            <p className="text-[11px] text-ef-textMuted">
              Volunteers and operators with active event responsibilities.
            </p>
          </div>
        </div>
      )}

      {/* Critical Blockers Alert Strip */}
      {summary && summary.blockers.length > 0 && (
        <div className="p-5 rounded-2xl border border-[#E05828]/30 bg-[#E05828]/5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-[#E05828]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Critical Operational Blockers Requiring Attention ({summary.blockers.length})</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary.blockers.map((blocker, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-ef-surface border border-ef-border flex items-start justify-between gap-3 shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E05828]/10 text-[#E05828]">
                      {blocker.type.replace("_", " ")}
                    </span>
                    <span className="text-xs font-bold text-ef-text">{blocker.title}</span>
                  </div>
                  {blocker.details && (
                    <p className="text-[11px] text-ef-textMuted">{blocker.details}</p>
                  )}
                </div>

                {blocker.linkUrl && (
                  <Link
                    href={blocker.linkUrl}
                    className="p-1.5 rounded-lg border border-ef-border hover:bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text transition-colors shrink-0"
                    title="Inspect Blocker"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cross-Module Health Overview */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Tasks Summary */}
          <div className="p-4 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-text">
              <span className="flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-ef-teal" />
                <span>Preparation Tasks</span>
              </span>
              <Link
                href={`/events/${eventId}/tasks`}
                className="text-[11px] text-ef-teal font-semibold hover:underline"
              >
                Task Board →
              </Link>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded bg-ef-surfaceSecondary text-ef-text">
                Total: <b>{summary.taskSummary.total}</b>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#1B6E4A]/10 text-[#1B6E4A]">
                Done: <b>{summary.taskSummary.completed}</b>
              </span>
              {summary.taskSummary.overdue > 0 && (
                <span className="px-2 py-0.5 rounded bg-[#E05828]/10 text-[#E05828] font-bold">
                  Overdue: {summary.taskSummary.overdue}
                </span>
              )}
            </div>
          </div>

          {/* Venue Status */}
          <div className="p-4 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-text">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-ef-teal" />
                <span>Venue Reservation</span>
              </span>
              <span
                className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded",
                  summary.venueStatus.venueName
                    ? summary.venueStatus.isConfirmed
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A]"
                      : "bg-[#E05828]/10 text-[#E05828]"
                    : event?.eventType === "ONLINE"
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A]"
                      : "bg-ef-surfaceSecondary text-ef-textMuted"
                )}
              >
                {summary.venueStatus.bookingStatus ||
                  (summary.venueStatus.venueName
                    ? summary.venueStatus.isConfirmed
                      ? "Confirmed"
                      : "Unconfirmed"
                    : event?.eventType === "ONLINE"
                      ? "Virtual Event"
                      : "Unassigned")}
              </span>
            </div>
            <p className="text-xs text-ef-textMuted truncate">
              {summary.venueStatus.venueName ||
                (event?.eventType === "ONLINE"
                  ? "Online / Virtual Venue"
                  : "No campus venue assigned yet")}
            </p>
          </div>

          {/* Attendee Registrations */}
          <div className="p-4 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-text">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-ef-teal" />
                <span>Registrations & Attendance</span>
              </span>
              <span className="text-[11px] font-bold text-ef-teal">
                {summary.attendanceStats.checkInRatePercent}% Check-In
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded bg-ef-surfaceSecondary text-ef-text">
                Registered: <b>{summary.attendanceStats.totalRegistrations}</b>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#1B6E4A]/10 text-[#1B6E4A]">
                Checked-In: <b>{summary.attendanceStats.totalCheckedIn}</b>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Readiness Checklists Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-ef-text">Readiness Checklists</h2>
          {isOrganizer && (
            <button
              type="button"
              onClick={() => setShowChecklistModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-teal hover:text-ef-tealDark transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Checklist</span>
            </button>
          )}
        </div>

        {checklists.length === 0 ? (
          <div className="p-8 text-center bg-ef-surface border border-ef-border rounded-2xl space-y-3 shadow-xs">
            <ListChecks className="w-8 h-8 text-ef-textMuted mx-auto" />
            <h3 className="font-display font-bold text-base text-ef-text">No Checklists Created Yet</h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              Create an operational checklist (e.g. Stage & AV, Safety & Security, Staffing) to verify pre-flight requirements.
            </p>
            {isOrganizer && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowChecklistModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Checklist</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {checklists.map((cl) => {
              const allMandatoryDone =
                cl.mandatoryItems > 0 && cl.completedMandatoryItems === cl.mandatoryItems;

              return (
                <div
                  key={cl.id}
                  className="bg-ef-surface border border-ef-border rounded-2xl shadow-xs overflow-hidden"
                >
                  {/* Checklist Header */}
                  <div className="p-4 sm:p-5 border-b border-ef-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-ef-surfaceSecondary/40">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-display font-bold text-base text-ef-text">{cl.name}</h3>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-[10px] font-bold border",
                            cl.status === ReadinessStatus.COMPLETED
                              ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/30"
                              : cl.status === ReadinessStatus.READY
                              ? "bg-ef-teal/10 text-ef-teal border-ef-teal/30"
                              : "bg-ef-surfaceSecondary text-ef-textMuted border-ef-border"
                          )}
                        >
                          {cl.status}
                        </span>
                      </div>
                      <p className="text-xs text-ef-textMuted">
                        Mandatory: {cl.completedMandatoryItems} / {cl.mandatoryItems} verified • Total: {cl.completedItems} / {cl.totalItems} completed
                      </p>
                    </div>

                    {isOrganizer && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChecklistId(cl.id);
                          setShowItemModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors self-start sm:self-auto"
                      >
                        <Plus className="w-3.5 h-3.5 text-ef-teal" />
                        <span>Add Item</span>
                      </button>
                    )}
                  </div>

                  {/* Items List */}
                  {cl.items.length === 0 ? (
                    <div className="p-6 text-center text-xs text-ef-textMuted">
                      No requirements added to this checklist yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-ef-border">
                      {cl.items.map((item) => {
                        const isVerifying = verifyingItemId === item.id;

                        return (
                          <div
                            key={item.id}
                            className={cn(
                              "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors",
                              item.isCompleted ? "bg-ef-surface/40" : "bg-ef-surface"
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div className="pt-0.5">
                                {item.isCompleted ? (
                                  <CheckCircle2 className="w-4 h-4 text-[#1B6E4A] shrink-0" />
                                ) : item.isMandatory ? (
                                  <AlertCircle className="w-4 h-4 text-[#E05828] shrink-0" />
                                ) : (
                                  <Clock className="w-4 h-4 text-ef-textMuted shrink-0" />
                                )}
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={cn(
                                      "text-sm font-semibold",
                                      item.isCompleted ? "text-ef-text line-through opacity-75" : "text-ef-text"
                                    )}
                                  >
                                    {item.title}
                                  </span>

                                  {item.isMandatory && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E05828]/10 text-[#E05828]">
                                      Mandatory
                                    </span>
                                  )}

                                  {item.category && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-ef-surfaceSecondary border border-ef-border text-ef-textMuted">
                                      {item.category}
                                    </span>
                                  )}
                                </div>

                                {item.description && (
                                  <p className="text-xs text-ef-textMuted">{item.description}</p>
                                )}

                                {item.isCompleted && item.verifiedByName && (
                                  <p className="text-[11px] text-[#1B6E4A] font-medium">
                                    Verified by {item.verifiedByName} on{" "}
                                    {new Date(item.verifiedAt || item.updatedAt).toLocaleDateString()}{" "}
                                    at{" "}
                                    {new Date(item.verifiedAt || item.updatedAt).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                              {item.isCompleted ? (
                                isOrganizer && (
                                  <button
                                    type="button"
                                    onClick={() => handleReopenItem(item.id)}
                                    disabled={isVerifying}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-ef-border hover:bg-ef-surfaceSecondary text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors disabled:opacity-50"
                                    title="Reopen item"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                    <span>Reopen</span>
                                  </button>
                                )
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleVerifyItem(item.id)}
                                  disabled={isVerifying}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-ef-teal hover:bg-ef-tealDark text-white text-xs font-semibold transition-colors disabled:opacity-50 shadow-xs"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{isVerifying ? "Verifying..." : "Verify & Complete"}</span>
                                </button>
                              )}

                              {isOrganizer && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="p-1.5 rounded-lg border border-transparent hover:border-ef-border text-ef-textMuted hover:text-[#E05828] transition-colors"
                                  title="Delete item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: New Checklist */}
      {showChecklistModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-ef-surface border border-ef-border rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-ef-text">Create Readiness Checklist</h3>
            <p className="text-xs text-ef-textMuted">
              Group related pre-event requirements (e.g. Stage & AV, Volunteer Logistics, Emergency Safety).
            </p>

            <form onSubmit={handleCreateChecklist} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Checklist Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stage Sound & Lighting Pre-Flight"
                  value={newChecklistName}
                  onChange={(e) => setNewChecklistName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChecklistModal(false)}
                  className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChecklist || !newChecklistName.trim()}
                  className="px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors disabled:opacity-50"
                >
                  {savingChecklist ? "Creating..." : "Create Checklist"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Item */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-ef-surface border border-ef-border rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-ef-text">Add Readiness Requirement</h3>

            <form onSubmit={handleAddItem} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Requirement Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Verify Backup Generator & Fuel Level"
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ef-text mb-1">Category</label>
                  <select
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                  >
                    <option value="General">General</option>
                    <option value="Venue & Facilities">Venue & Facilities</option>
                    <option value="Audio & Visual">Audio & Visual</option>
                    <option value="Technical Equipment">Technical Equipment</option>
                    <option value="Staffing & Roles">Staffing & Roles</option>
                    <option value="Registration & Desk">Registration & Desk</option>
                    <option value="Safety & Emergency">Safety & Emergency</option>
                    <option value="Finance & Approvals">Finance & Approvals</option>
                  </select>
                </div>

                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemMandatory}
                      onChange={(e) => setItemMandatory(e.target.checked)}
                      className="w-4 h-4 rounded text-ef-teal focus:ring-ef-teal"
                    />
                    <span className="text-xs font-bold text-ef-text">Mandatory Pre-Flight</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional details, contacts, or acceptance standards"
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem || !itemTitle.trim()}
                  className="px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors disabled:opacity-50"
                >
                  {savingItem ? "Adding..." : "Add Requirement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </AppShell>
  );
}
