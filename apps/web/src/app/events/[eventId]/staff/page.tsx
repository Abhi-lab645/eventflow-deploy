"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Shield,
  UserCheck,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Calendar,
  ExternalLink,
  QrCode,
  ChevronRight,
  Trash2,
  Ban,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { teamsClient } from "@/lib/teams/client";
import type {
  EligibleMemberDto,
  EventStaffAssignmentDto,
  EventStaffPermission,
  EventTeamDto,
} from "@eventflow/shared";

export default function EventStaffPage() {
  const params = useParams();
  const eventId = params?.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [staff, setStaff] = useState<EventStaffAssignmentDto[]>([]);
  const [teams, setTeams] = useState<EventTeamDto[]>([]);
  const [eligibleMembers, setEligibleMembers] = useState<EligibleMemberDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [permFilter, setPermFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Grant Modal
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [grantMemberId, setGrantMemberId] = useState("");
  const [grantPermission, setGrantPermission] = useState<EventStaffPermission>("CHECK_IN_OPERATOR");
  const [grantTeamId, setGrantTeamId] = useState("");
  const [grantNotes, setGrantNotes] = useState("");
  const [grantExpiresAt, setGrantExpiresAt] = useState("");
  const [grantSubmitting, setGrantSubmitting] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);

  // Revoke Modal
  const [revokingAssignment, setRevokingAssignment] = useState<EventStaffAssignmentDto | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeSubmitting, setRevokeSubmitting] = useState(false);

  const loadData = async () => {
    if (!eventId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [evData, staffData, teamsData, membersData] = await Promise.all([
        eventsClient.getEvent(eventId),
        teamsClient.getEventStaff(eventId),
        teamsClient.getEventTeams(eventId),
        teamsClient.getEligibleMembers(eventId).catch(() => ({ members: [] })),
      ]);
      setEvent(evData);
      setStaff(staffData.staff || []);
      setTeams(teamsData.teams || []);
      setEligibleMembers(membersData.members || []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load staff assignments.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId]);

  const handleGrantDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantMemberId) {
      setGrantError("Please select a university member.");
      return;
    }
    try {
      setGrantSubmitting(true);
      setGrantError(null);
      await teamsClient.grantStaffDuty(eventId, {
        universityMembershipId: grantMemberId,
        permission: grantPermission,
        teamId: grantTeamId || null,
        notes: grantNotes.trim() || null,
        expiresAt: grantExpiresAt ? new Date(grantExpiresAt).toISOString() : null,
      });

      setShowGrantModal(false);
      setGrantMemberId("");
      setGrantPermission("CHECK_IN_OPERATOR");
      setGrantTeamId("");
      setGrantNotes("");
      setGrantExpiresAt("");
      setFeedbackMsg(`Operational duty "${grantPermission}" granted successfully.`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setGrantError(err?.message || "Failed to grant operational duty.");
    } finally {
      setGrantSubmitting(false);
    }
  };

  const handleRevokeDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokingAssignment) return;
    try {
      setRevokeSubmitting(true);
      await teamsClient.revokeStaffDuty(revokingAssignment.id, {
        revocationReason: revokeReason.trim() || undefined,
      });

      setRevokingAssignment(null);
      setRevokeReason("");
      setFeedbackMsg(`Operational duty for ${revokingAssignment.staffName} revoked immediately.`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to revoke duty.");
    } finally {
      setRevokeSubmitting(false);
    }
  };

  const filteredStaff = staff.filter((s) => {
    if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
    if (permFilter !== "ALL" && s.permission !== permFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.staffName.toLowerCase().includes(q) ||
        s.staffEmail.toLowerCase().includes(q) ||
        (s.teamName && s.teamName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <AppShell title={event ? `${event.title} — Staff & Duties` : "Staff & Duties"}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Workspace Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="staff"
            canEdit={event.status === "DRAFT"}
          />
        )}

        {/* Feedback Alert */}
        {feedbackMsg && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold shadow-xs animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={loadData}
              className="px-2.5 py-1 rounded bg-red-100 hover:bg-red-200 text-red-900 font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Action Header Card */}
        <div className="p-6 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#71357B]" />
              <h2 className="font-display font-extrabold text-xl text-[#202A35]">
                Event Operational Staff & Authorizations
              </h2>
            </div>
            <p className="text-xs text-[#627080] max-w-2xl leading-relaxed">
              Assign narrowly scoped operational duties such as QR attendance scanning and registration desk management.
              Volunteers holding active duties can launch operational scanner tools for this event.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href={`/events/${eventId}/check-in`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#176B63] text-[#176B63] text-xs font-semibold hover:bg-emerald-50 transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Launch Scanner</span>
            </Link>

            <button
              onClick={() => setShowGrantModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Grant Operational Duty</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs">
          <div className="flex items-center gap-3 flex-1 max-w-sm">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#627080]" />
              <input
                type="text"
                placeholder="Search staff name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#627080]/60 focus:outline-none focus:border-[#176B63]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="REVOKED">Revoked Only</option>
            </select>

            <select
              value={permFilter}
              onChange={(e) => setPermFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
            >
              <option value="ALL">All Duties</option>
              <option value="CHECK_IN_OPERATOR">CHECK_IN_OPERATOR</option>
              <option value="SESSION_OPERATOR">SESSION_OPERATOR</option>
              <option value="REGISTRATION_DESK">REGISTRATION_DESK</option>
              <option value="TECHNICAL_SUPPORT">TECHNICAL_SUPPORT</option>
              <option value="LOGISTICS_SUPPORT">LOGISTICS_SUPPORT</option>
              <option value="HOSPITALITY_LIAISON">HOSPITALITY_LIAISON</option>
            </select>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="p-16 rounded-2xl bg-white border border-[#E2E7EB] flex flex-col items-center justify-center text-center space-y-2">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <span className="text-xs text-[#627080]">Loading staff authorizations...</span>
          </div>
        )}

        {/* Staff Table */}
        {!loading && (
          <div className="rounded-2xl bg-white border border-[#E2E7EB] shadow-xs overflow-hidden">
            {filteredStaff.length === 0 ? (
              <div className="p-16 text-center space-y-3">
                <Shield className="w-10 h-10 text-[#627080]/40 mx-auto" />
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  No staff assignments match the filters
                </h3>
                <p className="text-xs text-[#627080] max-w-md mx-auto">
                  Grant operational duties to enable volunteers to scan QR tickets or manage registration desks.
                </p>
                <button
                  onClick={() => setShowGrantModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Grant First Duty</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E7EB] bg-[#F6F8F9] text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                      <th className="py-3 px-4">Staff Member</th>
                      <th className="py-3 px-4">Operational Duty</th>
                      <th className="py-3 px-4">Associated Team</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Granted By</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E7EB] text-xs">
                    {filteredStaff.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#202A35]">{s.staffName}</div>
                          <div className="text-[11px] text-[#627080]">{s.staffEmail}</div>
                          {s.notes && (
                            <div className="text-[11px] text-[#627080]/80 italic mt-0.5">
                              "{s.notes}"
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20">
                              {s.permission}
                            </span>
                            {s.permission === "CHECK_IN_OPERATOR" && s.status === "ACTIVE" && (
                              <Link
                                href={`/events/${eventId}/check-in`}
                                className="p-1 rounded text-[#176B63] hover:bg-emerald-50"
                                title="Open QR Scanner"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          {s.teamName ? (
                            <Link
                              href={`/events/${eventId}/teams/${s.teamId}`}
                              className="font-semibold text-[#176B63] hover:underline flex items-center gap-1"
                            >
                              <span>{s.teamName}</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                          ) : (
                            <span className="text-[#627080] italic">Direct Grant</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              s.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : "bg-red-50 text-red-800 border border-red-200"
                            }`}
                          >
                            {s.status}
                          </span>
                          {s.status === "REVOKED" && s.revocationReason && (
                            <div className="text-[10px] text-red-700 mt-0.5">
                              {s.revocationReason}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-[#627080]">
                          <div>{s.assignedByName}</div>
                          <div className="text-[11px]">
                            {new Date(s.assignedAt).toLocaleDateString("en-US")}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right">
                          {s.status === "ACTIVE" ? (
                            <button
                              onClick={() => {
                                setRevokingAssignment(s);
                                setRevokeReason("");
                              }}
                              className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-semibold text-xs transition-colors"
                            >
                              Revoke Duty
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#627080]">Revoked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Grant Duty Modal */}
        {showGrantModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#137333] flex items-center justify-center">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-[#202A35]">
                      Grant Operational Duty
                    </h3>
                    <p className="text-xs text-[#627080]">
                      Authorize event staff or volunteer for scoped operations
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowGrantModal(false)}
                  className="p-1 rounded-lg text-[#627080] hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleGrantDuty} className="p-5 space-y-4">
                {grantError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{grantError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Select University Member <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={grantMemberId}
                    onChange={(e) => setGrantMemberId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="">-- Choose Member --</option>
                    {eligibleMembers.map((m) => (
                      <option key={m.membershipId} value={m.membershipId}>
                        {m.fullName} ({m.email}) - {m.role}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Operational Permission <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={grantPermission}
                    onChange={(e) => setGrantPermission(e.target.value as EventStaffPermission)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="CHECK_IN_OPERATOR">
                      CHECK_IN_OPERATOR — Can scan QR tickets and verify attendee credentials
                    </option>
                    <option value="SESSION_OPERATOR">
                      SESSION_OPERATOR — Can mark attendance for specific conference sessions
                    </option>
                    <option value="REGISTRATION_DESK">
                      REGISTRATION_DESK — Can assist on-site registration desk
                    </option>
                    <option value="TECHNICAL_SUPPORT">
                      TECHNICAL_SUPPORT — Manages AV and technical equipment
                    </option>
                    <option value="LOGISTICS_SUPPORT">
                      LOGISTICS_SUPPORT — Venue space & movement support
                    </option>
                    <option value="HOSPITALITY_LIAISON">
                      HOSPITALITY_LIAISON — Guest & VIP hospitality coordination
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Link to Organizing Team (Optional)
                  </label>
                  <select
                    value={grantTeamId}
                    onChange={(e) => setGrantTeamId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="">-- Direct Individual Duty (No Team) --</option>
                    {teams
                      .filter((t) => !t.isArchived)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.code ? `(${t.code})` : ""}
                        </option>
                      ))}
                  </select>
                  <span className="text-[10px] text-[#627080]">
                    If selected, the member will automatically be added to this team roster.
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Shift Notes / Duty Scope
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Main Auditorium Gate 2, Morning Shift"
                    value={grantNotes}
                    onChange={(e) => setGrantNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  />
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowGrantModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={grantSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {grantSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Granting...</span>
                      </>
                    ) : (
                      <span>Grant Duty</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Revoke Modal */}
        {revokingAssignment && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-red-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
              <div className="p-5 border-b border-[#E2E7EB] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#202A35]">
                    Revoke Duty for {revokingAssignment.staffName}?
                  </h3>
                  <p className="text-xs text-[#627080]">
                    Immediately cuts off check-in scanner and operational access
                  </p>
                </div>
              </div>

              <form onSubmit={handleRevokeDuty} className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Revocation Reason
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Shift rotation completed, Duty reassigned"
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-red-500"
                  />
                  <span className="text-[10px] text-[#627080]">
                    This reason will be logged authoritatively in the audit trail.
                  </span>
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRevokingAssignment(null)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={revokeSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                  >
                    {revokeSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Revoking...</span>
                      </>
                    ) : (
                      <span>Confirm Immediate Revocation</span>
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
