"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Radio,
  Send,
  Plus,
  Play,
  Check,
  RotateCcw,
  ShieldAlert,
  ChevronRight,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../../../../../contexts/AuthContext";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { liveOpsClient } from "../../../../../lib/live-ops/client";
import { EventWorkspaceHeader } from "../../../../../components/events/EventWorkspaceHeader";
import {
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
  type IncidentDetailDto,
  type TransitionIncidentStatusInput,
  type CreateEventStatusUpdateInput,
} from "@eventflow/shared";
import { cn } from "../../../../../lib/utils";

export default function IncidentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const incidentId = String(params.incidentId);
  const { user, principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [incident, setIncident] = useState<IncidentDetailDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Transition Modal State
  const [targetStatus, setTargetStatus] = useState<IncidentStatus | null>(null);
  const [transitionNotes, setTransitionNotes] = useState<string>("");
  const [transitioning, setTransitioning] = useState<boolean>(false);

  // Add Note State
  const [newNote, setNewNote] = useState<string>("");
  const [addingNote, setAddingNote] = useState<boolean>(false);

  // Broadcast Modal
  const [showBroadcastModal, setShowBroadcastModal] = useState<boolean>(false);
  const [broadcastTitle, setBroadcastTitle] = useState<string>("");
  const [broadcastMessage, setBroadcastMessage] = useState<string>("");
  const [broadcastType, setBroadcastType] = useState<LiveUpdateType>(LiveUpdateType.DELAY);
  const [notifyParticipants, setNotifyParticipants] = useState<boolean>(false);
  const [broadcasting, setBroadcasting] = useState<boolean>(false);

  const isStaffOrOrganizer = Boolean(
    principal?.roles.includes("ORGANIZER") ||
      principal?.roles.includes("UNIVERSITY_ADMIN") ||
      principal?.roles.includes("SUPER_ADMIN") ||
      principal?.permissions.includes("event.update") ||
      principal?.roles.includes("FACULTY")
  );

  const loadData = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [ev, inc] = await Promise.all([
        eventsClient.getEvent(eventId),
        liveOpsClient.getIncident(eventId, incidentId),
      ]);
      setEvent(ev);
      setIncident(inc);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load incident details.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId, incidentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const executeTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetStatus) return;

    try {
      setTransitioning(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const input: TransitionIncidentStatusInput = {
        status: targetStatus,
        updateNotes:
          transitionNotes.trim() || `Status updated from ${incident?.status} to ${targetStatus}`,
      };

      const updated = await liveOpsClient.transitionIncidentStatus(eventId, incidentId, input);
      setIncident(updated);
      setTargetStatus(null);
      setTransitionNotes("");
      setSuccessMsg(`Incident transitioned to ${updated.status} successfully.`);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to transition incident status.");
    } finally {
      setTransitioning(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;

    try {
      setAddingNote(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const updated = await liveOpsClient.addIncidentUpdate(eventId, incidentId, newNote.trim());
      setIncident(updated);
      setNewNote("");
      setSuccessMsg("Incident timeline note added.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to add timeline note.");
    } finally {
      setAddingNote(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;

    try {
      setBroadcasting(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const input: CreateEventStatusUpdateInput = {
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        updateType: broadcastType,
        notifyParticipants,
      };

      await liveOpsClient.publishStatusUpdate(eventId, input);
      setShowBroadcastModal(false);
      setBroadcastTitle("");
      setBroadcastMessage("");
      setSuccessMsg("Live event status broadcast published successfully.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to publish live update.");
    } finally {
      setBroadcasting(false);
    }
  };

  const openBroadcastWithIncidentContext = () => {
    if (!incident) return;
    setBroadcastTitle(`Operational Notice: ${incident.title}`);
    setBroadcastMessage(
      `Update regarding ${incident.title}: Response teams have taken action. Status is currently ${incident.status}.`
    );
    setBroadcastType(
      incident.severity === IncidentSeverity.CRITICAL
        ? LiveUpdateType.EMERGENCY
        : LiveUpdateType.DELAY
    );
    setShowBroadcastModal(true);
  };

  const getSeverityBadge = (severity: IncidentSeverity) => {
    switch (severity) {
      case IncidentSeverity.CRITICAL:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            CRITICAL SEVERITY
          </span>
        );
      case IncidentSeverity.HIGH:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
            HIGH SEVERITY
          </span>
        );
      case IncidentSeverity.MEDIUM:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            MEDIUM SEVERITY
          </span>
        );
      case IncidentSeverity.LOW:
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200">
            LOW SEVERITY
          </span>
        );
    }
  };

  const getStatusBadge = (status: IncidentStatus) => {
    switch (status) {
      case IncidentStatus.OPEN:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            OPEN
          </span>
        );
      case IncidentStatus.INVESTIGATING:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            INVESTIGATING
          </span>
        );
      case IncidentStatus.MITIGATED:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            MITIGATED
          </span>
        );
      case IncidentStatus.RESOLVED:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            RESOLVED
          </span>
        );
      case IncidentStatus.CLOSED:
      default:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
            CLOSED
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] text-[#202A35]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Workspace Navigation Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="incidents"
            canEdit={isStaffOrOrganizer}
          />
        )}

        {/* Back Link & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link
            href={`/events/${eventId}/incidents`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Operational Incidents Roster
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 text-[#627080]", refreshing && "animate-spin")} />
              Refresh
            </button>
            {isStaffOrOrganizer && (
              <button
                onClick={openBroadcastWithIncidentContext}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#238A91] text-white text-xs font-medium hover:bg-[#1c6f75] transition-colors shadow-sm"
              >
                <Radio className="w-3.5 h-3.5" />
                Broadcast Status Update
              </button>
            )}
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Action Error</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700 text-xs">
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Success</p>
              <p className="mt-0.5">{successMsg}</p>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700 text-xs">
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
            <RefreshCw className="w-8 h-8 text-[#176B63] animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-[#202A35]">Loading incident details...</p>
          </div>
        ) : !incident ? (
          <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
            <ShieldAlert className="w-12 h-12 text-[#627080] mx-auto mb-3 opacity-40" />
            <h3 className="text-base font-semibold text-[#202A35]">Incident Not Found</h3>
            <p className="text-sm text-[#627080] mt-1">
              The requested incident could not be found or you do not have permission to view it.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Incident Header, Description, State Controls, Timeline */}
            <div className="lg:col-span-2 space-y-6">
              {/* Incident Header Box */}
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {getSeverityBadge(incident.severity)}
                    {getStatusBadge(incident.status)}
                  </div>
                  <span className="text-xs text-[#627080] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Reported on {new Date(incident.createdAt).toLocaleString()}
                  </span>
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-[#202A35]">{incident.title}</h1>
                  <p className="text-sm text-[#627080] mt-3 whitespace-pre-wrap leading-relaxed">
                    {incident.description}
                  </p>
                </div>

                {incident.resolvedAt && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      Incident officially resolved on {new Date(incident.resolvedAt).toLocaleString()}.
                    </span>
                  </div>
                )}
              </div>

              {/* State Machine Transition Controls (Staff/Organizers Only) */}
              {isStaffOrOrganizer && (
                <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                    <div>
                      <h2 className="text-sm font-bold text-[#202A35] uppercase tracking-wider">
                        Operational Lifecycle Transition
                      </h2>
                      <p className="text-xs text-[#627080]">
                        Deterministic state machine: current status is{" "}
                        <span className="font-semibold text-[#176B63]">{incident.status}</span>.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {incident.status === IncidentStatus.OPEN && (
                      <>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.INVESTIGATING)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Start Investigation
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.MITIGATED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Mitigated
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.RESOLVED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                      </>
                    )}

                    {incident.status === IncidentStatus.INVESTIGATING && (
                      <>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.MITIGATED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Mitigated
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.RESOLVED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.CLOSED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-600 text-white text-xs font-semibold hover:bg-slate-700 transition-colors shadow-sm"
                        >
                          Close Incident
                        </button>
                      </>
                    )}

                    {incident.status === IncidentStatus.MITIGATED && (
                      <>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.RESOLVED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.INVESTIGATING)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Resume Investigation
                        </button>
                      </>
                    )}

                    {incident.status === IncidentStatus.RESOLVED && (
                      <>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.CLOSED)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-600 text-white text-xs font-semibold hover:bg-slate-700 transition-colors shadow-sm"
                        >
                          Archive / Close
                        </button>
                        <button
                          onClick={() => setTargetStatus(IncidentStatus.INVESTIGATING)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors shadow-sm"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reopen Incident
                        </button>
                      </>
                    )}

                    {incident.status === IncidentStatus.CLOSED && (
                      <button
                        onClick={() => setTargetStatus(IncidentStatus.INVESTIGATING)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors shadow-sm"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reopen Incident
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Timeline of Incident Updates */}
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm space-y-6">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-[#176B63]" />
                    <h2 className="text-base font-bold text-[#202A35]">
                      Chronological Incident Timeline
                    </h2>
                  </div>
                  <span className="text-xs text-[#627080]">
                    {incident.updates.length} {incident.updates.length === 1 ? "entry" : "entries"}
                  </span>
                </div>

                {/* Updates timeline list */}
                <div className="space-y-4">
                  {incident.updates.map((upd, idx) => (
                    <div
                      key={upd.id}
                      className="relative pl-6 pb-4 border-l-2 border-[#E2E7EB] last:border-l-0 last:pb-0"
                    >
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-white border-2 border-[#176B63] flex items-center justify-center" />
                      <div className="bg-[#F6F8F9] rounded-xl p-4 border border-[#E2E7EB] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#627080]">
                          <div className="flex items-center gap-2 font-medium">
                            <User className="w-3.5 h-3.5 text-[#176B63]" />
                            <span>Staff Member</span>
                            {upd.previousStatus && upd.newStatus && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B63] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                                {upd.previousStatus} <ChevronRight className="w-3 h-3" /> {upd.newStatus}
                              </span>
                            )}
                          </div>
                          <span>{new Date(upd.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="text-sm text-[#202A35] leading-relaxed whitespace-pre-wrap">
                          {upd.updateNotes}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Timeline Note Form */}
                {isStaffOrOrganizer && incident.status !== IncidentStatus.CLOSED && (
                  <form onSubmit={handleAddNote} className="pt-4 border-t border-[#E2E7EB] space-y-3">
                    <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider">
                      Add Operational Progress Note
                    </label>
                    <textarea
                      rows={2}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="Add an update on inspection, vendor status, attendee communications..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={addingNote || !newNote.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-medium hover:bg-[#12574F] transition-colors disabled:opacity-50 shadow-sm"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {addingNote ? "Adding Note..." : "Post Progress Note"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Right Col: Quick Actions, Operations Summary */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-sm space-y-4">
                <h3 className="text-xs font-bold text-[#202A35] uppercase tracking-wider">
                  Operational Context
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Event</span>
                    <span className="font-semibold text-[#202A35] text-right truncate max-w-[160px]">
                      {event?.title || eventId}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Severity</span>
                    <span className="font-semibold text-[#202A35]">{incident.severity}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Status</span>
                    <span className="font-semibold text-[#202A35]">{incident.status}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Reported At</span>
                    <span className="font-semibold text-[#202A35]">
                      {new Date(incident.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {incident.resolvedAt && (
                    <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                      <span className="text-[#627080]">Resolved At</span>
                      <span className="font-semibold text-emerald-600">
                        {new Date(incident.resolvedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <Link
                    href={`/events/${eventId}/live-ops`}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E7EB] text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors"
                  >
                    View Live Operations Center
                  </Link>
                </div>
              </div>

              {/* Safety & Protocol Notice */}
              <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-5 space-y-2 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-bold text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Incident Protocol Invariant
                </div>
                <p className="leading-relaxed">
                  All status transitions are locked via transactional concurrency guards in PostgreSQL.
                  Every state change generates an immutable audit record.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Transition Modal */}
        {targetStatus && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E7EB] space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                <h3 className="text-base font-bold text-[#202A35]">
                  Transition Status to {targetStatus}
                </h3>
                <button
                  onClick={() => setTargetStatus(null)}
                  className="p-1 rounded-lg hover:bg-[#F0F3F5] text-[#627080]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={executeTransition} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Transition Notes / Rationale (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={transitionNotes}
                    onChange={(e) => setTransitionNotes(e.target.value)}
                    placeholder={`Explain the basis for moving this incident to ${targetStatus}...`}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setTargetStatus(null)}
                    className="px-4 py-2 rounded-lg border border-[#E2E7EB] text-xs font-medium text-[#627080] hover:bg-[#F0F3F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={transitioning}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {transitioning ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Updating...
                      </>
                    ) : (
                      `Confirm Transition to ${targetStatus}`
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Broadcast Modal */}
        {showBroadcastModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E7EB] space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-teal-50 text-[#238A91]">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#202A35]">
                      Broadcast Live Status Update
                    </h3>
                    <p className="text-xs text-[#627080]">
                      Send an official alert or announcement regarding this incident.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowBroadcastModal(false)}
                  className="p-1 rounded-lg hover:bg-[#F0F3F5] text-[#627080]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleBroadcast} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Update Type <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { type: LiveUpdateType.DELAY, label: "Delay / Schedule" },
                      { type: LiveUpdateType.VENUE_CHANGE, label: "Venue Change" },
                      { type: LiveUpdateType.EMERGENCY, label: "Emergency" },
                      { type: LiveUpdateType.GENERAL, label: "General Notice" },
                      { type: LiveUpdateType.ANNOUNCEMENT, label: "Announcement" },
                      { type: LiveUpdateType.RESULTS, label: "Results" },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.type}
                        onClick={() => setBroadcastType(opt.type)}
                        className={cn(
                          "px-2.5 py-1.5 rounded-lg border text-xs font-medium text-center transition-colors",
                          broadcastType === opt.type
                            ? "border-[#238A91] bg-teal-50 text-[#238A91] font-bold"
                            : "border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#202A35]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Headline <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="e.g. Session Delayed by 15 Minutes"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#238A91]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Message Body <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="Provide clear, concise guidance to attendees..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#238A91]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#202A35]">
                      Send In-App Notification to Registered Participants
                    </p>
                    <p className="text-[11px] text-[#627080]">
                      Fan out notification to attendee inboxes immediately.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyParticipants}
                    onChange={(e) => setNotifyParticipants(e.target.checked)}
                    className="w-4 h-4 rounded text-[#238A91] focus:ring-[#238A91]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setShowBroadcastModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E2E7EB] text-xs font-medium text-[#627080] hover:bg-[#F0F3F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={broadcasting || !broadcastTitle.trim() || !broadcastMessage.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#238A91] text-white text-xs font-semibold hover:bg-[#1c6f75] transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {broadcasting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      "Publish Broadcast"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
