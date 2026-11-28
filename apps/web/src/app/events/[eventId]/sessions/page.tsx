"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Mic2,
  Clock,
  Users,
  Plus,
  Edit2,
  Trash2,
  User,
  Building,
  Briefcase,
  BookOpen,
  Loader2,
  AlertCircle,
  X,
  CheckCircle2,
  Calendar,
  Sparkles,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import {
  eventsClient,
  type EventDetailItem,
  type EventSession,
  type SpeakerDetail,
  EventApiError,
} from "../../../../lib/events/client";

export default function EventSessionsPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [sessions, setSessions] = useState<EventSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Filter by session type
  const [selectedType, setSelectedType] = useState<string>("ALL");

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<EventSession | null>(null);
  const [deletingSession, setDeletingSession] = useState<EventSession | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form fields
  const [formTitle, setFormTitle] = useState("");
  const [formSessionType, setFormSessionType] = useState("WORKSHOP");
  const [formCapacity, setFormCapacity] = useState("");
  const [formStartTime, setFormStartTime] = useState("");
  const [formEndTime, setFormEndTime] = useState("");
  const [formSpeakers, setFormSpeakers] = useState<SpeakerDetail[]>([]);

  const canEdit =
    Boolean(event) &&
    (event?.status === "DRAFT" || event?.status === "APPROVED") &&
    (principal?.permissions?.includes("event.update") ||
      principal?.roles?.some((r) => ["ORGANIZER", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase())));

  // Load event and sessions
  useEffect(() => {
    async function loadData() {
      if (!eventIdOrSlug) return;
      try {
        setLoading(true);
        setErrorMsg(null);
        const eventData = await eventsClient.getEvent(eventIdOrSlug);
        setEvent(eventData);

        const sessList = await eventsClient.getSessions(eventData.id);
        setSessions(sessList || []);
      } catch (err: any) {
        console.error("Failed to load sessions data", err);
        setErrorMsg(err?.message || "Failed to load event sessions.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [eventIdOrSlug]);

  // Session Types list for filter pills
  const CORE_SESSION_TYPES = ["WORKSHOP", "KEYNOTE", "PANEL", "TECH_TALK", "DEMO", "PRESENTATION"];
  const hasOtherSessionTypes = sessions.some((sess) => {
    const normalized = (sess.sessionType || "").trim().toUpperCase();
    return !normalized || !CORE_SESSION_TYPES.includes(normalized);
  });
  const availableTypes = hasOtherSessionTypes
    ? ["ALL", ...CORE_SESSION_TYPES, "OTHER"]
    : ["ALL", ...CORE_SESSION_TYPES];

  const filteredSessions = sessions.filter((sess) => {
    if (selectedType === "ALL") return true;
    const normalized = (sess.sessionType || "").trim().toUpperCase();
    if (selectedType === "OTHER") {
      return !normalized || !CORE_SESSION_TYPES.includes(normalized);
    }
    return normalized === selectedType;
  });

  // Open Add Session Modal
  const handleOpenCreateModal = () => {
    if (!event) return;
    setEditingSession(null);
    setFormTitle("");
    setFormSessionType("WORKSHOP");
    setFormCapacity("");
    setModalError(null);
    setFormSpeakers([
      {
        name: "",
        title: "",
        organization: "",
        topic: "",
        bio: "",
      },
    ]);

    const baseStart = new Date(event.startTime);
    const startLocal = new Date(baseStart.getTime() - baseStart.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    const defaultEnd = new Date(baseStart.getTime() + 90 * 60000);
    const endLocal = new Date(defaultEnd.getTime() - defaultEnd.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormStartTime(startLocal);
    setFormEndTime(endLocal);
    setIsModalOpen(true);
  };

  // Open Edit Session Modal
  const handleOpenEditModal = (sess: EventSession) => {
    setEditingSession(sess);
    setFormTitle(sess.title);
    setFormSessionType(sess.sessionType || "WORKSHOP");
    setFormCapacity(sess.capacity ? sess.capacity.toString() : "");
    setModalError(null);

    const sD = new Date(sess.startTime);
    const startLocal = new Date(sD.getTime() - sD.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    const eD = new Date(sess.endTime);
    const endLocal = new Date(eD.getTime() - eD.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormStartTime(startLocal);
    setFormEndTime(endLocal);

    if (sess.speakerDetails && Array.isArray(sess.speakerDetails) && sess.speakerDetails.length > 0) {
      setFormSpeakers(sess.speakerDetails);
    } else {
      setFormSpeakers([]);
    }

    setIsModalOpen(true);
  };

  // Speaker row controls
  const handleAddSpeaker = () => {
    setFormSpeakers((prev) => [
      ...prev,
      { name: "", title: "", organization: "", topic: "", bio: "" },
    ]);
  };

  const handleRemoveSpeaker = (index: number) => {
    setFormSpeakers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSpeakerChange = (index: number, field: keyof SpeakerDetail, value: string) => {
    setFormSpeakers((prev) => {
      const copy = [...prev];
      const target = copy[index];
      if (target) {
        copy[index] = { ...target, [field]: value };
      }
      return copy;
    });
  };

  // Save Session
  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setModalError(null);

    if (!formTitle.trim()) {
      setModalError("Session title is required.");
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
        `Session times must fall within event boundaries (${eventStart.toLocaleDateString()} to ${eventEnd.toLocaleDateString()}).`,
      );
      return;
    }

    // Filter valid speakers (with non-empty name)
    const validSpeakers = formSpeakers
      .map((s) => ({
        name: s.name.trim(),
        title: s.title?.trim() || null,
        organization: s.organization?.trim() || null,
        topic: s.topic?.trim() || null,
        bio: s.bio?.trim() || null,
      }))
      .filter((s) => s.name.length > 0);

    const capacityNum = formCapacity ? parseInt(formCapacity, 10) : null;
    if (capacityNum !== null && (isNaN(capacityNum) || capacityNum <= 0)) {
      setModalError("Capacity must be a positive integer.");
      return;
    }

    try {
      setModalLoading(true);

      if (editingSession) {
        const updated = await eventsClient.updateSession(event.id, editingSession.id, {
          title: formTitle.trim(),
          sessionType: formSessionType,
          capacity: capacityNum,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          speakerDetails: validSpeakers.length > 0 ? validSpeakers : null,
        });

        setSessions((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s)),
        );
        setFeedbackMsg(`Updated session "${updated.title}".`);
      } else {
        const created = await eventsClient.createSession(event.id, {
          title: formTitle.trim(),
          sessionType: formSessionType,
          capacity: capacityNum,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          speakerDetails: validSpeakers.length > 0 ? validSpeakers : null,
        });

        setSessions((prev) => [...prev, created]);
        setFeedbackMsg(`Created session "${created.title}".`);
      }

      setIsModalOpen(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      console.error("Failed to save session", err);
      setModalError(err?.message || "Failed to save session.");
    } finally {
      setModalLoading(false);
    }
  };

  // Delete Session
  const handleConfirmDelete = async () => {
    if (!event || !deletingSession) return;
    try {
      setModalLoading(true);
      await eventsClient.deleteSession(event.id, deletingSession.id);
      setSessions((prev) => prev.filter((s) => s.id !== deletingSession.id));
      setFeedbackMsg(`Removed session "${deletingSession.title}".`);
      setDeletingSession(null);
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      console.error("Failed to delete session", err);
      setErrorMsg(err?.message || "Failed to delete session.");
    } finally {
      setModalLoading(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Session Management">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">
            Loading authoritative event sessions and speaker rosters...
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
            Unable to Load Sessions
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
    <AppShell title={`Sessions: ${event.title}`}>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Workspace Sub-Navigation Header */}
        <EventWorkspaceHeader
          event={event}
          activeTab="sessions"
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

        {/* Action Controls & Filter Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
            {availableTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedType === type
                    ? "bg-ef-sage text-ef-teal border border-ef-teal/30 shadow-xs"
                    : "bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text border border-ef-border"
                }`}
              >
                {type === "ALL" ? `All Sessions (${sessions.length})` : type.replace("_", " ")}
              </button>
            ))}
          </div>

          {/* Add Session Button */}
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-bold shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Event Session</span>
            </button>
          )}
        </div>

        {/* Sessions Grid */}
        {filteredSessions.length === 0 ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 text-center shadow-xs space-y-3">
            <Mic2 className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
            <h4 className="text-sm font-bold text-ef-text">No Sessions Found</h4>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              Organize breakout tracks, keynotes, workshops, and panel sessions with detailed speaker biographies.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-bold hover:bg-ef-primaryHover shadow-xs transition-colors mt-2"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Session</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredSessions.map((sess) => {
              const sTime = new Date(sess.startTime);
              const eTime = new Date(sess.endTime);
              const speakers = Array.isArray(sess.speakerDetails) ? sess.speakerDetails : [];

              return (
                <div
                  key={sess.id}
                  className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs hover:border-ef-teal/40 transition-colors flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Header: Session Type Badge & Actions */}
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-ef-powder text-ef-powderFg border border-ef-powderFg/20">
                        {sess.sessionType || "SESSION"}
                      </span>

                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(sess)}
                            className="p-1.5 text-ef-textMuted hover:text-ef-teal rounded-md transition-colors"
                            title="Edit session"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSession(sess)}
                            className="p-1.5 text-ef-textMuted hover:text-ef-destructive rounded-md transition-colors"
                            title="Delete session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Title */}
                    <h4 className="font-display font-bold text-base text-ef-text line-clamp-2">
                      {sess.title}
                    </h4>

                    {/* Metadata Strip */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ef-textMuted">
                      <div className="flex items-center gap-1 text-ef-teal font-semibold">
                        <Clock className="w-3.5 h-3.5 text-ef-teal" />
                        <span>
                          {sTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} –{" "}
                          {eTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-ef-textMuted" />
                        <span>{sess.capacity ? `${sess.capacity} seats` : "Open Capacity"}</span>
                      </div>
                    </div>

                    {/* Speakers Card Section */}
                    {speakers.length > 0 && (
                      <div className="pt-3 border-t border-ef-border/60 space-y-2">
                        <span className="text-[11px] font-bold text-ef-textMuted uppercase tracking-wider">
                          Distinguished Speakers ({speakers.length})
                        </span>

                        <div className="space-y-2">
                          {speakers.map((sp, sIdx) => (
                            <div
                              key={sIdx}
                              className="p-3 rounded-xl bg-ef-surfaceSecondary/70 border border-ef-border/50 flex items-start gap-3"
                            >
                              <div className="w-8 h-8 rounded-full bg-ef-sage text-ef-teal font-bold text-xs flex items-center justify-center shrink-0">
                                {sp.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                <div className="text-xs font-bold text-ef-text truncate">
                                  {sp.name}
                                </div>
                                {(sp.title || sp.organization) && (
                                  <div className="text-[11px] text-ef-textMuted truncate">
                                    {sp.title}
                                    {sp.title && sp.organization ? " • " : ""}
                                    {sp.organization}
                                  </div>
                                )}
                                {sp.topic && (
                                  <div className="text-[11px] text-ef-teal font-medium truncate mt-0.5">
                                    Topic: {sp.topic}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Add or Edit Session */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <h3 className="font-display font-bold text-lg text-ef-text">
                  {editingSession ? "Edit Event Session" : "Create Event Session"}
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

              <form onSubmit={handleSaveSession} className="space-y-4 text-xs sm:text-sm">
                <div className="space-y-1.5">
                  <label className="block font-semibold text-ef-text">
                    Session Title <span className="text-ef-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Modern Full-Stack Distributed Architectures"
                    className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-ef-text">
                      Session Type
                    </label>
                    <select
                      value={formSessionType}
                      onChange={(e) => setFormSessionType(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                    >
                      <option value="WORKSHOP">Workshop</option>
                      <option value="KEYNOTE">Keynote Address</option>
                      <option value="PANEL">Panel Discussion</option>
                      <option value="TECH_TALK">Technical Talk</option>
                      <option value="DEMO">Live Demonstration</option>
                      <option value="PRESENTATION">Presentation</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-ef-text">
                      Capacity Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formCapacity}
                      onChange={(e) => setFormCapacity(e.target.value)}
                      placeholder="e.g. 80 (leave blank for open)"
                      className="w-full h-10 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                    />
                  </div>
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

                {/* Speakers Array Editor */}
                <div className="pt-3 border-t border-ef-border space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-ef-text text-xs uppercase tracking-wider">
                      Speakers / Presenters
                    </label>
                    <button
                      type="button"
                      onClick={handleAddSpeaker}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-ef-teal hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Speaker</span>
                    </button>
                  </div>

                  {formSpeakers.length === 0 ? (
                    <p className="text-xs text-ef-textMuted italic">
                      No speakers attached. Click &quot;Add Speaker&quot; to assign keynote or session
                      speakers.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {formSpeakers.map((sp, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border space-y-2.5 relative"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ef-text">
                              Speaker #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSpeaker(idx)}
                              className="text-ef-textMuted hover:text-ef-destructive p-1 rounded"
                              title="Remove speaker"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={sp.name}
                              onChange={(e) => handleSpeakerChange(idx, "name", e.target.value)}
                              placeholder="Speaker Full Name *"
                              className="h-9 px-2.5 rounded-lg bg-ef-surface border border-ef-border text-xs text-ef-text focus:outline-none focus:border-ef-teal"
                            />
                            <input
                              type="text"
                              value={sp.title || ""}
                              onChange={(e) => handleSpeakerChange(idx, "title", e.target.value)}
                              placeholder="Job Title (e.g. Principal Engineer)"
                              className="h-9 px-2.5 rounded-lg bg-ef-surface border border-ef-border text-xs text-ef-text focus:outline-none focus:border-ef-teal"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={sp.organization || ""}
                              onChange={(e) =>
                                handleSpeakerChange(idx, "organization", e.target.value)
                              }
                              placeholder="Organization (e.g. DeepMind / IITB)"
                              className="h-9 px-2.5 rounded-lg bg-ef-surface border border-ef-border text-xs text-ef-text focus:outline-none focus:border-ef-teal"
                            />
                            <input
                              type="text"
                              value={sp.topic || ""}
                              onChange={(e) => handleSpeakerChange(idx, "topic", e.target.value)}
                              placeholder="Presentation Topic"
                              className="h-9 px-2.5 rounded-lg bg-ef-surface border border-ef-border text-xs text-ef-text focus:outline-none focus:border-ef-teal"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                    <span>{editingSession ? "Update Session" : "Create Session"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Delete Confirmation */}
        {deletingSession && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-sm w-full p-6 shadow-xl space-y-4 text-center animate-in fade-in zoom-in-95 duration-150">
              <div className="w-12 h-12 rounded-full bg-ef-destructive/10 text-ef-destructive flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-ef-text">
                  Delete Event Session?
                </h3>
                <p className="text-xs text-ef-textMuted">
                  Are you sure you want to remove &quot;{deletingSession.title}&quot;?
                </p>
              </div>

              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingSession(null)}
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
                  <span>Delete Session</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
