"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Users,
  UserPlus,
  ArrowLeft,
  Crown,
  Shield,
  Trash2,
  Edit2,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  Calendar,
  Archive,
  ChevronRight,
  UserCheck,
  CheckSquare,
  ArrowRight,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { teamsClient } from "@/lib/teams/client";
import { tasksClient } from "@/lib/tasks/client";
import type {
  EligibleMemberDto,
  TeamDetailDto,
  TeamMemberDto,
  TeamTaskSummaryDto,
  TaskDto,
} from "@eventflow/shared";

export default function TeamDetailPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = params?.eventId as string;
  const teamId = params?.teamId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [team, setTeam] = useState<TeamDetailDto | null>(null);
  const [eligibleMembers, setEligibleMembers] = useState<EligibleMemberDto[]>([]);
  const [teamTasks, setTeamTasks] = useState<{ tasks: TaskDto[]; summary: TeamTaskSummaryDto } | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Add Member Modal
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedRole, setSelectedRole] = useState("MEMBER");
  const [addMemberSubmitting, setAddMemberSubmitting] = useState(false);
  const [addMemberError, setAddMemberError] = useState<string | null>(null);

  // Change Lead Modal
  const [showChangeLeadModal, setShowChangeLeadModal] = useState(false);
  const [newLeadId, setNewLeadId] = useState("");
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  // Update Role Modal
  const [roleModalMember, setRoleModalMember] = useState<TeamMemberDto | null>(null);
  const [newRoleValue, setNewRoleValue] = useState("MEMBER");
  const [roleSubmitting, setRoleSubmitting] = useState(false);

  // Archive Modal
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);

  const loadData = async () => {
    if (!eventId || !teamId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [evData, teamData, membersData, tasksData] = await Promise.all([
        eventsClient.getEvent(eventId),
        teamsClient.getTeamDetail(teamId),
        teamsClient.getEligibleMembers(eventId).catch(() => ({ members: [] })),
        tasksClient.listTeamTasks(eventId, teamId).catch(() => null),
      ]);
      setEvent(evData);
      setTeam(teamData.team);
      setEligibleMembers(membersData.members || []);
      setTeamTasks(tasksData);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load team details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId, teamId]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) {
      setAddMemberError("Please select a university member.");
      return;
    }
    try {
      setAddMemberSubmitting(true);
      setAddMemberError(null);
      await teamsClient.addTeamMember(teamId, {
        universityMembershipId: selectedMemberId,
        roleInTeam: selectedRole,
      });
      setShowAddMemberModal(false);
      setSelectedMemberId("");
      setSelectedRole("MEMBER");
      setFeedbackMsg("Member added to team successfully.");
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setAddMemberError(err?.message || "Failed to add member.");
    } finally {
      setAddMemberSubmitting(false);
    }
  };

  const handleAssignLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadId) {
      setLeadError("Please select a new team lead.");
      return;
    }
    try {
      setLeadSubmitting(true);
      setLeadError(null);
      await teamsClient.assignTeamLead(teamId, newLeadId);
      setShowChangeLeadModal(false);
      setNewLeadId("");
      setFeedbackMsg("Team lead appointed successfully.");
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setLeadError(err?.message || "Failed to appoint lead.");
    } finally {
      setLeadSubmitting(false);
    }
  };

  const handleRemoveLead = async () => {
    if (!confirm("Are you sure you want to remove the team lead?")) return;
    try {
      await teamsClient.removeTeamLead(teamId);
      setFeedbackMsg("Team lead removed.");
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to remove team lead.");
    }
  };

  const handleUpdateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModalMember) return;
    try {
      setRoleSubmitting(true);
      await teamsClient.updateMemberRole(
        teamId,
        roleModalMember.universityMembershipId,
        newRoleValue
      );
      setRoleModalMember(null);
      setFeedbackMsg("Member role updated.");
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update role.");
    } finally {
      setRoleSubmitting(false);
    }
  };

  const handleRemoveMember = async (member: TeamMemberDto) => {
    if (
      !confirm(
        `Are you sure you want to remove ${member.user.fullName} from ${team?.name}?`
      )
    ) {
      return;
    }
    try {
      const res = await teamsClient.removeTeamMember(
        teamId,
        member.universityMembershipId
      );
      setFeedbackMsg(
        res.clearedLead
          ? `${member.user.fullName} was removed and their lead assignment was cleared.`
          : `${member.user.fullName} removed from team.`
      );
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to remove member.");
    }
  };

  const handleArchiveTeam = async () => {
    try {
      setArchiveSubmitting(true);
      await teamsClient.archiveTeam(teamId);
      setShowArchiveModal(false);
      router.push(`/events/${eventId}/teams`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to archive team.");
      setShowArchiveModal(false);
    } finally {
      setArchiveSubmitting(false);
    }
  };

  return (
    <AppShell title={team ? `${team.name} Roster` : "Team Roster"}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation Breadcrumbs */}
        <div className="flex items-center gap-2 text-xs text-[#627080]">
          <Link
            href={`/events/${eventId}`}
            className="hover:text-[#176B63] transition-colors"
          >
            {event?.title || "Event"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link
            href={`/events/${eventId}/teams`}
            className="hover:text-[#176B63] transition-colors"
          >
            Teams
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-[#202A35]">
            {team?.name || "Team Roster"}
          </span>
        </div>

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

        {/* Loading State */}
        {loading && (
          <div className="p-16 rounded-2xl bg-white border border-[#E2E7EB] flex flex-col items-center justify-center text-center space-y-2">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <span className="text-xs text-[#627080]">Loading team roster...</span>
          </div>
        )}

        {/* Team Details Header */}
        {!loading && team && (
          <div className="p-6 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display font-extrabold text-2xl text-[#202A35]">
                    {team.name}
                  </h1>
                  {team.code && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20">
                      {team.code}
                    </span>
                  )}
                  {team.isArchived && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-700">
                      Archived
                    </span>
                  )}
                </div>
                {team.description && (
                  <p className="text-xs text-[#627080] max-w-2xl leading-relaxed">
                    {team.description}
                  </p>
                )}
              </div>

              {!team.isArchived && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setShowAddMemberModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] shadow-xs transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Member</span>
                  </button>

                  <button
                    onClick={() => setShowArchiveModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 transition-colors"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archive</span>
                  </button>
                </div>
              )}
            </div>

            {/* Team Lead Summary Card */}
            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#176B63] text-white flex items-center justify-center font-bold text-sm shrink-0">
                  <Crown className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#627080] block">
                    Appointed Team Lead
                  </span>
                  <div className="text-sm font-bold text-[#202A35]">
                    {team.teamLead ? team.teamLead.fullName : "No Lead Appointed"}
                  </div>
                  {team.teamLead && (
                    <span className="text-xs text-[#627080]">{team.teamLead.email}</span>
                  )}
                </div>
              </div>

              {!team.isArchived && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowChangeLeadModal(true)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-semibold text-[#202A35] hover:bg-gray-50 transition-colors"
                  >
                    {team.teamLead ? "Change Lead" : "Appoint Lead"}
                  </button>
                  {team.teamLead && (
                    <button
                      onClick={handleRemoveLead}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Member Roster Table */}
        {!loading && team && (
          <div className="rounded-2xl bg-white border border-[#E2E7EB] shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E7EB] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#4C52A3]" />
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Team Member Roster ({team.members.length})
                </h3>
              </div>
            </div>

            {team.members.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-8 h-8 text-[#627080]/40 mx-auto" />
                <p className="text-xs font-medium text-[#202A35]">
                  No members added to this team yet.
                </p>
                {!team.isArchived && (
                  <button
                    onClick={() => setShowAddMemberModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add First Member</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E7EB] bg-[#F6F8F9] text-[11px] font-semibold text-[#627080] uppercase tracking-wider">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Role in Team</th>
                      <th className="py-3 px-4">Joined</th>
                      {!team.isArchived && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E7EB] text-xs">
                    {team.members.map((m) => (
                      <tr key={m.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#E2E7EB] text-[#202A35] flex items-center justify-center font-bold text-xs shrink-0">
                              {m.user.fullName.charAt(0)}
                            </div>
                            <div>
                              <div className="font-bold text-[#202A35] flex items-center gap-1.5">
                                <span>{m.user.fullName}</span>
                                {m.isTeamLead && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    Lead
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-[#627080]">{m.user.email}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              m.roleInTeam === "LEAD"
                                ? "bg-amber-50 text-amber-900 border border-amber-200"
                                : m.roleInTeam === "COORDINATOR"
                                ? "bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20"
                                : m.roleInTeam === "VOLUNTEER"
                                ? "bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6]"
                                : "bg-gray-100 text-gray-800 border border-gray-200"
                            }`}
                          >
                            {m.roleInTeam}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-[#627080]">
                          {new Date(m.joinedAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </td>

                        {!team.isArchived && (
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => {
                                  setRoleModalMember(m);
                                  setNewRoleValue(m.roleInTeam);
                                }}
                                className="p-1 rounded text-[#627080] hover:text-[#202A35] hover:bg-gray-100 transition-colors"
                                title="Change Role"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleRemoveMember(m)}
                                className="p-1 rounded text-[#627080] hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Remove from Team"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Linked Operational Staff Duties */}
        {!loading && team && team.staffAssignments.length > 0 && (
          <div className="rounded-2xl bg-white border border-[#E2E7EB] shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E7EB] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#71357B]" />
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Active Staff Duties Linked to this Team ({team.staffAssignments.length})
                </h3>
              </div>
              <Link
                href={`/events/${eventId}/staff`}
                className="text-xs font-semibold text-[#176B63] hover:underline"
              >
                Manage All Event Staff →
              </Link>
            </div>

            <div className="divide-y divide-[#E2E7EB] text-xs">
              {team.staffAssignments.map((s) => (
                <div
                  key={s.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F9FAFB] transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#202A35]">{s.staffName}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          s.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-red-50 text-red-800 border border-red-200"
                        }`}
                      >
                        {s.status}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20">
                        {s.permission}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#627080]">{s.staffEmail}</span>
                    {s.notes && <p className="text-xs text-[#627080]">{s.notes}</p>}
                  </div>

                  <div className="text-[11px] text-[#627080] space-y-0.5 text-right shrink-0">
                    <div>Assigned by {s.assignedByName}</div>
                    <div>{new Date(s.assignedAt).toLocaleDateString("en-US")}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Team Tasks & Sprint Progress */}
        {!loading && team && (
          <div className="rounded-2xl bg-white border border-[#E2E7EB] shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E7EB] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-[#176B63]" />
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Team Tasks & Work Items ({teamTasks?.summary.totalTasks ?? 0})
                </h3>
              </div>
              <Link
                href={`/events/${eventId}/tasks?teamId=${teamId}`}
                className="text-xs font-semibold text-[#176B63] hover:underline flex items-center gap-1"
              >
                <span>Open in Kanban Board</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {teamTasks && teamTasks.summary.totalTasks > 0 ? (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                    <span className="text-[10px] font-bold text-[#627080] uppercase tracking-wider block">
                      Total Tasks
                    </span>
                    <span className="text-lg font-bold text-[#202A35]">{teamTasks.summary.totalTasks}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F2F3FA] border border-[#D1D5F0]">
                    <span className="text-[10px] font-bold text-[#4C52A3] uppercase tracking-wider block">
                      In Progress
                    </span>
                    <span className="text-lg font-bold text-[#4C52A3]">{teamTasks.summary.inProgressTasks}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EDF8F2] border border-[#BEE6D1]">
                    <span className="text-[10px] font-bold text-[#1B6E4A] uppercase tracking-wider block">
                      Completed
                    </span>
                    <span className="text-lg font-bold text-[#1B6E4A]">{teamTasks.summary.completedTasks}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#E8F5F3] border border-[#C8E8EB]">
                    <span className="text-[10px] font-bold text-[#176B63] uppercase tracking-wider block">
                      Progress
                    </span>
                    <span className="text-lg font-bold text-[#176B63]">{teamTasks.summary.completionPercentage}%</span>
                  </div>
                </div>

                {/* Task list preview */}
                <div className="divide-y divide-[#E2E7EB] text-xs">
                  {teamTasks.tasks.map((tk) => {
                    const isOverdue = tk.dueDate
                      ? new Date(tk.dueDate) < new Date() &&
                        tk.status !== "COMPLETED" &&
                        tk.status !== "CANCELLED"
                      : false;
                    return (
                      <div
                        key={tk.id}
                        className="py-3 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] transition-colors"
                      >
                        <div className="space-y-0.5">
                          <Link
                            href={`/events/${eventId}/tasks/${tk.id}`}
                            className="font-bold text-[#202A35] hover:text-[#176B63] transition-colors"
                          >
                            {tk.title}
                          </Link>
                          <div className="flex items-center gap-2 text-[11px] text-[#627080]">
                            <span>Status: {tk.status}</span>
                            <span>•</span>
                            <span>Priority: {tk.priority}</span>
                            {isOverdue && <span className="text-red-600 font-bold">• Overdue</span>}
                          </div>
                        </div>

                        <Link
                          href={`/events/${eventId}/tasks/${tk.id}`}
                          className="text-xs font-semibold text-[#176B63] hover:underline shrink-0"
                        >
                          Details →
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="p-8 text-center space-y-2">
                <CheckSquare className="w-8 h-8 text-[#627080]/40 mx-auto" />
                <p className="text-xs font-medium text-[#202A35]">
                  No tasks assigned to this team yet.
                </p>
                <Link
                  href={`/events/${eventId}/tasks`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Go to Event Tasks</span>
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Add Member Modal */}
        {showAddMemberModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Add Member to {team?.name}
                </h3>
                <button
                  onClick={() => setShowAddMemberModal(false)}
                  className="p-1 rounded-lg text-[#627080] hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddMember} className="p-5 space-y-4">
                {addMemberError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{addMemberError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Select University Member <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="">-- Choose Member --</option>
                    {eligibleMembers.map((m) => (
                      <option key={m.membershipId} value={m.membershipId}>
                        {m.fullName} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Role in Team
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="MEMBER">Member</option>
                    <option value="VOLUNTEER">Volunteer</option>
                    <option value="COORDINATOR">Coordinator</option>
                    <option value="SPECIALIST">Specialist</option>
                    <option value="LIAISON">Liaison</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAddMemberModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addMemberSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {addMemberSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Adding...</span>
                      </>
                    ) : (
                      <span>Add to Team</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Change Lead Modal */}
        {showChangeLeadModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Appoint Team Lead for {team?.name}
                </h3>
                <button
                  onClick={() => setShowChangeLeadModal(false)}
                  className="p-1 rounded-lg text-[#627080] hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAssignLead} className="p-5 space-y-4">
                {leadError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{leadError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Select Team Lead <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={newLeadId}
                    onChange={(e) => setNewLeadId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="">-- Choose Eligible Member --</option>
                    {eligibleMembers.map((m) => (
                      <option key={m.membershipId} value={m.membershipId}>
                        {m.fullName} ({m.email})
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-[#627080]">
                    The appointed leader will be automatically added to the team roster.
                  </span>
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowChangeLeadModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={leadSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {leadSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Appoint Lead</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Update Role Modal */}
        {roleModalMember && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <h3 className="font-display font-bold text-base text-[#202A35]">
                  Update Member Role
                </h3>
                <button
                  onClick={() => setRoleModalMember(null)}
                  className="p-1 rounded-lg text-[#627080] hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUpdateRole} className="p-5 space-y-4">
                <div className="text-xs text-[#202A35]">
                  Update role for <strong>{roleModalMember.user.fullName}</strong>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#202A35]">
                    Select Role
                  </label>
                  <select
                    value={newRoleValue}
                    onChange={(e) => setNewRoleValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  >
                    <option value="MEMBER">Member</option>
                    <option value="VOLUNTEER">Volunteer</option>
                    <option value="COORDINATOR">Coordinator</option>
                    <option value="SPECIALIST">Specialist</option>
                    <option value="LIAISON">Liaison</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRoleModalMember(null)}
                    className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={roleSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {roleSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <span>Save Role</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Archive Confirmation Modal */}
        {showArchiveModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-red-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
              <div className="p-5 border-b border-[#E2E7EB] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <Archive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#202A35]">
                    Archive {team?.name}?
                  </h3>
                  <p className="text-xs text-[#627080]">
                    Safe archival will preserve all history and records
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-3 text-xs text-[#627080] leading-relaxed">
                <p>
                  Archiving this team will mark it as inactive. Any operational staff
                  assignments currently linked to this team will be immediately revoked.
                </p>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                  Past check-ins and audit logs will remain intact in PostgreSQL.
                </div>
              </div>

              <div className="p-4 bg-[#F6F8F9] border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowArchiveModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#E2E7EB] bg-white text-xs font-semibold text-[#202A35] hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleArchiveTeam}
                  disabled={archiveSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                >
                  {archiveSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Archiving...</span>
                    </>
                  ) : (
                    <span>Confirm Archive</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
