"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  MapPin,
  Plus,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Edit2,
  Trash2,
  AlertTriangle,
  Loader2,
  AlertCircle,
  X,
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import {
  eventsClient,
  type EventDetailItem,
  type ScheduleItem,
  type ScheduleConflictReport,
  EventApiError,
} from "../../../../lib/events/client";

export default function EventSchedulePage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [conflictReport, setConflictReport] = useState<ScheduleConflictReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // View mode: "agenda" (list) vs "timeline" (chronological visual)
  const [viewMode, setViewMode] = useState<"agenda" | "timeline">("agenda");

  // Selected Day Filter: "all" or ISO date string (YYYY-MM-DD)
  const [selectedDay, setSelectedDay] = useState<string>("all");

  // Drag and drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<ScheduleItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form fields for Add/Edit
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formStartTime, setFormStartTime] = useState("");
  const [formEndTime, setFormEndTime] = useState("");
  const [formVenueNotes, setFormVenueNotes] = useState("");

  const canEdit =
    Boolean(event) &&
    (event?.status === "DRAFT" || event?.status === "APPROVED") &&
    (principal?.permissions?.includes("event.update") ||
      principal?.roles?.some((r) => ["ORGANIZER", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase())));

  // Load data
  useEffect(() => {
    async function loadData() {
      if (!eventIdOrSlug) return;
      try {
        setLoading(true);
        setErrorMsg(null);
        const eventData = await eventsClient.getEvent(eventIdOrSlug);
        setEvent(eventData);

        const [items, conflicts] = await Promise.all([
          eventsClient.getSchedule(eventData.id),
          eventsClient.getConflicts(eventData.id).catch(() => null),
        ]);
        setScheduleItems(items || []);
        setConflictReport(conflicts);
      } catch (err: any) {
        console.error("Failed to load schedule data", err);
        setErrorMsg(err?.message || "Failed to load event schedule.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [eventIdOrSlug]);

  // Derive unique days from the event and schedule items
  const daysList = useMemo(() => {
    if (!event) return [];
    const daySet = new Set<string>();

    const start = new Date(event.startTime);
    const end = new Date(event.endTime);

    // Event span days
    const cur = new Date(start);
    cur.setHours(0, 0, 0, 0);
    const endBoundary = new Date(end);
    endBoundary.setHours(0, 0, 0, 0);

    while (cur <= endBoundary) {
      const dayIso = cur.toISOString().split("T")[0];
      if (dayIso) daySet.add(dayIso);
      cur.setDate(cur.getDate() + 1);
    }

    // Include any schedule items days
    scheduleItems.forEach((item) => {
      const d = item.startTime.split("T")[0];
      if (d) daySet.add(d);
    });

    return Array.from(daySet).sort();
  }, [event, scheduleItems]);

  // Filter items by selected day
  const filteredItems = useMemo(() => {
    if (selectedDay === "all") return scheduleItems;
    return scheduleItems.filter((item) => item.startTime.startsWith(selectedDay));
  }, [scheduleItems, selectedDay]);

  // Format duration helper
  const getDuration = (startTime: string, endTime: string) => {
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();
    const mins = Math.round((end - start) / 60000);
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs} hr`;
  };

  // Open modal for Create
  const handleOpenCreateModal = () => {
    if (!event) return;
    setEditingItem(null);
    setFormTitle("");
    setFormDescription("");
    setFormVenueNotes("");
    setModalError(null);

    // Default times within event bounds
    const baseStart = new Date(event.startTime);
    let defaultStart = new Date(baseStart);
    if (scheduleItems.length > 0) {
      const lastItem = scheduleItems[scheduleItems.length - 1];
      if (lastItem) {
        defaultStart = new Date(lastItem.endTime);
      }
    }
    let defaultEnd = new Date(defaultStart.getTime() + 60 * 60000);

    // If defaultEnd exceeds event.endTime, cap it
    const eventEnd = new Date(event.endTime);
    if (defaultEnd > eventEnd) {
      defaultStart = new Date(event.startTime);
      defaultEnd = new Date(Math.min(defaultStart.getTime() + 60 * 60000, eventEnd.getTime()));
    }

    const startLocal = new Date(defaultStart.getTime() - defaultStart.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    const endLocal = new Date(defaultEnd.getTime() - defaultEnd.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormStartTime(startLocal);
    setFormEndTime(endLocal);
    setIsModalOpen(true);
  };

  // Open modal for Edit
  const handleOpenEditModal = (item: ScheduleItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormDescription(item.description || "");
    setFormVenueNotes(item.venueNotes || "");
    setModalError(null);

    const sD = new Date(item.startTime);
    const startLocal = new Date(sD.getTime() - sD.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    const eD = new Date(item.endTime);
    const endLocal = new Date(eD.getTime() - eD.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormStartTime(startLocal);
    setFormEndTime(endLocal);
    setIsModalOpen(true);
  };

  // Handle Save Item (Create or Update)
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setModalError(null);

    if (!formTitle.trim()) {
      setModalError("Title is required.");
      return;
    }

    const startDate = new Date(formStartTime);
    const endDate = new Date(formEndTime);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      setModalError("Please provide valid start and end dates/times.");
      return;
    }

    if (startDate >= endDate) {
      setModalError("Start time must precede end time.");
      return;
    }

    // Boundary check
    const eventStart = new Date(event.startTime);
    const eventEnd = new Date(event.endTime);
    if (startDate < eventStart || endDate > eventEnd) {
      setModalError(
        `Schedule item must fall within the event duration (${eventStart.toLocaleDateString()} ${eventStart.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} to ${eventEnd.toLocaleDateString()} ${eventEnd.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}).`,
      );
      return;
    }

    try {
      setModalLoading(true);

      if (editingItem) {
        // Update existing item
        const updated = await eventsClient.updateScheduleItem(event.id, editingItem.id, {
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          venueNotes: formVenueNotes.trim() || null,
        });

        setScheduleItems((prev) =>
          prev.map((it) => (it.id === updated.id ? updated : it)),
        );
        setFeedbackMsg(`Updated "${updated.title}" successfully.`);
      } else {
        // Create new item
        const created = await eventsClient.createScheduleItem(event.id, {
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          venueNotes: formVenueNotes.trim() || null,
        });

        setScheduleItems((prev) => [...prev, created]);
        setFeedbackMsg(`Added "${created.title}" to agenda.`);
      }

      // Refresh conflict report
      eventsClient.getConflicts(event.id).then(setConflictReport).catch(() => {});

      setIsModalOpen(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      console.error("Failed to save schedule item", err);
      setModalError(err?.message || "Failed to save schedule item.");
    } finally {
      setModalLoading(false);
    }
  };

  // Handle Delete Item
  const handleConfirmDelete = async () => {
    if (!event || !deletingItem) return;
    try {
      setModalLoading(true);
      await eventsClient.deleteScheduleItem(event.id, deletingItem.id);
      setScheduleItems((prev) => prev.filter((it) => it.id !== deletingItem.id));
      setFeedbackMsg(`Deleted "${deletingItem.title}".`);
      setDeletingItem(null);

      // Refresh conflicts
      eventsClient.getConflicts(event.id).then(setConflictReport).catch(() => {});

      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      console.error("Failed to delete schedule item", err);
      setErrorMsg(err?.message || "Failed to delete schedule item.");
    } finally {
      setModalLoading(false);
    }
  };

  // Reorder helper function
  const applyReorder = async (newItems: ScheduleItem[]) => {
    if (!event) return;
    setScheduleItems(newItems);
    try {
      setIsReordering(true);
      const itemIds = newItems.map((it) => it.id);
      const reordered = await eventsClient.reorderScheduleItems(event.id, itemIds);
      setScheduleItems(reordered);
    } catch (err: any) {
      console.error("Failed to persist reorder", err);
      setErrorMsg("Failed to save reordered agenda.");
      // Reload authoritative order
      eventsClient.getSchedule(event.id).then(setScheduleItems).catch(() => {});
    } finally {
      setIsReordering(false);
    }
  };

  // Move item Up in list
  const handleMoveUp = (index: number) => {
    if (index <= 0 || index >= scheduleItems.length) return;
    const items = [...scheduleItems];
    const prevItem = items[index - 1];
    const currItem = items[index];
    if (!prevItem || !currItem) return;
    items[index - 1] = currItem;
    items[index] = prevItem;
    applyReorder(items);
  };

  // Move item Down in list
  const handleMoveDown = (index: number) => {
    if (index < 0 || index >= scheduleItems.length - 1) return;
    const items = [...scheduleItems];
    const nextItem = items[index + 1];
    const currItem = items[index];
    if (!nextItem || !currItem) return;
    items[index + 1] = currItem;
    items[index] = nextItem;
    applyReorder(items);
  };

  // HTML5 Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    const items = [...scheduleItems];
    const draggedItem = items[draggedIndex];
    if (!draggedItem) return;
    items.splice(draggedIndex, 1);
    items.splice(index, 0, draggedItem);
    setDraggedIndex(index);
    setScheduleItems(items);
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null) {
      applyReorder(scheduleItems);
    }
    setDraggedIndex(null);
  };

  if (loading) {
    return (
      <AppShell title="Agenda Builder">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">
            Loading authoritative agenda and timeline records...
          </span>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event) {
    return (
      <AppShell title="Event Not Found">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-10 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">
            Unable to Load Agenda
          </h2>
          <p className="text-xs text-ef-textMuted">
            {errorMsg || "The requested event could not be found."}
          </p>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            <span>Return to Events Catalog</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={`Agenda: ${event.title}`}>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Workspace Sub-Navigation Header */}
        <EventWorkspaceHeader
          event={event}
          activeTab="schedule"
          canEdit={Boolean(canEdit)}
        />

        {/* Feedback Alert */}
        {feedbackMsg && (
          <div className="p-3.5 rounded-xl bg-ef-sage border border-ef-teal/30 flex items-center justify-between text-xs text-ef-teal font-medium shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-ef-teal shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
            <button
              onClick={() => setFeedbackMsg(null)}
              className="text-ef-teal hover:opacity-70 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Schedule Conflicts Alert Banner */}
        {conflictReport?.hasConflicts && conflictReport.conflicts.length > 0 && (
          <div className="p-4 rounded-[16px] bg-ef-peach/40 border border-ef-peachFg/30 space-y-2">
            <div className="flex items-center gap-2 text-ef-peachFg font-bold text-xs uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-ef-peachFg shrink-0" />
              <span>
                {conflictReport.conflicts.length} Overlapping{" "}
                {conflictReport.conflicts.length === 1 ? "Activity" : "Activities"} Detected
              </span>
            </div>
            <p className="text-xs text-ef-textMuted">
              Some schedule slots run concurrently. Verify venue capacity and logistical alignment.
            </p>
            <div className="space-y-1.5 pt-1">
              {conflictReport.conflicts.map((conf, i) => (
                <div
                  key={i}
                  className="text-[11px] text-ef-text bg-ef-surface/80 px-3 py-1.5 rounded-lg border border-ef-border flex items-center justify-between"
                >
                  <span className="font-semibold">{conf.message}</span>
                  <span className="text-[10px] font-bold text-ef-peachFg uppercase px-2 py-0.5 rounded bg-ef-peach">
                    {conf.severity}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Controls & Filter Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Left: View Mode Toggle & Day Chips */}
          <div className="flex flex-wrap items-center gap-3">
            {/* View Switcher: Agenda List vs Visual Timeline */}
            <div className="inline-flex p-1 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode("agenda")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === "agenda"
                    ? "bg-ef-surface text-ef-text shadow-xs font-bold"
                    : "text-ef-textMuted hover:text-ef-text"
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5 text-ef-teal" />
                <span>Agenda List</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("timeline")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === "timeline"
                    ? "bg-ef-surface text-ef-text shadow-xs font-bold"
                    : "text-ef-textMuted hover:text-ef-text"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-ef-teal" />
                <span>Visual Timeline</span>
              </button>
            </div>

            {/* Day Selector Chips (if event spans multiple days) */}
            {daysList.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                <button
                  type="button"
                  onClick={() => setSelectedDay("all")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedDay === "all"
                      ? "bg-ef-sage text-ef-teal border border-ef-teal/30"
                      : "bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text border border-ef-border"
                  }`}
                >
                  All Days ({scheduleItems.length})
                </button>

                {daysList.map((dayStr, idx) => {
                  const dObj = new Date(dayStr + "T00:00:00");
                  const formatted = dObj.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  });
                  return (
                    <button
                      key={dayStr}
                      type="button"
                      onClick={() => setSelectedDay(dayStr)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        selectedDay === dayStr
                          ? "bg-ef-sage text-ef-teal border border-ef-teal/30"
                          : "bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text border border-ef-border"
                      }`}
                    >
                      Day {idx + 1} ({formatted})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Add Item Action Button */}
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-bold shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Schedule Item</span>
            </button>
          )}
        </div>

        {/* View Mode 1: Agenda Builder (Interactive Drag & Drop List) */}
        {viewMode === "agenda" && (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ef-border">
              <div>
                <h3 className="font-display font-bold text-base text-ef-text">
                  Event Sequence & Milestones
                </h3>
                <p className="text-xs text-ef-textMuted">
                  {canEdit
                    ? "Drag items by handle or use move buttons to adjust sequence order."
                    : "Authoritative chronological schedule items."}
                </p>
              </div>

              {isReordering && (
                <div className="inline-flex items-center gap-1.5 text-xs text-ef-teal font-semibold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving sequence...</span>
                </div>
              )}
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-16 px-4 text-center rounded-2xl bg-ef-surfaceSecondary/50 border border-dashed border-ef-border space-y-3">
                <CalendarDays className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
                <h4 className="text-sm font-bold text-ef-text">No Agenda Items Scheduled</h4>
                <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                  Add chronological events, keynote speakers, technical breakouts, networking
                  lunches, and team presentations.
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleOpenCreateModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-bold hover:bg-ef-primaryHover shadow-xs transition-colors mt-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create First Schedule Slot</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item, index) => {
                  const sTime = new Date(item.startTime);
                  const eTime = new Date(item.endTime);
                  const durationStr = getDuration(item.startTime, item.endTime);

                  return (
                    <div
                      key={item.id}
                      draggable={Boolean(canEdit && selectedDay === "all")}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-ef-surfaceSecondary border transition-all ${
                        draggedIndex === index
                          ? "border-ef-teal ring-2 ring-ef-teal/20 opacity-70"
                          : "border-ef-border hover:border-ef-teal/40"
                      }`}
                    >
                      {/* Left: Sequence Badge + Drag Handle + Content */}
                      <div className="flex items-start gap-3">
                        {canEdit && selectedDay === "all" && (
                          <div
                            className="cursor-grab active:cursor-grabbing p-1 text-ef-textMuted hover:text-ef-text shrink-0 mt-0.5"
                            title="Drag to reorder"
                          >
                            <GripVertical className="w-4 h-4" />
                          </div>
                        )}

                        <span className="w-6 h-6 rounded-lg bg-ef-surface border border-ef-border text-xs font-bold text-ef-teal flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          {item.sequenceOrder || index + 1}
                        </span>

                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-ef-text">{item.title}</h4>
                          {item.description && (
                            <p className="text-xs text-ef-textMuted line-clamp-2 max-w-xl">
                              {item.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {item.venueNotes && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ef-textMuted bg-ef-surface px-2 py-0.5 rounded border border-ef-border">
                                <MapPin className="w-3 h-3 text-ef-teal shrink-0" />
                                <span>{item.venueNotes}</span>
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ef-teal bg-ef-sage px-2 py-0.5 rounded">
                              <Clock className="w-3 h-3 text-ef-teal shrink-0" />
                              <span>{durationStr}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Time Boundaries + Actions */}
                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-ef-border/60">
                        {/* Time badges */}
                        <div className="text-right">
                          <div className="text-xs font-bold text-ef-text">
                            {sTime.toLocaleTimeString("en-US", {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </div>
                          <div className="text-[11px] text-ef-textMuted">
                            {eTime.toLocaleTimeString("en-US", {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </div>
                          {daysList.length > 1 && (
                            <div className="text-[10px] text-ef-textMuted/70">
                              {sTime.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            </div>
                          )}
                        </div>

                        {/* Action Controls */}
                        {canEdit && (
                          <div className="flex items-center gap-1 bg-ef-surface border border-ef-border rounded-lg p-0.5 shadow-xs">
                            {/* Accessible Reorder Buttons */}
                            {selectedDay === "all" && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveUp(index)}
                                  className="p-1.5 text-ef-textMuted hover:text-ef-teal disabled:opacity-30 disabled:hover:text-ef-textMuted rounded transition-colors"
                                  title="Move Up"
                                  aria-label="Move Up"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === filteredItems.length - 1}
                                  onClick={() => handleMoveDown(index)}
                                  className="p-1.5 text-ef-textMuted hover:text-ef-teal disabled:opacity-30 disabled:hover:text-ef-textMuted rounded transition-colors"
                                  title="Move Down"
                                  aria-label="Move Down"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(item)}
                              className="p-1.5 text-ef-textMuted hover:text-ef-teal rounded transition-colors"
                              title="Edit item"
                              aria-label="Edit item"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => setDeletingItem(item)}
                              className="p-1.5 text-ef-textMuted hover:text-ef-destructive rounded transition-colors"
                              title="Delete item"
                              aria-label="Delete item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* View Mode 2: Visual Chronological Timeline */}
        {viewMode === "timeline" && (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-6">
            <div>
              <h3 className="font-display font-bold text-base text-ef-text">
                Visual Event Timeline
              </h3>
              <p className="text-xs text-ef-textMuted">
                Chronological timeline with duration blocks and pastel semantic tokens.
              </p>
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-ef-textMuted">
                No schedule items to display on the timeline.
              </div>
            ) : (
              <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:top-2 before:bottom-2 before:left-[11px] sm:before:left-[15px] before:w-[2px] before:bg-ef-border">
                {filteredItems.map((item, index) => {
                  const sTime = new Date(item.startTime);
                  const eTime = new Date(item.endTime);
                  const durationStr = getDuration(item.startTime, item.endTime);

                  // Cyclic pastel accents from design tokens
                  const pastelAccents = [
                    { bg: "bg-ef-sage", border: "border-ef-teal/30", text: "text-ef-teal" },
                    { bg: "bg-ef-lavender", border: "border-ef-lavenderFg/30", text: "text-ef-lavenderFg" },
                    { bg: "bg-ef-powder", border: "border-ef-powderFg/30", text: "text-ef-powderFg" },
                    { bg: "bg-ef-peach", border: "border-ef-peachFg/30", text: "text-ef-peachFg" },
                  ];
                  const accent = pastelAccents[index % pastelAccents.length] || pastelAccents[0]!;

                  return (
                    <div key={item.id} className="relative group">
                      {/* Timeline Node Dot */}
                      <div
                        className={`absolute -left-[19px] sm:-left-[23px] top-1.5 w-4 h-4 rounded-full border-2 bg-ef-surface ${accent.border} flex items-center justify-center`}
                      >
                        <div className={`w-1.5 h-1.5 rounded-full ${accent.bg}`} />
                      </div>

                      {/* Timeline Card */}
                      <div
                        className={`p-4 rounded-xl border ${accent.border} ${accent.bg}/30 hover:bg-ef-surfaceSecondary transition-colors space-y-2`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${accent.bg} ${accent.text}`}
                            >
                              Slot {item.sequenceOrder || index + 1}
                            </span>
                            <span className="text-xs font-bold text-ef-text">{item.title}</span>
                          </div>

                          <div className="flex items-center gap-2 text-xs font-semibold text-ef-textMuted">
                            <Clock className="w-3.5 h-3.5 text-ef-teal shrink-0" />
                            <span>
                              {sTime.toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}{" "}
                              –{" "}
                              {eTime.toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </span>
                            <span className="text-[11px] font-bold text-ef-teal">
                              ({durationStr})
                            </span>
                          </div>
                        </div>

                        {item.description && (
                          <p className="text-xs text-ef-textMuted leading-relaxed">
                            {item.description}
                          </p>
                        )}

                        {item.venueNotes && (
                          <div className="flex items-center gap-1.5 text-[11px] text-ef-textMuted pt-1">
                            <MapPin className="w-3.5 h-3.5 text-ef-teal shrink-0" />
                            <span>{item.venueNotes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Modal: Add or Edit Schedule Item */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-lg w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <h3 className="font-display font-bold text-lg text-ef-text">
                  {editingItem ? "Edit Schedule Item" : "Add Schedule Item"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-ef-destructive/10 border border-ef-destructive/30 flex items-start gap-2 text-xs text-ef-destructive">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <form onSubmit={handleSaveItem} className="space-y-4 text-xs sm:text-sm">
                <div className="space-y-1.5">
                  <label className="block font-semibold text-ef-text">
                    Title <span className="text-ef-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Welcome Keynote & Opening Ceremony"
                    className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-ef-text">
                    Description / Objectives
                  </label>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Describe activities, topics covered, or speaker notes..."
                    className="w-full p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-ef-text">
                      Start Time <span className="text-ef-destructive">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={formStartTime}
                      onChange={(e) => setFormStartTime(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-ef-text">
                      End Time <span className="text-ef-destructive">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={formEndTime}
                      onChange={(e) => setFormEndTime(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-ef-text">
                    Venue / Location Notes
                  </label>
                  <input
                    type="text"
                    value={formVenueNotes}
                    onChange={(e) => setFormVenueNotes(e.target.value)}
                    placeholder="e.g. Auditorium Hall B, Room 204, or Virtual Stage"
                    className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
                  >
                    {modalLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingItem ? "Update Slot" : "Add to Agenda"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Delete Confirmation */}
        {deletingItem && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-sm w-full p-6 shadow-xl space-y-4 text-center animate-in fade-in zoom-in-95 duration-150">
              <div className="w-12 h-12 rounded-full bg-ef-destructive/10 text-ef-destructive flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-ef-text">
                  Delete Schedule Item?
                </h3>
                <p className="text-xs text-ef-textMuted">
                  Are you sure you want to remove &quot;{deletingItem.title}&quot; from the event
                  agenda? This action cannot be undone.
                </p>
              </div>

              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={modalLoading}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-destructive text-white hover:opacity-90 text-xs font-bold shadow-xs transition-opacity disabled:opacity-50"
                >
                  {modalLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Delete Item</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
