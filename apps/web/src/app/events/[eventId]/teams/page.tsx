"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Search,
  Shield,
  UserCheck,
  ChevronRight,
  Archive,
  RefreshCw,
  AlertCircle,
  X,
  UserPlus,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { teamsClient } from "@/lib/teams/client";
import type { EligibleMemberDto, EventTeamDto, TeamStatsDto } from "@eventflow/shared";

export default function EventTeamsPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = params?.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [teams, setTeams] = useState<EventTeamDto[]>([]);
  const [stats, setStats] = useState<TeamStatsDto | null>(null);
  const [eligibleMembers, setEligibleMembers] = useState<EligibleMemberDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  // Create Team Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createCode, setCreateCode] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createLeadId, setCreateLeadId] = useState<string>("");
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Success Feedback
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadData = async () => {
    if (!eventId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [evData, teamsData, statsData, membersData] = await Promise.all([
        eventsClient.getEvent(eventId),
        teamsClient.getEventTeams(eventId, includeArchived),
        teamsClient.getTeamStats(eventId).catch(() => ({ stats: null })),
        teamsClient.getEligibleMembers(eventId).catch(() => ({ members: [] })),
      ]);
      setEvent(evData);
      setTeams(teamsData.teams || []);
      setStats(statsData.stats);
      setEligibleMembers(membersData.members || []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load organizing teams.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId, includeArchived]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createName.trim()) {
      setCreateError("Team name is required.");
      return;
    }
    try {
      setCreateSubmitting(true);
      setCreateError(null);
      const { team } = await teamsClient.createTeam(eventId, {
        name: createName.trim(),
        code: createCode.trim() ? createCode.trim().toUpperCase() : undefined,
        description: createDescription.trim() || undefined,
        teamLeadMembershipId: createLeadId || undefined,
      });

      setShowCreateModal(false);
      setCreateName("");
      setCreateCode("");
      setCreateDescription("");
      setCreateLeadId("");
      setFeedbackMsg(`Team "${team.name}" created successfully.`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setCreateError(err?.message || "Failed to create team.");
    } finally {
      setCreateSubmitting(false);
    }
  };

  const filteredTeams = teams.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      (t.code && t.code.toLowerCase().includes(q)) ||
      (t.teamLead && t.teamLead.fullName.toLowerCase().includes(q))
    );
  });

  return (
    <AppShell title={event ? `${event.title} — Organizing Teams` : "Organizing Teams"}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Event Workspace Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="teams"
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

        {/* KPI Summary Cards */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs space-y-1">
              <span className="text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                Active Teams
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-extrabold text-2xl text-[#202A35]">
                  {stats.activeTeams}
                </span>
                {stats.archivedTeams > 0 && (
                  <span className="text-xs text-[#627080]">
                    ({stats.archivedTeams} archived)
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs space-y-1">
              <span className="text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                Total Members
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-extrabold text-2xl text-[#4C52A3]">
                  {stats.totalMembers}
                </span>
                <span className="text-xs text-[#627080]">
                  ({stats.uniqueMembers} unique)
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs space-y-1">
              <span className="text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                Volunteers
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-extrabold text-2xl text-[#176B63]">
                  {stats.totalVolunteers}
                </span>
                <span className="text-xs text-[#627080]">on duty</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs space-y-1">
              <span className="text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                Operational Staff
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-extrabold text-2xl text-[#71357B]">
                  {stats.activeStaffAssignments}
                </span>
                <Link
                  href={`/events/${eventId}/staff`}
                  className="text-xs text-[#71357B] hover:underline font-semibold"
                >
                  Manage →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Toolbar & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#627080]" />
              <input
                type="text"
                placeholder="Search teams or team leads..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#627080]/60 focus:outline-none focus:border-[#176B63] focus:ring-1 focus:ring-[#176B63]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="flex items-center gap-2 text-xs text-[#627080] cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="rounded border-[#E2E7EB] text-[#176B63] focus:ring-[#176B63]"
              />
              <span>Include Archived</span>
            </label>

            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Team</span>
            </button>
          </div>
        </div>

        {/* Error State */}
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

        {/* Loading State */}
        {loading && (
          <div className="p-16 rounded-2xl bg-white border border-[#E2E7EB] flex flex-col items-center justify-center text-center space-y-2">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <span className="text-xs text-[#627080]">Loading organizing teams...</span>
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredTeams.length === 0 && (
          <div className="p-16 rounded-2xl bg-white border border-dashed border-[#E2E7EB] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F4F3FF] text-[#4C52A3] flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="font-display font-bold text-base text-[#202A35]">
              {searchQuery ? "No matching teams found" : "No organizing teams created yet"}
            </h3>
            <p className="text-xs text-[#627080] max-w-md mx-auto">
              Organizing teams manage specific responsibilities such as logistics,
              registrations, hospitality, and live operations.
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors mt-2"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Team</span>
              </button>
            )}
          </div>
        )}

        {/* Team Cards Grid */}
        {!loading && filteredTeams.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTeams.map((team) => (
              <div
                key={team.id}
                className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                  team.isArchived
                    ? "bg-[#F9FAFB] border-[#E5E7EB] opacity-75"
                    : "bg-white border-[#E2E7EB] hover:border-[#176B63]/40 shadow-xs hover:shadow-sm"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-display font-bold text-base text-[#202A35] line-clamp-1">
                          {team.name}
                        </h4>
                        {team.code && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20">
                            {team.code}
                          </span>
                        )}
                      </div>
                      {team.description && (
                        <p className="text-xs text-[#627080] line-clamp-2">
                          {team.description}
                        </p>
                      )}
                    </div>

                    {team.isArchived && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-600 shrink-0">
                        Archived
                      </span>
                    )}
                  </div>

                  {/* Team Lead Info */}
                  <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]/60 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-[#176B63] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                        {team.teamLead ? team.teamLead.fullName.charAt(0) : "?"}
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[10px] uppercase font-bold text-[#627080] tracking-wider block">
                          Team Lead
                        </span>
                        <span className="font-semibold text-[#202A35] line-clamp-1">
                          {team.teamLead ? team.teamLead.fullName : "Unassigned"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Badges / Metrics Row */}
                  <div className="flex items-center justify-between text-xs pt-1 text-[#627080]">
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#4C52A3]" />
                      <span className="font-semibold text-[#202A35]">{team.memberCount}</span>
                      <span>{team.memberCount === 1 ? "member" : "members"}</span>
                    </div>

                    {team.activeStaffAssignmentCount > 0 && (
                      <div className="flex items-center gap-1 text-[11px] text-[#71357B] font-semibold">
                        <Shield className="w-3 h-3 text-[#71357B]" />
                        <span>{team.activeStaffAssignmentCount} duties</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-[#E2E7EB]/80 flex items-center justify-between">
                  <Link
                    href={`/events/${eventId}/teams/${team.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B63] hover:text-[#12574F]"
                  >
                    <span>View Roster & Duties</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>

                  <span className="text-[10px] text-[#627080]">
                    Created {new Date(team.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Team Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#F4F3FF] text-[#4C52A3] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-[#202A35]">
                      Create Organizing Team
                    </h3>
                    <p className="text-xs text-[#627080]">
                      Organize volunteer responsibilities for this event
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1 rounded-lg text-[#627080] hover:bg-gray-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateTeam} className="p-5 space-y-4">
                {createError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Team Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Logistics & Stage Crew"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#627080]/60 focus:outline-none focus:border-[#176B63] focus:ring-1 focus:ring-[#176B63]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Team Code / Tag
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. LOGISTICS-01"
                    value={createCode}
                    onChange={(e) => setCreateCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#627080]/60 focus:outline-none focus:border-[#176B63] focus:ring-1 focus:ring-[#176B63]"
                  />
                  <span className="text-[10px] text-[#627080]">
                    Alphanumeric identifier for quick filtering (optional)
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Description & Objectives
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe the team's operational scope, venue locations, or equipment duties..."
                    value={createDescription}
                    onChange={(e) => setCreateDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#627080]/60 focus:outline-none focus:border-[#176B63] focus:ring-1 focus:ring-[#176B63]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Appoint Team Lead
                  </label>
                  <select
                    value={createLeadId}
                    onChange={(e) => setCreateLeadId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63] focus:ring-1 focus:ring-[#176B63]"
                  >
                    <option value="">-- Appoint Later / Unassigned --</option>
                    {eligibleMembers.map((m) => (
                      <option key={m.membershipId} value={m.membershipId}>
                        {m.fullName} ({m.email}) - {m.role}
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-[#627080]">
                    Appointed leads can add members and assign tasks to their team
                  </span>
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50 transition-colors"
                  >
                    {createSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <span>Create Team</span>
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
