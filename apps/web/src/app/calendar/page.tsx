"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
  Clock,
  MapPin,
  Tag,
  AlertTriangle,
  GraduationCap,
  Sparkles,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  X,
  Search,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../hooks/useAuth";
import {
  calendarClient,
  type CalendarEntry,
  type AgendaGroup,
  type CalendarScope,
  type ConflictCheckResponse,
} from "../../lib/calendar/client";
import { eventsClient, type EventCategoryItem } from "../../lib/events/client";
import { cn } from "../../lib/utils";

type ViewMode = "month" | "week" | "day" | "agenda";

export default function UniversityCalendarPage() {
  const { principal } = useAuth();

  // Navigation State
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [scope, setScope] = useState<CalendarScope>("university");

  // Filter State
  const [selectedSources, setSelectedSources] = useState<string[]>([
    "events",
    "sessions",
    "academic",
    "exams",
    "holidays",
  ]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [categories, setCategories] = useState<EventCategoryItem[]>([]);

  // Data State
  const [loading, setLoading] = useState<boolean>(true);
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [agendaGroups, setAgendaGroups] = useState<AgendaGroup[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<CalendarEntry | null>(null);

  // Quick Conflict Check Tool Modal State
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [checkStartDate, setCheckStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [checkEndDate, setCheckEndDate] = useState(
    new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
  );
  const [checkingConflict, setCheckingConflict] = useState(false);
  const [conflictResult, setConflictResult] = useState<ConflictCheckResponse | null>(null);

  // Load Categories once
  useEffect(() => {
    async function loadCategories() {
      try {
        const cats = await eventsClient.getCategories();
        setCategories(cats || []);
      } catch (err) {
        console.error("Failed to load event categories", err);
      }
    }
    loadCategories();
  }, []);

  // Compute date range based on viewMode and currentDate
  const { rangeStart, rangeEnd } = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    if (viewMode === "month") {
      // 1 month window plus 7-day padding for boundaries
      const start = new Date(year, month - 1, 20);
      const end = new Date(year, month + 2, 10);
      return { rangeStart: start, rangeEnd: end };
    } else if (viewMode === "week") {
      const day = currentDate.getDay();
      const start = new Date(currentDate);
      start.setDate(currentDate.getDate() - day);
      start.setHours(0, 0, 0, 0);

      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      end.setHours(23, 59, 59, 999);
      return { rangeStart: start, rangeEnd: end };
    } else if (viewMode === "day") {
      const start = new Date(currentDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(currentDate);
      end.setHours(23, 59, 59, 999);
      return { rangeStart: start, rangeEnd: end };
    } else {
      // Agenda: 30 days backward, 60 days forward
      const start = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const end = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
      return { rangeStart: start, rangeEnd: end };
    }
  }, [currentDate, viewMode]);

  // Load Calendar Data
  const loadCalendarData = useCallback(async () => {
    try {
      setLoading(true);
      const sourcesParam = selectedSources.length > 0 ? selectedSources.join(",") : "none";

      if (viewMode === "agenda") {
        const agendaRes = await calendarClient.getAgenda({
          from: rangeStart.toISOString(),
          to: rangeEnd.toISOString(),
          scope,
          sources: sourcesParam,
          categoryId: selectedCategory || undefined,
        });
        setAgendaGroups(agendaRes.groups || []);
      } else {
        const feedRes = await calendarClient.getCalendarFeed({
          from: rangeStart.toISOString(),
          to: rangeEnd.toISOString(),
          scope,
          sources: sourcesParam,
          categoryId: selectedCategory || undefined,
        });
        setEntries(feedRes.entries || []);
      }
    } catch (err) {
      console.error("Failed to load calendar feed:", err);
    } finally {
      setLoading(false);
    }
  }, [rangeStart, rangeEnd, scope, selectedSources, selectedCategory, viewMode]);

  useEffect(() => {
    loadCalendarData();
  }, [loadCalendarData]);

  // Navigation handlers
  const handlePrev = () => {
    const next = new Date(currentDate);
    if (viewMode === "month") {
      next.setMonth(next.getMonth() - 1);
    } else if (viewMode === "week") {
      next.setDate(next.getDate() - 7);
    } else if (viewMode === "day") {
      next.setDate(next.getDate() - 1);
    } else {
      next.setDate(next.getDate() - 14);
    }
    setCurrentDate(next);
  };

  const handleNext = () => {
    const next = new Date(currentDate);
    if (viewMode === "month") {
      next.setMonth(next.getMonth() + 1);
    } else if (viewMode === "week") {
      next.setDate(next.getDate() + 7);
    } else if (viewMode === "day") {
      next.setDate(next.getDate() + 1);
    } else {
      next.setDate(next.getDate() + 14);
    }
    setCurrentDate(next);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const toggleSource = (source: string) => {
    if (selectedSources.includes(source)) {
      if (selectedSources.length === 1) return; // Keep at least one
      setSelectedSources(selectedSources.filter((s) => s !== source));
    } else {
      setSelectedSources([...selectedSources, source]);
    }
  };

  // Run Conflict Check
  const handleCheckConflict = async () => {
    try {
      setCheckingConflict(true);
      const res = await calendarClient.checkDateConflicts({
        startDate: checkStartDate || new Date().toISOString().slice(0, 10),
        endDate: checkEndDate || new Date().toISOString().slice(0, 10),
        expectedParticipants: 100,
      });
      setConflictResult(res);
    } catch (err: any) {
      console.error("Conflict check failed:", err);
    } finally {
      setCheckingConflict(false);
    }
  };

  // Month grid calculation
  const monthGrid = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 is Sunday
    const daysInMonth = lastDayOfMonth.getDate();

    const todayStr = new Date().toISOString().split("T")[0];

    const grid = [];
    // Previous month padding
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const date = new Date(year, month - 1, prevMonthLastDay - i);
      const dateStr = date.toISOString().split("T")[0] || date.toISOString();
      grid.push({
        date,
        dateStr,
        dayNumber: date.getDate(),
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const dateStr = date.toISOString().split("T")[0] || date.toISOString();
      grid.push({
        date,
        dateStr,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
      });
    }

    // Next month padding (complete grid to multiple of 7)
    const remaining = (7 - (grid.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const date = new Date(year, month + 1, i);
      const dateStr = date.toISOString().split("T")[0] || date.toISOString();
      grid.push({
        date,
        dateStr,
        dayNumber: date.getDate(),
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
      });
    }

    return grid;
  }, [currentDate]);

  // Map entries to days for Month view
  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of entries) {
      const startDateStr = entry.start.split("T")[0] || entry.start;
      const endDateStr = entry.end.split("T")[0] || entry.end;

      if (startDateStr === endDateStr) {
        const list = map.get(startDateStr) || [];
        list.push(entry);
        map.set(startDateStr, list);
      } else {
        // Multi-day item: associate with days in range
        const s = new Date(startDateStr + "T00:00:00Z");
        const e = new Date(endDateStr + "T00:00:00Z");
        for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
          const dStr = d.toISOString().split("T")[0] || "";
          const list = map.get(dStr) || [];
          list.push(entry);
          map.set(dStr, list);
        }
      }
    }
    return map;
  }, [entries]);

  // Week view columns
  const weekDays = useMemo(() => {
    const day = currentDate.getDay();
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - day);

    const days = [];
    const todayStr = new Date().toISOString().split("T")[0] || "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const dateStr = d.toISOString().split("T")[0] || d.toISOString();
      days.push({
        date: d,
        dateStr,
        dayName: d.toLocaleDateString("en-US", { weekday: "short" }),
        dayNumber: d.getDate(),
        isToday: dateStr === todayStr,
      });
    }
    return days;
  }, [currentDate]);

  // Formatted header title
  const calendarTitle = useMemo(() => {
    if (viewMode === "month") {
      return currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } else if (viewMode === "week") {
      const first = weekDays[0]?.date;
      const last = weekDays[6]?.date;
      if (first && last) {
        return `${first.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${last.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
      }
      return currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } else if (viewMode === "day") {
      return currentDate.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    } else {
      return "Agenda & Upcoming Timeline";
    }
  }, [currentDate, viewMode, weekDays]);

  return (
    <AppShell title="University Calendar">
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Top Control Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-ef-surface p-4 rounded-card border border-ef-border shadow-sm">
          {/* Scope Selector Tabs */}
          <div className="flex items-center bg-ef-bg p-1 rounded-input border border-ef-border text-sm">
            <button
              onClick={() => setScope("university")}
              className={cn(
                "px-3 py-1.5 rounded-xs font-medium transition-all",
                scope === "university"
                  ? "bg-ef-surface text-ef-teal shadow-xs font-semibold"
                  : "text-ef-textMuted hover:text-ef-text",
              )}
            >
              University Calendar
            </button>
            <button
              onClick={() => setScope("my")}
              className={cn(
                "px-3 py-1.5 rounded-xs font-medium transition-all",
                scope === "my"
                  ? "bg-ef-surface text-ef-teal shadow-xs font-semibold"
                  : "text-ef-textMuted hover:text-ef-text",
              )}
            >
              My Calendar
            </button>
            <button
              onClick={() => setScope("organizer")}
              className={cn(
                "px-3 py-1.5 rounded-xs font-medium transition-all",
                scope === "organizer"
                  ? "bg-ef-surface text-ef-teal shadow-xs font-semibold"
                  : "text-ef-textMuted hover:text-ef-text",
              )}
            >
              Organizer View
            </button>
          </div>

          {/* Action Tools */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setConflictModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-ef-warmCream text-ef-golden border border-ef-goldenBorder hover:bg-ef-goldenSubtle rounded-button text-xs font-semibold transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-ef-golden" />
              Check Conflicts
            </button>

            <Link
              href="/calendar/academic"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-ef-surface text-ef-text border border-ef-border hover:border-ef-teal hover:text-ef-teal rounded-button text-xs font-medium transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5 text-ef-teal" />
              Academic Terms
            </Link>

            <Link
              href="/events/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-ef-primary hover:bg-ef-primaryHover text-ef-primaryText rounded-button text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Event
            </Link>
          </div>
        </div>

        {/* Calendar Navigation & Mode Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-ef-surface p-4 rounded-card border border-ef-border shadow-sm">
          {/* Date Navigator */}
          <div className="flex items-center gap-3">
            <div className="flex items-center border border-ef-border rounded-input bg-ef-surface overflow-hidden">
              <button
                onClick={handlePrev}
                aria-label="Previous Period"
                className="p-2 hover:bg-ef-surfaceSecondary text-ef-text transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleToday}
                className="px-3 py-1.5 text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary border-x border-ef-border transition-colors"
              >
                Today
              </button>
              <button
                onClick={handleNext}
                aria-label="Next Period"
                className="p-2 hover:bg-ef-surfaceSecondary text-ef-text transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h2 className="text-lg md:text-xl font-bold text-ef-text flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-ef-teal shrink-0" />
              <span>{calendarTitle}</span>
            </h2>
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center bg-ef-bg p-1 rounded-input border border-ef-border self-start sm:self-auto text-xs font-medium">
            {(["month", "week", "day", "agenda"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={cn(
                  "px-3 py-1.5 rounded-xs capitalize transition-all",
                  viewMode === mode
                    ? "bg-ef-surface text-ef-teal shadow-xs font-bold"
                    : "text-ef-textMuted hover:text-ef-text",
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Source Filters Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-ef-surfaceSecondary/60 p-3 rounded-card border border-ef-border text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-ef-textMuted font-semibold mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-ef-teal" />
              Sources:
            </span>

            {/* Event Pill */}
            <button
              onClick={() => toggleSource("events")}
              className={cn(
                "px-2.5 py-1 rounded-pill border font-medium transition-all flex items-center gap-1.5",
                selectedSources.includes("events")
                  ? "bg-ef-plumSubtle text-ef-plum border-ef-plumBorder shadow-xs font-bold"
                  : "bg-ef-surface text-ef-textMuted border-ef-border opacity-60",
              )}
            >
              <span className="w-2 h-2 rounded-full bg-ef-plum" />
              Campus Events
            </button>

            {/* Sessions Pill */}
            <button
              onClick={() => toggleSource("sessions")}
              className={cn(
                "px-2.5 py-1 rounded-pill border font-medium transition-all flex items-center gap-1.5",
                selectedSources.includes("sessions")
                  ? "bg-ef-aquaSubtle text-ef-aquaFg border-ef-aquaBorder shadow-xs font-bold"
                  : "bg-ef-surface text-ef-textMuted border-ef-border opacity-60",
              )}
            >
              <span className="w-2 h-2 rounded-full bg-ef-aqua" />
              Sessions & Agenda
            </button>

            {/* Exams Pill */}
            <button
              onClick={() => toggleSource("exams")}
              className={cn(
                "px-2.5 py-1 rounded-pill border font-medium transition-all flex items-center gap-1.5",
                selectedSources.includes("exams")
                  ? "bg-ef-goldenSubtle text-ef-goldenFg border-ef-goldenBorder shadow-xs font-bold"
                  : "bg-ef-surface text-ef-textMuted border-ef-border opacity-60",
              )}
            >
              <span className="w-2 h-2 rounded-full bg-ef-golden" />
              Exams
            </button>

            {/* Holidays Pill */}
            <button
              onClick={() => toggleSource("holidays")}
              className={cn(
                "px-2.5 py-1 rounded-pill border font-medium transition-all flex items-center gap-1.5",
                selectedSources.includes("holidays")
                  ? "bg-ef-coralSubtle text-ef-coralFg border-ef-coralBorder shadow-xs font-bold"
                  : "bg-ef-surface text-ef-textMuted border-ef-border opacity-60",
              )}
            >
              <span className="w-2 h-2 rounded-full bg-ef-coral" />
              Holidays
            </button>

            {/* Academic Deadlines */}
            <button
              onClick={() => toggleSource("academic")}
              className={cn(
                "px-2.5 py-1 rounded-pill border font-medium transition-all flex items-center gap-1.5",
                selectedSources.includes("academic")
                  ? "bg-ef-periwinkleSubtle text-ef-periwinkleFg border-ef-periwinkleBorder shadow-xs font-bold"
                  : "bg-ef-surface text-ef-textMuted border-ef-border opacity-60",
              )}
            >
              <span className="w-2 h-2 rounded-full bg-ef-periwinkle" />
              Academic Terms & Breaks
            </button>
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter events by category"
              className="bg-ef-surface text-ef-text border border-ef-border rounded-input px-2.5 py-1 text-xs focus:outline-hidden focus:border-ef-teal"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Calendar Body */}
        {loading ? (
          <div className="flex flex-col items-center justify-center p-24 bg-ef-surface rounded-card border border-ef-border shadow-sm">
            <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
            <p className="text-sm font-medium text-ef-textMuted">Loading university calendar feed...</p>
          </div>
        ) : (
          <>
            {/* 1. MONTH VIEW */}
            {viewMode === "month" && (
              <div className="bg-ef-surface rounded-card border border-ef-border shadow-sm overflow-hidden">
                {/* 7 Days Header */}
                <div className="grid grid-cols-7 border-b border-ef-border bg-ef-surfaceSecondary/50 text-center text-xs font-semibold text-ef-textMuted py-2.5">
                  <span>Sun</span>
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-ef-border">
                  {monthGrid.map((day, idx) => {
                    const dayEntries = entriesByDate.get(day.dateStr) || [];
                    const maxDisplay = 3;
                    const overflow = dayEntries.length - maxDisplay;

                    return (
                      <div
                        key={idx}
                        className={cn(
                          "min-h-[110px] sm:min-h-[130px] p-1.5 flex flex-col transition-colors",
                          !day.isCurrentMonth && "bg-ef-bg/40 text-ef-textMuted/60",
                          day.isToday && "bg-ef-teal/5 ring-1 ring-inset ring-ef-teal/20",
                        )}
                      >
                        {/* Day Number Header */}
                        <div className="flex items-center justify-between mb-1 px-1">
                          <span
                            className={cn(
                              "text-xs font-medium rounded-full w-6 h-6 flex items-center justify-center",
                              day.isToday
                                ? "bg-ef-teal text-white font-bold"
                                : day.isCurrentMonth
                                  ? "text-ef-text"
                                  : "text-ef-textMuted/60",
                            )}
                          >
                            {day.dayNumber}
                          </span>
                          {dayEntries.length > 0 && (
                            <span className="text-[10px] text-ef-textMuted font-mono hidden sm:inline tabular-nums">
                              {dayEntries.length} {dayEntries.length === 1 ? "item" : "items"}
                            </span>
                          )}
                        </div>

                        {/* Event Chips */}
                        <div className="flex-1 space-y-1 overflow-hidden">
                          {dayEntries.slice(0, maxDisplay).map((entry) => (
                            <button
                              key={entry.id}
                              onClick={() => setSelectedEntry(entry)}
                              title={entry.title}
                              className={cn(
                                "w-full text-left px-1.5 py-0.5 rounded-xs text-[11px] truncate flex items-center gap-1 border transition-opacity hover:opacity-90",
                              )}
                              style={{
                                backgroundColor: entry.badgeBg || "#F0F3F5",
                                color: entry.badgeColor || "#202A35",
                                borderColor: entry.badgeColor ? `${entry.badgeColor}33` : "#E2E7EB",
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: entry.badgeColor || "#176B63" }}
                              />
                              <span className="truncate font-medium">{entry.title}</span>
                            </button>
                          ))}

                          {overflow > 0 && (
                            <button
                              onClick={() => {
                                setCurrentDate(day.date);
                                setViewMode("day");
                              }}
                              className="text-[10px] font-semibold text-ef-teal px-1 hover:underline block text-left"
                            >
                              +{overflow} more
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. WEEK VIEW */}
            {viewMode === "week" && (
              <div className="bg-ef-surface rounded-card border border-ef-border shadow-sm overflow-hidden">
                {/* 7 Days Header */}
                <div className="grid grid-cols-7 border-b border-ef-border divide-x divide-ef-border bg-ef-surfaceSecondary/50 text-center py-3">
                  {weekDays.map((wd) => (
                    <div key={wd.dateStr} className="px-2">
                      <p className="text-xs font-medium text-ef-textMuted">{wd.dayName}</p>
                      <p
                        className={cn(
                          "text-base font-bold mt-0.5 w-7 h-7 mx-auto rounded-full flex items-center justify-center",
                          wd.isToday ? "bg-ef-teal text-white" : "text-ef-text",
                        )}
                      >
                        {wd.dayNumber}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Week Columns with Entries */}
                <div className="grid grid-cols-7 divide-x divide-ef-border min-h-[480px]">
                  {weekDays.map((wd) => {
                    const dayEntries = entriesByDate.get(wd.dateStr) || [];
                    return (
                      <div
                        key={wd.dateStr}
                        className={cn(
                          "p-2 space-y-2 flex flex-col",
                          wd.isToday && "bg-ef-teal/5",
                        )}
                      >
                        {dayEntries.length === 0 ? (
                          <p className="text-[11px] text-ef-textMuted/60 italic text-center py-6">
                            No events
                          </p>
                        ) : (
                          dayEntries.map((entry) => (
                            <div
                              key={entry.id}
                              onClick={() => setSelectedEntry(entry)}
                              className="p-2 rounded-xs border cursor-pointer hover:shadow-xs transition-shadow text-xs"
                              style={{
                                backgroundColor: entry.badgeBg || "#FFFFFF",
                                borderColor: entry.badgeColor ? `${entry.badgeColor}44` : "#E2E7EB",
                              }}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span
                                  className="text-[10px] font-bold uppercase tracking-wider px-1 py-0.2 rounded-xs"
                                  style={{
                                    backgroundColor: entry.badgeColor ? `${entry.badgeColor}22` : "#E2E7EB",
                                    color: entry.badgeColor || "#202A35",
                                  }}
                                >
                                  {entry.sourceType}
                                </span>
                                {!entry.allDay && (
                                  <span className="text-[10px] text-ef-textMuted font-mono">
                                    {new Date(entry.start).toLocaleTimeString("en-US", {
                                      hour: "numeric",
                                      minute: "2-digit",
                                      hour12: true,
                                    })}
                                  </span>
                                )}
                              </div>
                              <p className="font-semibold text-ef-text line-clamp-2 leading-snug">
                                {entry.title}
                              </p>
                              {entry.location && (
                                <p className="text-[10px] text-ef-textMuted mt-1 flex items-center gap-1 truncate">
                                  <MapPin className="w-2.5 h-2.5 shrink-0" />
                                  <span>{entry.location}</span>
                                </p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. DAY VIEW */}
            {viewMode === "day" && (() => {
              const dayDateStr = currentDate.toISOString().split("T")[0] || "";
              const currentDayEntries = entriesByDate.get(dayDateStr) || [];
              return (
              <div className="bg-ef-surface rounded-card border border-ef-border shadow-sm p-6 space-y-6">
                <div className="flex items-center justify-between border-b border-ef-border pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-ef-text">
                      {currentDate.toLocaleDateString("en-US", {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </h3>
                    <p className="text-xs text-ef-textMuted mt-0.5">
                      Detailed campus scheduling and timeline breakdown.
                    </p>
                  </div>
                  <span className="px-3 py-1 bg-ef-teal/10 text-ef-teal rounded-pill text-xs font-semibold tabular-nums">
                    {currentDayEntries.length} {currentDayEntries.length === 1 ? "item" : "items"} scheduled
                  </span>
                </div>

                <div className="space-y-3">
                  {currentDayEntries.length === 0 ? (
                    <div className="text-center py-16 text-ef-textMuted">
                      <CalendarDays className="w-12 h-12 text-ef-textMuted/40 mx-auto mb-2" />
                      <p className="text-sm font-medium">No scheduled events or academic entries for this date.</p>
                      <Link
                        href="/events/new"
                        className="inline-flex items-center gap-1.5 mt-4 text-xs font-semibold text-ef-teal hover:underline"
                      >
                        <Plus className="w-4 h-4" />
                        Plan an event on this date
                      </Link>
                    </div>
                  ) : (
                    currentDayEntries.map((entry) => (
                      <div
                        key={entry.id}
                        onClick={() => setSelectedEntry(entry)}
                        className="p-4 rounded-card border hover:border-ef-teal/40 cursor-pointer transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                        style={{
                          backgroundColor: entry.badgeBg || "#FFFFFF",
                          borderColor: entry.badgeColor ? `${entry.badgeColor}44` : "#E2E7EB",
                        }}
                      >
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-pill"
                              style={{
                                backgroundColor: entry.badgeColor ? `${entry.badgeColor}22` : "#E2E7EB",
                                color: entry.badgeColor || "#202A35",
                              }}
                            >
                              {entry.sourceType}
                            </span>
                            {entry.category && (
                              <span className="text-xs text-ef-textMuted bg-ef-surface px-2 py-0.5 rounded-pill border border-ef-border">
                                {entry.category.name}
                              </span>
                            )}
                            {entry.affectsClasses && (
                              <span className="text-xs font-semibold text-ef-coral bg-ef-coralSubtle px-2 py-0.5 rounded-pill flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Affects Classes
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-ef-text">{entry.title}</h4>
                          {entry.description && (
                            <p className="text-xs text-ef-textMuted line-clamp-2">{entry.description}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-4 text-xs text-ef-textMuted pt-1">
                            <span className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-ef-teal" />
                              {entry.allDay
                                ? "All Day"
                                : `${new Date(entry.start).toLocaleTimeString("en-US", {
                                    hour: "numeric",
                                    minute: "2-digit",
                                    hour12: true,
                                  })} – ${new Date(entry.end).toLocaleTimeString("en-US", {
                                    hour: "numeric",
                                    minute: "2-digit",
                                    hour12: true,
                                  })}`}
                            </span>
                            {entry.location && (
                              <span className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-ef-teal" />
                                {entry.location}
                              </span>
                            )}
                          </div>
                        </div>

                        {entry.eventId && (
                          <Link
                            href={`/events/${entry.eventId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ef-surface hover:bg-ef-teal hover:text-white border border-ef-border rounded-button text-xs font-semibold transition-colors shrink-0"
                          >
                            <span>Open Workspace</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
              );
            })()}

            {/* 4. AGENDA VIEW */}
            {viewMode === "agenda" && (
              <div className="space-y-6">
                {agendaGroups.length === 0 ? (
                  <div className="p-16 bg-ef-surface rounded-card border border-ef-border text-center text-ef-textMuted">
                    <CalendarDays className="w-12 h-12 text-ef-textMuted/40 mx-auto mb-2" />
                    <p className="text-sm font-medium">No calendar events or schedules found in this range.</p>
                  </div>
                ) : (
                  agendaGroups.map((group) => (
                    <div
                      key={group.date}
                      className={cn(
                        "bg-ef-surface rounded-card border border-ef-border shadow-sm overflow-hidden",
                        group.isToday && "ring-2 ring-ef-teal",
                      )}
                    >
                      {/* Date Group Header */}
                      <div
                        className={cn(
                          "px-4 py-2.5 border-b border-ef-border flex items-center justify-between text-xs font-semibold",
                          group.isToday ? "bg-ef-teal text-white" : "bg-ef-surfaceSecondary/60 text-ef-text",
                        )}
                      >
                        <span className="text-sm font-bold">{group.formattedDate}</span>
                        {group.isToday && (
                          <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold tracking-wider uppercase">
                            Today
                          </span>
                        )}
                      </div>

                      {/* Entries for Date */}
                      <div className="divide-y divide-ef-border">
                        {group.entries.map((entry) => (
                          <div
                            key={entry.id}
                            onClick={() => setSelectedEntry(entry)}
                            className="p-4 hover:bg-ef-surfaceSecondary/40 cursor-pointer transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-xs"
                                  style={{
                                    backgroundColor: entry.badgeBg || "#F0F3F5",
                                    color: entry.badgeColor || "#202A35",
                                  }}
                                >
                                  {entry.sourceType}
                                </span>
                                <span className="font-semibold text-sm text-ef-text">{entry.title}</span>
                              </div>
                              {entry.description && (
                                <p className="text-ef-textMuted line-clamp-1">{entry.description}</p>
                              )}
                              <div className="flex items-center gap-3 text-ef-textMuted text-[11px] pt-0.5">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-ef-teal" />
                                  {entry.allDay
                                    ? "All Day"
                                    : `${new Date(entry.start).toLocaleTimeString("en-US", {
                                        hour: "numeric",
                                        minute: "2-digit",
                                        hour12: true,
                                      })} – ${new Date(entry.end).toLocaleTimeString("en-US", {
                                        hour: "numeric",
                                        minute: "2-digit",
                                        hour12: true,
                                      })}`}
                                </span>
                                {entry.location && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3 text-ef-teal" />
                                    {entry.location}
                                  </span>
                                )}
                              </div>
                            </div>

                            {entry.eventId && (
                              <Link
                                href={`/events/${entry.eventId}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-ef-teal hover:underline font-semibold shrink-0"
                              >
                                <span>View Event</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {/* Entry Detail Drawer / Modal */}
        {selectedEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ef-overlay backdrop-blur-xs">
            <div className="bg-ef-surface w-full max-w-lg rounded-card border border-ef-border shadow-popover p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-pill"
                    style={{
                      backgroundColor: selectedEntry.badgeBg || "#F0F3F5",
                      color: selectedEntry.badgeColor || "#202A35",
                    }}
                  >
                    {selectedEntry.sourceType}
                  </span>
                  <h3 className="text-lg font-bold text-ef-text mt-1">{selectedEntry.title}</h3>
                </div>
                <button
                  onClick={() => setSelectedEntry(null)}
                  className="p-1 rounded-xs text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {selectedEntry.description && (
                <p className="text-xs text-ef-textMuted bg-ef-bg p-3 rounded-input border border-ef-border">
                  {selectedEntry.description}
                </p>
              )}

              <div className="space-y-2 text-xs text-ef-text border-y border-ef-border py-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-ef-teal shrink-0" />
                  <span className="font-medium">
                    {selectedEntry.allDay
                      ? `${selectedEntry.start.split("T")[0]} (All Day)`
                      : `${new Date(selectedEntry.start).toLocaleString()} – ${new Date(selectedEntry.end).toLocaleTimeString()}`}
                  </span>
                </div>

                {selectedEntry.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-ef-teal shrink-0" />
                    <span>{selectedEntry.location}</span>
                  </div>
                )}

                {selectedEntry.affectsClasses && (
                  <div className="flex items-center gap-2 text-ef-coral font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>University notice: This entry affects regular scheduled classes.</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setSelectedEntry(null)}
                  className="px-4 py-2 border border-ef-border rounded-button text-xs font-medium hover:bg-ef-surfaceSecondary text-ef-text transition-colors"
                >
                  Close
                </button>
                {selectedEntry.eventId && (
                  <Link
                    href={`/events/${selectedEntry.eventId}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-ef-primary hover:bg-ef-primaryHover text-ef-primaryText rounded-button text-xs font-semibold shadow-xs transition-colors"
                  >
                    <span>Open Event Workspace</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Quick Date Conflict Checker Modal */}
        {conflictModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ef-overlay backdrop-blur-xs">
            <div className="bg-ef-surface w-full max-w-xl rounded-card border border-ef-border shadow-popover p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-ef-text flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-ef-golden" />
                    Deterministic Date Conflict Checker
                  </h3>
                  <p className="text-xs text-ef-textMuted mt-0.5">
                    Analyzes candidate date ranges against university exams, breaks, and competing events.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setConflictModalOpen(false);
                    setConflictResult(null);
                  }}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-xs"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-ef-bg p-3 rounded-card border border-ef-border">
                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">Start Date</label>
                  <input
                    type="date"
                    value={checkStartDate}
                    onChange={(e) => setCheckStartDate(e.target.value)}
                    className="w-full text-xs p-2 bg-ef-surface border border-ef-border rounded-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">End Date</label>
                  <input
                    type="date"
                    value={checkEndDate}
                    onChange={(e) => setCheckEndDate(e.target.value)}
                    className="w-full text-xs p-2 bg-ef-surface border border-ef-border rounded-input"
                  />
                </div>
              </div>

              <button
                onClick={handleCheckConflict}
                disabled={checkingConflict}
                className="w-full py-2 bg-ef-teal text-white rounded-button text-xs font-semibold hover:bg-ef-teal/90 flex items-center justify-center gap-2"
              >
                {checkingConflict ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Running Feasibility Analysis...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Analyze Feasibility & Conflicts
                  </>
                )}
              </button>

              {/* Conflict Results */}
              {conflictResult && (
                <div className="space-y-3 pt-2 border-t border-ef-border">
                  <div
                    className={cn(
                      "p-3 rounded-card border flex items-center gap-2.5 text-xs font-medium",
                      conflictResult.hasBlockingConflicts
                        ? "bg-ef-dangerBg text-ef-danger border-ef-danger/30"
                        : conflictResult.isFeasible
                          ? "bg-ef-successBg text-ef-success border-ef-success/30"
                          : "bg-ef-warningBg text-ef-warning border-ef-warning/30",
                    )}
                  >
                    {conflictResult.hasBlockingConflicts ? (
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>{conflictResult.summary}</span>
                  </div>

                  {conflictResult.conflicts.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {conflictResult.conflicts.map((c, i) => (
                        <div
                          key={i}
                          className="p-2 rounded-xs border border-ef-border bg-ef-surface text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between text-[10px] font-bold">
                            <span
                              className={cn(
                                "px-1.5 py-0.2 rounded-xs uppercase",
                                c.isBlocking
                                  ? "bg-ef-dangerBg text-ef-danger"
                                  : "bg-ef-warningBg text-ef-warning",
                              )}
                            >
                              {c.severity}
                            </span>
                            <span className="text-ef-textMuted">{c.sourceType}</span>
                          </div>
                          <p className="text-ef-text text-[11px] font-medium">{c.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
