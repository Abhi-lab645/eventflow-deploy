"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Radio,
  Clock,
  Plus,
  RefreshCw,
  Users,
  CheckCircle2,
  FileCheck,
  Building2,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Mic2,
  QrCode,
  AlertCircle,
  Megaphone,
} from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { liveOpsClient } from "../../../../lib/live-ops/client";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import {
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
  type LiveOperationsDashboardDto,
} from "@eventflow/shared";
import { cn } from "../../../../lib/utils";

export default function LiveOperationsDashboardPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { user, principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [dashboard, setDashboard] = useState<LiveOperationsDashboardDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals state
  const [showIncidentModal, setShowIncidentModal] = useState<boolean>(false);
  const [incidentTitle, setIncidentTitle] = useState<string>("");
  const [incidentDescription, setIncidentDescription] = useState<string>("");
  const [incidentSeverity, setIncidentSeverity] = useState<IncidentSeverity>(IncidentSeverity.MEDIUM);
  const [savingIncident, setSavingIncident] = useState<boolean>(false);

  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);
  const [updateTitle, setUpdateTitle] = useState<string>("");
  const [updateMessage, setUpdateMessage] = useState<string>("");
  const [updateType, setUpdateType] = useState<LiveUpdateType>(LiveUpdateType.GENERAL);
  const [notifyParticipants, setNotifyParticipants] = useState<boolean>(false);
  const [savingUpdate, setSavingUpdate] = useState<boolean>(false);

  const isOrganizer = Boolean(
    principal?.roles.includes("ORGANIZER") ||
      principal?.roles.includes("UNIVERSITY_ADMIN") ||
      principal?.roles.includes("SUPER_ADMIN") ||
      principal?.permissions.includes("event.update")
  );

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const loadData = useCallback(async (isSilent = false) => {
    try {
      if (!isSilent) setErrorMsg(null);
      const [ev, dash] = await Promise.all([
        eventsClient.getEvent(eventId),
        liveOpsClient.getLiveOperationsDashboard(eventId),
      ]);
      setEvent(ev);
      setDashboard(dash);
    } catch (err: any) {
      if (!isSilent) setErrorMsg(err.message || "Failed to load live operations telemetry.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();

    // Auto-polling every 12 seconds for live operations
    pollIntervalRef.current = setInterval(() => {
      loadData(true);
    }, 12000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentTitle.trim() || !incidentDescription.trim()) return;

    try {
      setSavingIncident(true);
      const created = await liveOpsClient.createIncident(eventId, {
        title: incidentTitle.trim(),
        description: incidentDescription.trim(),
        severity: incidentSeverity,
      });
      setIncidentTitle("");
      setIncidentDescription("");
      setShowIncidentModal(false);
      await loadData();
      router.push(`/events/${eventId}/incidents/${created.id}`);
    } catch (err: any) {
      alert(err.message || "Failed to report incident");
    } finally {
      setSavingIncident(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTitle.trim() || !updateMessage.trim()) return;

    try {
      setSavingUpdate(true);
      await liveOpsClient.publishStatusUpdate(eventId, {
        title: updateTitle.trim(),
        message: updateMessage.trim(),
        updateType,
        notifyParticipants,
      });
      setUpdateTitle("");
      setUpdateMessage("");
      setShowUpdateModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to publish update");
    } finally {
      setSavingUpdate(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="h-40 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (errorMsg || !event) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="p-6 rounded-2xl bg-[#E05828]/10 border border-[#E05828]/30 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-[#E05828] mx-auto" />
          <h2 className="text-base font-bold text-ef-text">Live Operations Dashboard Unavailable</h2>
          <p className="text-xs text-ef-textMuted max-w-md mx-auto">
            {errorMsg || "The event could not be found or you do not have permission to view operations."}
          </p>
          <div className="pt-2">
            <Link
              href={`/events/${eventId}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors"
            >
              Return to Event Overview
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const getSeverityBadge = (sev: IncidentSeverity) => {
    switch (sev) {
      case "CRITICAL":
        return "bg-[#A13460]/10 text-[#A13460] border-[#A13460]/30 font-bold";
      case "HIGH":
        return "bg-[#E05828]/10 text-[#E05828] border-[#E05828]/30 font-bold";
      case "MEDIUM":
        return "bg-[#9A680C]/10 text-[#9A680C] border-[#9A680C]/30";
      default:
        return "bg-ef-surfaceSecondary text-ef-textMuted border-ef-border";
    }
  };

  const getStatusBadge = (st: IncidentStatus) => {
    switch (st) {
      case "RESOLVED":
      case "CLOSED":
        return "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/30";
      case "INVESTIGATING":
        return "bg-ef-teal/10 text-ef-teal border-ef-teal/30";
      case "MITIGATED":
        return "bg-[#238A91]/10 text-[#238A91] border-[#238A91]/30";
      default:
        return "bg-[#E05828]/10 text-[#E05828] border-[#E05828]/30";
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Workspace Header */}
      <EventWorkspaceHeader event={event} activeTab="live-ops" canEdit={isOrganizer} />

      {/* Main Title & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display font-bold text-2xl text-ef-text">Live Operations Command Center</h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#1B6E4A]/10 text-[#1B6E4A] border border-[#1B6E4A]/30">
              <span className="w-2 h-2 rounded-full bg-[#1B6E4A] animate-pulse" />
              <span>LIVE TELEMETRY</span>
            </span>
          </div>
          <p className="text-xs text-ef-textMuted">
            Day-of-event operations, session timeline, active incidents, attendance metrics, and emergency status broadcasting.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleRefresh}
            className="p-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text transition-colors"
            title="Refresh Live Operations Telemetry"
          >
            <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
          </button>

          <Link
            href={`/events/${eventId}/check-in`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors"
          >
            <QrCode className="w-4 h-4 text-ef-teal" />
            <span>Attendance Scanner</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowIncidentModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E05828]/40 bg-[#E05828]/10 text-[#E05828] hover:bg-[#E05828]/20 text-xs font-bold transition-colors shadow-xs"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Report Incident</span>
          </button>

          {isOrganizer && (
            <button
              type="button"
              onClick={() => setShowUpdateModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors shadow-xs"
            >
              <Radio className="w-4 h-4" />
              <span>Broadcast Update</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Strip */}
      {dashboard && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Readiness */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Operational Readiness</span>
              <FileCheck className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {dashboard.readiness.mandatoryCompletionPercent}%
              </span>
              <Link
                href={`/events/${eventId}/readiness`}
                className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-0.5"
              >
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <p className="text-[11px] text-ef-textMuted">
              {dashboard.readiness.completedMandatory} of {dashboard.readiness.totalMandatory} mandatory requirements verified.
            </p>
          </div>

          {/* Card 2: Attendance */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Checked-In Attendees</span>
              <Users className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {dashboard.attendance.checkedInCount} / {dashboard.attendance.confirmedRegistrations}
              </span>
              <span className="text-xs font-bold text-[#1B6E4A]">
                {dashboard.attendance.checkInRatePercent}%
              </span>
            </div>
            <p className="text-[11px] text-ef-textMuted">
              Verified physical check-ins via QR scanner.
            </p>
          </div>

          {/* Card 3: Active Incidents */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Active Incidents</span>
              <AlertTriangle className="w-4 h-4 text-[#E05828]" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {dashboard.incidents.openCount + dashboard.incidents.investigatingCount}
              </span>
              {dashboard.incidents.criticalCount > 0 ? (
                <span className="text-xs font-bold text-[#A13460] bg-[#A13460]/10 px-2 py-0.5 rounded">
                  {dashboard.incidents.criticalCount} Critical
                </span>
              ) : (
                <span className="text-xs font-semibold text-[#1B6E4A]">
                  0 Critical
                </span>
              )}
            </div>
            <p className="text-[11px] text-ef-textMuted">
              {dashboard.incidents.openCount} open, {dashboard.incidents.investigatingCount} under investigation.
            </p>
          </div>

          {/* Card 4: Staff on Duty */}
          <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-ef-textMuted">
              <span>Staff & Operators on Duty</span>
              <Users className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-2xl text-ef-text">
                {dashboard.staffOnDuty.totalStaff}
              </span>
              <span className="text-xs font-bold text-ef-teal">
                {dashboard.staffOnDuty.activeRoles.length} Active Roles
              </span>
            </div>
            <p className="text-[11px] text-ef-textMuted">
              Logistics, soundcheck, registration desk, and operations.
            </p>
          </div>
        </div>
      )}

      {/* Active Session & Venue Timeline Card */}
      {dashboard && (
        <div className="p-5 rounded-2xl border border-ef-border bg-ef-surface shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-ef-teal/10 text-ef-teal flex items-center justify-center shrink-0">
              <Mic2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-ef-teal/10 text-ef-teal border border-ef-teal/20">
                  SESSION EXECUTION
                </span>
                <span className="text-xs font-bold text-ef-text">
                  {dashboard.activeSession ? dashboard.activeSession.title : "No Active Session Currently Scheduled"}
                </span>
              </div>
              {dashboard.activeSession ? (
                <p className="text-xs text-ef-textMuted flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-ef-textMuted" />
                    <span>
                      {new Date(dashboard.activeSession.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      {" - "}
                      {new Date(dashboard.activeSession.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </span>
                  {dashboard.activeSession.room && (
                    <span>• Room: {dashboard.activeSession.room}</span>
                  )}
                </p>
              ) : (
                <p className="text-xs text-ef-textMuted">
                  Venue: {dashboard.event.venueName || "Online / Not Assigned"}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end md:self-auto shrink-0">
            <Link
              href={`/events/${eventId}/schedule`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-ef-border bg-ef-surface hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors"
            >
              <span>View Agenda Timeline</span>
              <ArrowRight className="w-3.5 h-3.5 text-ef-teal" />
            </Link>
          </div>
        </div>
      )}

      {/* Main Grid: Active Incidents & Live Updates Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Active Incidents */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E05828]" />
              <h2 className="font-display font-bold text-lg text-ef-text">Operational Incidents</h2>
            </div>
            <Link
              href={`/events/${eventId}/incidents`}
              className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-0.5"
            >
              <span>View All Incidents</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {dashboard && dashboard.incidents.recentIncidents.length === 0 ? (
            <div className="p-8 text-center bg-ef-surface border border-ef-border rounded-2xl space-y-2 shadow-xs">
              <CheckCircle2 className="w-8 h-8 text-[#1B6E4A] mx-auto" />
              <h3 className="font-display font-bold text-base text-ef-text">Zero Active Incidents</h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                No open problems logged for this event. Event operators can report issues instantly as they occur.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard?.incidents.recentIncidents.map((inc) => (
                <div
                  key={inc.id}
                  onClick={() => router.push(`/events/${eventId}/incidents/${inc.id}`)}
                  className="p-4 rounded-2xl bg-ef-surface border border-ef-border hover:border-ef-teal/50 transition-all shadow-xs space-y-2 cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] border",
                            getSeverityBadge(inc.severity)
                          )}
                        >
                          {inc.severity}
                        </span>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold border",
                            getStatusBadge(inc.status)
                          )}
                        >
                          {inc.status}
                        </span>
                        <span className="text-[11px] text-ef-textMuted">
                          by {inc.reporterName}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                        {inc.title}
                      </h4>
                    </div>

                    <ArrowRight className="w-4 h-4 text-ef-textMuted group-hover:text-ef-teal transition-colors shrink-0 pt-1" />
                  </div>

                  <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
                    {inc.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-ef-textMuted pt-1 border-t border-ef-border/60">
                    <span>{inc.updatesCount} timeline updates</span>
                    <span>
                      {new Date(inc.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Live Event Status Updates */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-ef-teal" />
              <h2 className="font-display font-bold text-lg text-ef-text">Published Event Updates</h2>
            </div>
            <Link
              href={`/events/${eventId}/updates`}
              className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-0.5"
            >
              <span>All Updates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {dashboard && dashboard.liveUpdates.length === 0 ? (
            <div className="p-8 text-center bg-ef-surface border border-ef-border rounded-2xl space-y-2 shadow-xs">
              <Radio className="w-8 h-8 text-ef-textMuted mx-auto" />
              <h3 className="font-display font-bold text-base text-ef-text">No Updates Published Yet</h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                Broadcast official delay announcements, room changes, or general notes to keep attendees informed.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard?.liveUpdates.map((upd) => (
                <div
                  key={upd.id}
                  className="p-4 rounded-2xl bg-ef-surface border border-ef-border shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-ef-teal/10 text-ef-teal border border-ef-teal/20">
                        {upd.updateType}
                      </span>
                      <h4 className="text-sm font-bold text-ef-text">{upd.title}</h4>
                    </div>
                    <span className="text-[11px] text-ef-textMuted shrink-0">
                      {new Date(upd.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  <p className="text-xs text-ef-text leading-relaxed whitespace-pre-line">
                    {upd.message}
                  </p>

                  <div className="text-[11px] text-ef-textMuted pt-1">
                    Published by {upd.authorName}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Report Incident */}
      {showIncidentModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-ef-surface border border-ef-border rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-ef-text">
              <AlertTriangle className="w-5 h-5 text-[#E05828]" />
              <span>Report Operational Incident</span>
            </div>
            <p className="text-xs text-ef-textMuted">
              Log an equipment failure, schedule disruption, registration delay, or safety concern.
            </p>

            <form onSubmit={handleReportIncident} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Incident Headline *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Main Podium Mic Battery Dead"
                  value={incidentTitle}
                  onChange={(e) => setIncidentTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Severity Level</label>
                <select
                  value={incidentSeverity}
                  onChange={(e) => setIncidentSeverity(e.target.value as IncidentSeverity)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                >
                  <option value={IncidentSeverity.LOW}>LOW — Minor issue, minimal impact</option>
                  <option value={IncidentSeverity.MEDIUM}>MEDIUM — Disruption affecting normal flow</option>
                  <option value={IncidentSeverity.HIGH}>HIGH — Significant disruption requiring immediate attention</option>
                  <option value={IncidentSeverity.CRITICAL}>CRITICAL — Urgent safety or complete event halt</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Description & Context *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe location, affected session, symptoms, and immediate steps taken..."
                  value={incidentDescription}
                  onChange={(e) => setIncidentDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIncidentModal(false)}
                  className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingIncident || !incidentTitle.trim() || !incidentDescription.trim()}
                  className="px-4 py-2 rounded-xl bg-[#E05828] text-white text-xs font-bold hover:bg-[#c94b1f] transition-colors disabled:opacity-50"
                >
                  {savingIncident ? "Logging..." : "Report Incident"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Broadcast Live Update */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-ef-surface border border-ef-border rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-ef-text">
              <Radio className="w-5 h-5 text-ef-teal" />
              <span>Broadcast Live Event Update</span>
            </div>
            <p className="text-xs text-ef-textMuted">
              Publish an official update visible to all attendees and staff on the event dashboard.
            </p>

            <form onSubmit={handlePublishUpdate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Update Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Session 2 Moved to Hall B"
                  value={updateTitle}
                  onChange={(e) => setUpdateTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Update Type</label>
                <select
                  value={updateType}
                  onChange={(e) => setUpdateType(e.target.value as LiveUpdateType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                >
                  <option value={LiveUpdateType.GENERAL}>GENERAL — General announcement</option>
                  <option value={LiveUpdateType.DELAY}>DELAY — Schedule postponement or delay</option>
                  <option value={LiveUpdateType.VENUE_CHANGE}>VENUE_CHANGE — Room or location shift</option>
                  <option value={LiveUpdateType.ANNOUNCEMENT}>ANNOUNCEMENT — Speaker or agenda update</option>
                  <option value={LiveUpdateType.RESULTS}>RESULTS — Competition results or awards</option>
                  <option value={LiveUpdateType.EMERGENCY}>EMERGENCY — Urgent institutional notice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-ef-text mb-1">Message Body *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Detailed instructions or context for participants..."
                  value={updateMessage}
                  onChange={(e) => setUpdateMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surface text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                />
              </div>

              <div className="p-3 rounded-xl bg-ef-surfaceSecondary/60 border border-ef-border flex items-center gap-3">
                <input
                  type="checkbox"
                  id="notifyParticipants"
                  checked={notifyParticipants}
                  onChange={(e) => setNotifyParticipants(e.target.checked)}
                  className="w-4 h-4 rounded text-ef-teal focus:ring-ef-teal cursor-pointer"
                />
                <label htmlFor="notifyParticipants" className="text-xs font-semibold text-ef-text cursor-pointer">
                  Notify registered participants via in-app alerts & bell
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(false)}
                  className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUpdate || !updateTitle.trim() || !updateMessage.trim()}
                  className="px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealDark transition-colors disabled:opacity-50"
                >
                  {savingUpdate ? "Broadcasting..." : "Broadcast Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
