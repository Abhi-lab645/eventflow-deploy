"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Radio,
  Activity,
  AlertCircle,
  X,
} from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { liveOpsClient } from "../../../../lib/live-ops/client";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import {
  IncidentSeverity,
  IncidentStatus,
  type IncidentDto,
  type CreateIncidentInput,
} from "@eventflow/shared";
import { cn } from "../../../../lib/utils";

export default function EventIncidentsPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { user, principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [incidents, setIncidents] = useState<IncidentDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Report Modal
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [reportTitle, setReportTitle] = useState<string>("");
  const [reportDescription, setReportDescription] = useState<string>("");
  const [reportSeverity, setReportSeverity] = useState<IncidentSeverity>(IncidentSeverity.MEDIUM);
  const [submittingReport, setSubmittingReport] = useState<boolean>(false);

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
      const [ev, incidentList] = await Promise.all([
        eventsClient.getEvent(eventId),
        liveOpsClient.listIncidents(eventId),
      ]);
      setEvent(ev);
      setIncidents(incidentList);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load operational incidents.");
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

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportDescription.trim()) return;

    try {
      setSubmittingReport(true);
      setErrorMsg(null);
      const input: CreateIncidentInput = {
        title: reportTitle.trim(),
        description: reportDescription.trim(),
        severity: reportSeverity,
      };

      await liveOpsClient.createIncident(eventId, input);
      setReportTitle("");
      setReportDescription("");
      setReportSeverity(IncidentSeverity.MEDIUM);
      setShowReportModal(false);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to report operational incident.");
    } finally {
      setSubmittingReport(false);
    }
  };

  // Filtered incidents
  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter !== "ALL") {
      if (statusFilter === "ACTIVE") {
        if (inc.status === IncidentStatus.RESOLVED || inc.status === IncidentStatus.CLOSED) {
          return false;
        }
      } else if (inc.status !== statusFilter) {
        return false;
      }
    }
    if (severityFilter !== "ALL" && inc.severity !== severityFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = inc.title.toLowerCase().includes(q);
      const matchDesc = inc.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }
    return true;
  });

  const activeCount = incidents.filter(
    (i) => i.status !== IncidentStatus.RESOLVED && i.status !== IncidentStatus.CLOSED
  ).length;
  const criticalCount = incidents.filter(
    (i) => i.severity === IncidentSeverity.CRITICAL && i.status !== IncidentStatus.CLOSED
  ).length;
  const highCount = incidents.filter(
    (i) => i.severity === IncidentSeverity.HIGH && i.status !== IncidentStatus.CLOSED
  ).length;
  const resolvedCount = incidents.filter(
    (i) => i.status === IncidentStatus.RESOLVED || i.status === IncidentStatus.CLOSED
  ).length;

  const getSeverityBadge = (severity: IncidentSeverity) => {
    switch (severity) {
      case IncidentSeverity.CRITICAL:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            CRITICAL
          </span>
        );
      case IncidentSeverity.HIGH:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
            HIGH
          </span>
        );
      case IncidentSeverity.MEDIUM:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            MEDIUM
          </span>
        );
      case IncidentSeverity.LOW:
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200">
            LOW
          </span>
        );
    }
  };

  const getStatusBadge = (status: IncidentStatus) => {
    switch (status) {
      case IncidentStatus.OPEN:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
            OPEN
          </span>
        );
      case IncidentStatus.INVESTIGATING:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            INVESTIGATING
          </span>
        );
      case IncidentStatus.MITIGATED:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            MITIGATED
          </span>
        );
      case IncidentStatus.RESOLVED:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            RESOLVED
          </span>
        );
      case IncidentStatus.CLOSED:
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
            CLOSED
          </span>
        );
    }
  };

  return (
    <AppShell title={event ? `Incidents: ${event.title}` : "Operational Incidents"}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Workspace Navigation Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="incidents"
            canEdit={isStaffOrOrganizer}
          />
        )}

        {/* Page Top Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#202A35] flex items-center gap-2">
              <AlertTriangle className="w-6 h-6 text-[#E05828]" />
              Operational Incident Management
            </h1>
            <p className="text-sm text-[#627080] mt-1">
              Track, investigate, mitigate, and resolve live operational issues with audit trail
              and status broadcasting.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/events/${eventId}/live-ops`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
            >
              <Activity className="w-3.5 h-3.5 text-[#176B63]" />
              Command Center
            </Link>
            <Link
              href={`/events/${eventId}/updates`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
            >
              <Radio className="w-3.5 h-3.5 text-[#238A91]" />
              Live Updates
            </Link>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
              title="Refresh Incidents"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 text-[#627080]", refreshing && "animate-spin")} />
              Refresh
            </button>
            {isStaffOrOrganizer && (
              <button
                onClick={() => setShowReportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E05828] text-white text-xs font-medium hover:bg-[#c9491d] transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Report Incident
              </button>
            )}
          </div>
        </div>

        {/* Global Error Notice */}
        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Operation Notice</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-500 hover:text-rose-700 text-xs font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Summary Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#E2E7EB] shadow-sm">
            <p className="text-xs font-medium text-[#627080]">Active Incidents</p>
            <p className="text-2xl font-bold text-[#E05828] mt-1">{activeCount}</p>
            <p className="text-[11px] text-[#627080] mt-0.5">Requiring attention</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#E2E7EB] shadow-sm">
            <p className="text-xs font-medium text-[#627080]">Critical Severity</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{criticalCount}</p>
            <p className="text-[11px] text-[#627080] mt-0.5">High operational hazard</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#E2E7EB] shadow-sm">
            <p className="text-xs font-medium text-[#627080]">High Severity</p>
            <p className="text-2xl font-bold text-orange-600 mt-1">{highCount}</p>
            <p className="text-[11px] text-[#627080] mt-0.5">Disruptive issues</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#E2E7EB] shadow-sm">
            <p className="text-xs font-medium text-[#627080]">Resolved / Closed</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{resolvedCount}</p>
            <p className="text-[11px] text-[#627080] mt-0.5">Mitigated successfully</p>
          </div>
        </div>

        {/* Filter Controls & Search */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E7EB] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-[#627080] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search incidents by title or details..."
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63] focus:border-transparent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#F6F8F9] p-1 rounded-lg border border-[#E2E7EB]">
              <span className="text-xs font-medium text-[#627080] px-2 flex items-center gap-1">
                <Filter className="w-3 h-3" /> Status:
              </span>
              {(["ALL", "ACTIVE", "OPEN", "INVESTIGATING", "MITIGATED", "RESOLVED"] as const).map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                      statusFilter === st
                        ? "bg-white text-[#176B63] shadow-sm font-semibold"
                        : "text-[#627080] hover:text-[#202A35]"
                    )}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#F6F8F9] p-1 rounded-lg border border-[#E2E7EB]">
              <span className="text-xs font-medium text-[#627080] px-2">Severity:</span>
              {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((sev) => (
                <button
                  key={sev}
                  onClick={() => setSeverityFilter(sev)}
                  className={cn(
                    "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                    severityFilter === sev
                      ? "bg-white text-[#176B63] shadow-sm font-semibold"
                      : "text-[#627080] hover:text-[#202A35]"
                  )}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Incident Roster List */}
        <div className="space-y-3">
          {loading ? (
            <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
              <RefreshCw className="w-8 h-8 text-[#176B63] animate-spin mx-auto mb-3" />
              <p className="text-sm font-medium text-[#202A35]">Loading operational incidents...</p>
            </div>
          ) : filteredIncidents.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
              <ShieldAlert className="w-12 h-12 text-[#627080] mx-auto mb-3 opacity-40" />
              <h3 className="text-base font-semibold text-[#202A35]">No Incidents Found</h3>
              <p className="text-sm text-[#627080] mt-1 max-w-md mx-auto">
                {incidents.length === 0
                  ? "No operational incidents have been reported for this event. Smooth operations!"
                  : "No incidents matched your selected status or severity filters."}
              </p>
              {isStaffOrOrganizer && incidents.length === 0 && (
                <button
                  onClick={() => setShowReportModal(true)}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E05828] text-white text-xs font-medium hover:bg-[#c9491d] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Report First Incident
                </button>
              )}
            </div>
          ) : (
            filteredIncidents.map((incident) => (
              <div
                key={incident.id}
                className={cn(
                  "bg-white rounded-xl border p-5 shadow-sm transition-all hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4",
                  incident.severity === IncidentSeverity.CRITICAL &&
                    incident.status !== IncidentStatus.CLOSED
                    ? "border-rose-300 bg-rose-50/20"
                    : incident.severity === IncidentSeverity.HIGH &&
                      incident.status !== IncidentStatus.CLOSED
                    ? "border-orange-200"
                    : "border-[#E2E7EB]"
                )}
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {getSeverityBadge(incident.severity)}
                    {getStatusBadge(incident.status)}
                    <span className="text-xs text-[#627080] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Reported {new Date(incident.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#202A35]">
                    {incident.title}
                  </h3>

                  <p className="text-sm text-[#627080] line-clamp-2">
                    {incident.description}
                  </p>

                  {incident.resolvedAt && (
                    <p className="text-xs text-emerald-700 flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolved at {new Date(incident.resolvedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-[#E2E7EB]">
                  <Link
                    href={`/events/${eventId}/incidents/${incident.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B63] text-white text-xs font-medium hover:bg-[#12574F] transition-colors shadow-sm"
                  >
                    Inspect & Manage
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Report Incident Modal */}
        {showReportModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E7EB] space-y-5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-orange-50 text-[#E05828]">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#202A35]">
                      Report Operational Incident
                    </h3>
                    <p className="text-xs text-[#627080]">
                      Alert event response teams and start active tracking.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowReportModal(false)}
                  className="p-1.5 rounded-lg hover:bg-[#F0F3F5] text-[#627080]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateIncident} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Incident Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder="e.g. Main Auditorium Audio System Failure"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Severity Level <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        value: IncidentSeverity.CRITICAL,
                        label: "Critical",
                        desc: "Halts event / safety hazard",
                        color: "border-rose-300 text-rose-800 bg-rose-50",
                      },
                      {
                        value: IncidentSeverity.HIGH,
                        label: "High",
                        desc: "Major feature or session impaired",
                        color: "border-orange-300 text-orange-800 bg-orange-50",
                      },
                      {
                        value: IncidentSeverity.MEDIUM,
                        label: "Medium",
                        desc: "Localized operational friction",
                        color: "border-amber-300 text-amber-800 bg-amber-50",
                      },
                      {
                        value: IncidentSeverity.LOW,
                        label: "Low",
                        desc: "Minor inconvenience or log item",
                        color: "border-slate-300 text-slate-800 bg-slate-50",
                      },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setReportSeverity(opt.value)}
                        className={cn(
                          "p-2.5 rounded-lg border text-left transition-all",
                          reportSeverity === opt.value
                            ? `${opt.color} ring-2 ring-offset-1 ring-[#176B63] font-semibold`
                            : "border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#202A35]"
                        )}
                      >
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="text-[11px] text-[#627080]">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Description & Observations <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    placeholder="Provide details on location, impacted attendees, equipment involved, and any immediate actions taken..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E2E7EB] text-xs font-medium text-[#627080] hover:bg-[#F0F3F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReport || !reportTitle.trim() || !reportDescription.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E05828] text-white text-xs font-medium hover:bg-[#c9491d] transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {submittingReport ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Logging Incident...
                      </>
                    ) : (
                      "Submit Incident Report"
                    )}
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
