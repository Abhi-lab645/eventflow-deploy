"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Calendar,
  GraduationCap,
  Plus,
  ArrowLeft,
  CalendarCheck,
  AlertTriangle,
  Clock,
  Trash2,
  Edit2,
  X,
  Loader2,
  CheckCircle2,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import {
  calendarClient,
  type AcademicCalendarResponse,
  type AcademicEventItem,
  type AcademicTermItem,
} from "../../../lib/calendar/client";
import { cn } from "../../../lib/utils";

export default function AcademicCalendarManagementPage() {
  const { principal } = useAuth();

  const [loading, setLoading] = useState(true);
  const [academicData, setAcademicData] = useState<AcademicCalendarResponse | null>(null);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("ALL");

  // Admin permission check
  const canManage = useMemo(() => {
    if (!principal) return false;
    return (
      Boolean(principal.isSuperadmin) ||
      principal.roles?.some((r) =>
        ["ADMIN", "SUPERADMIN", "UNIVERSITY_ADMIN", "ACADEMIC_ADMIN", "ORGANIZER"].includes(r),
      ) ||
      principal.permissions?.some((p) => ["academic.manage", "event.manage"].includes(p))
    );
  }, [principal]);

  // Modal State for Add / Edit
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formEventType, setFormEventType] = useState<AcademicEventItem["eventType"]>("EXAM");
  const [formStartDate, setFormStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [formEndDate, setFormEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [formAffectsClasses, setFormAffectsClasses] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete State
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Load data
  const loadAcademicCalendar = useCallback(async () => {
    try {
      setLoading(true);
      const res = await calendarClient.getAcademicCalendar({
        academicTermId: selectedTermId || undefined,
      });
      setAcademicData(res);
      if (!selectedTermId && res.activeTerm) {
        setSelectedTermId(res.activeTerm.id);
      }
    } catch (err) {
      console.error("Failed to load academic calendar:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedTermId]);

  useEffect(() => {
    loadAcademicCalendar();
  }, [loadAcademicCalendar]);

  // Reset form
  const openCreateModal = () => {
    setEditingEventId(null);
    setFormTitle("");
    setFormDescription("");
    setFormEventType("EXAM");
    setFormStartDate(new Date().toISOString().split("T")[0]);
    setFormEndDate(new Date().toISOString().split("T")[0]);
    setFormAffectsClasses(true);
    setFormError(null);
    setEditModalOpen(true);
  };

  const openEditModal = (ev: AcademicEventItem) => {
    setEditingEventId(ev.id);
    setFormTitle(ev.title);
    setFormDescription(ev.description || "");
    setFormEventType(ev.eventType);
    setFormStartDate(ev.startDate.split("T")[0]);
    setFormEndDate(ev.endDate.split("T")[0]);
    setFormAffectsClasses(ev.affectsClasses);
    setFormError(null);
    setEditModalOpen(true);
  };

  // Handle Save
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError("Event title is required.");
      return;
    }
    if (!formStartDate || !formEndDate || formStartDate > formEndDate) {
      setFormError("Start date cannot be after end date.");
      return;
    }

    try {
      setFormSubmitting(true);
      setFormError(null);

      if (editingEventId) {
        await calendarClient.updateAcademicEvent(editingEventId, {
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          eventType: formEventType,
          startDate: `${formStartDate}T00:00:00Z`,
          endDate: `${formEndDate}T23:59:59Z`,
          affectsClasses: formAffectsClasses,
        });
      } else {
        await calendarClient.createAcademicEvent({
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          eventType: formEventType,
          startDate: `${formStartDate}T00:00:00Z`,
          endDate: `${formEndDate}T23:59:59Z`,
          affectsClasses: formAffectsClasses,
          academicCalendarId: academicData?.activeCalendarId || undefined,
        });
      }

      setEditModalOpen(false);
      await loadAcademicCalendar();
    } catch (err: any) {
      setFormError(err.message || "Failed to save academic calendar event.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Delete
  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this academic calendar entry?")) {
      return;
    }
    try {
      setDeletingId(id);
      await calendarClient.deleteAcademicEvent(id);
      await loadAcademicCalendar();
    } catch (err: any) {
      alert(err.message || "Failed to delete academic event.");
    } finally {
      setDeletingId(null);
    }
  };

  // Filtered list
  const filteredEvents = useMemo(() => {
    if (!academicData?.events) return [];
    return academicData.events.filter((ev) => {
      const matchesSearch =
        searchQuery === "" ||
        ev.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (ev.description && ev.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesType =
        selectedTypeFilter === "ALL" || ev.eventType === selectedTypeFilter;

      return matchesSearch && matchesType;
    });
  }, [academicData, searchQuery, selectedTypeFilter]);

  // Metric counts
  const metrics = useMemo(() => {
    const list = academicData?.events || [];
    return {
      total: list.length,
      exams: list.filter((e) => e.eventType === "EXAM").length,
      holidays: list.filter((e) => e.eventType === "HOLIDAY").length,
      classAffecting: list.filter((e) => e.affectsClasses).length,
    };
  }, [academicData]);

  return (
    <AppShell title="Academic Calendar Management">
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Header Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/calendar"
              className="p-2 bg-ef-surface hover:bg-ef-surfaceSecondary text-ef-text border border-ef-border rounded-button text-xs transition-colors flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Calendar</span>
            </Link>
            <div>
              <h1 className="text-xl font-bold text-ef-text flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-ef-teal" />
                Academic Calendar & Terms
              </h1>
              <p className="text-xs text-ef-textMuted">
                Official university term schedules, exam periods, breaks, and academic milestones.
              </p>
            </div>
          </div>

          {canManage && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-ef-primary hover:bg-ef-primaryHover text-ef-primaryText rounded-button text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add Academic Date
            </button>
          )}
        </div>

        {/* Metric Summary Cards (Rich Accents) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Academic Items */}
          <div className="p-4 bg-ef-surface rounded-card border border-ef-border shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ef-teal/10 flex items-center justify-center text-ef-teal shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-ef-textMuted font-medium">Total Entries</p>
              <p className="text-xl font-bold text-ef-text">{metrics.total}</p>
            </div>
          </div>

          {/* Card 2: Exams (Golden Yellow) */}
          <div className="p-4 bg-ef-goldenSubtle rounded-card border border-ef-goldenBorder shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ef-goldenSurface/40 flex items-center justify-center text-ef-golden shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-ef-golden font-medium">Exam Periods</p>
              <p className="text-xl font-bold text-ef-goldenFg">{metrics.exams}</p>
            </div>
          </div>

          {/* Card 3: Holidays (Sunset Coral) */}
          <div className="p-4 bg-ef-coralSubtle rounded-card border border-ef-coralBorder shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ef-coralSurface/40 flex items-center justify-center text-ef-coral shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-ef-coral font-medium">Holidays</p>
              <p className="text-xl font-bold text-ef-coralFg">{metrics.holidays}</p>
            </div>
          </div>

          {/* Card 4: Class-Affecting Days (Aqua Blue) */}
          <div className="p-4 bg-ef-aquaSubtle rounded-card border border-ef-aquaBorder shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ef-aquaSurface/40 flex items-center justify-center text-ef-aqua shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-ef-aquaFg font-medium">Affects Classes</p>
              <p className="text-xl font-bold text-ef-aquaFg">{metrics.classAffecting}</p>
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-ef-surface p-4 rounded-card border border-ef-border shadow-sm">
          {/* Term Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ef-textMuted">Term:</span>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="text-xs font-medium bg-ef-bg border border-ef-border rounded-input px-3 py-1.5 focus:border-ef-teal"
            >
              <option value="">All Academic Terms</option>
              {academicData?.terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.name} {term.isCurrent ? "(Current)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Type Filter */}
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="text-xs bg-ef-bg border border-ef-border rounded-input px-3 py-1.5 focus:border-ef-teal"
            >
              <option value="ALL">All Event Types</option>
              <option value="EXAM">Exams</option>
              <option value="HOLIDAY">Holidays</option>
              <option value="SEMESTER_BREAK">Semester Breaks</option>
              <option value="ACADEMIC_DEADLINE">Deadlines</option>
              <option value="REGISTRATION_PERIOD">Registration Periods</option>
              <option value="OTHER">Other</option>
            </select>

            {/* Search Input */}
            <input
              type="text"
              placeholder="Search academic dates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs bg-ef-bg border border-ef-border rounded-input px-3 py-1.5 w-full sm:w-56 focus:border-ef-teal"
            />
          </div>
        </div>

        {/* Content Table / Cards */}
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center bg-ef-surface rounded-card border border-ef-border shadow-sm">
            <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
            <p className="text-xs text-ef-textMuted font-medium">Loading academic calendar dates...</p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-16 bg-ef-surface rounded-card border border-ef-border shadow-sm text-center">
            <GraduationCap className="w-12 h-12 text-ef-textMuted/40 mx-auto mb-2" />
            <p className="text-sm font-semibold text-ef-text">No academic entries found</p>
            <p className="text-xs text-ef-textMuted mt-1">
              Adjust your filters or add a new academic calendar date.
            </p>
            {canManage && (
              <button
                onClick={openCreateModal}
                className="mt-4 px-4 py-2 bg-ef-primary text-ef-primaryText text-xs font-semibold rounded-button inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add First Entry
              </button>
            )}
          </div>
        ) : (
          <div className="bg-ef-surface rounded-card border border-ef-border shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-ef-surfaceSecondary/70 text-ef-textMuted border-b border-ef-border font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Event Title & Notes</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Date Range</th>
                    <th className="px-4 py-3">Classes Affected</th>
                    {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border text-ef-text">
                  {filteredEvents.map((ev) => {
                    let typeBadgeClass = "bg-ef-surfaceSecondary text-ef-text";
                    if (ev.eventType === "EXAM") {
                      typeBadgeClass = "bg-ef-goldenSubtle text-ef-goldenFg border border-ef-goldenBorder font-bold";
                    } else if (ev.eventType === "HOLIDAY") {
                      typeBadgeClass = "bg-ef-coralSubtle text-ef-coralFg border border-ef-coralBorder font-bold";
                    } else if (ev.eventType === "SEMESTER_BREAK") {
                      typeBadgeClass = "bg-ef-periwinkleSubtle text-ef-periwinkleFg border border-ef-periwinkleBorder font-bold";
                    }

                    return (
                      <tr key={ev.id} className="hover:bg-ef-surfaceSecondary/40 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-bold text-sm text-ef-text">{ev.title}</p>
                          {ev.description && (
                            <p className="text-ef-textMuted text-[11px] mt-0.5 max-w-md line-clamp-1">
                              {ev.description}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("px-2 py-0.5 rounded-pill text-[10px]", typeBadgeClass)}>
                            {ev.eventType}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-ef-textMuted">
                          <span className="text-ef-text font-semibold">{ev.startDate.split("T")[0]}</span>
                          {ev.startDate.split("T")[0] !== ev.endDate.split("T")[0] && (
                            <span> to {ev.endDate.split("T")[0]}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {ev.affectsClasses ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ef-coral">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Yes
                            </span>
                          ) : (
                            <span className="text-ef-textMuted text-[11px]">No</span>
                          )}
                        </td>
                        {canManage && (
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => openEditModal(ev)}
                                title="Edit"
                                className="p-1.5 text-ef-textMuted hover:text-ef-teal hover:bg-ef-surfaceSecondary rounded-xs transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(ev.id)}
                                disabled={deletingId === ev.id}
                                title="Delete"
                                className="p-1.5 text-ef-textMuted hover:text-ef-danger hover:bg-ef-dangerBg rounded-xs transition-colors"
                              >
                                {deletingId === ev.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add / Edit Entry Modal */}
        {editModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ef-overlay backdrop-blur-xs">
            <div className="bg-ef-surface w-full max-w-lg rounded-card border border-ef-border shadow-popover p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-ef-text">
                    {editingEventId ? "Edit Academic Date" : "Add Academic Calendar Date"}
                  </h3>
                  <p className="text-xs text-ef-textMuted mt-0.5">
                    Configure dates for exams, holidays, registration, or academic deadlines.
                  </p>
                </div>
                <button
                  onClick={() => setEditModalOpen(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-xs"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {formError && (
                <div className="p-3 bg-ef-dangerBg text-ef-danger rounded-input text-xs font-medium">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-ef-text mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. End Semester Exams, Fall Break"
                    className="w-full p-2 bg-ef-bg border border-ef-border rounded-input focus:border-ef-teal"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-ef-text mb-1">Event Type</label>
                    <select
                      value={formEventType}
                      onChange={(e) => setFormEventType(e.target.value as any)}
                      className="w-full p-2 bg-ef-bg border border-ef-border rounded-input focus:border-ef-teal"
                    >
                      <option value="EXAM">Exam</option>
                      <option value="HOLIDAY">Holiday</option>
                      <option value="SEMESTER_BREAK">Semester Break</option>
                      <option value="ACADEMIC_DEADLINE">Academic Deadline</option>
                      <option value="REGISTRATION_PERIOD">Registration Period</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>

                  <div className="flex items-center pt-5">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formAffectsClasses}
                        onChange={(e) => setFormAffectsClasses(e.target.checked)}
                        className="rounded-xs text-ef-teal focus:ring-ef-teal"
                      />
                      <span className="font-semibold text-ef-text">Affects Classes</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-ef-text mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className="w-full p-2 bg-ef-bg border border-ef-border rounded-input focus:border-ef-teal"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-ef-text mb-1">End Date *</label>
                    <input
                      type="date"
                      required
                      value={formEndDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full p-2 bg-ef-bg border border-ef-border rounded-input focus:border-ef-teal"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-ef-text mb-1">Description / Guidelines</label>
                  <textarea
                    rows={3}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Provide details about policies, schedule, or instructions for students and faculty..."
                    className="w-full p-2 bg-ef-bg border border-ef-border rounded-input focus:border-ef-teal"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="px-4 py-2 border border-ef-border rounded-button text-xs text-ef-text hover:bg-ef-surfaceSecondary font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formSubmitting}
                    className="px-4 py-2 bg-ef-primary hover:bg-ef-primaryHover text-ef-primaryText rounded-button text-xs font-semibold shadow-xs flex items-center gap-1.5"
                  >
                    {formSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingEventId ? "Save Changes" : "Create Entry"}</span>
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
