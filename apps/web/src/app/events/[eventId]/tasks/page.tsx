"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckSquare,
  Plus,
  Clock,
  Users,
  AlertCircle,
  Filter,
  Search,
  RotateCcw,
  CheckCircle2,
  MoreVertical,
  MessageSquare,
  ListChecks,
  AlertTriangle,
  X,
  Loader2,
  Calendar,
  Flag,
  ArrowRight,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { teamsClient } from "../../../../lib/teams/client";
import { tasksClient } from "../../../../lib/tasks/client";
import {
  TaskStatus,
  TaskPriority,
  type TaskDto,
  type TaskStatsDto,
  type EventTeamDto,
  type EligibleMemberDto,
  type TaskCreateInput,
} from "@eventflow/shared";

// Column definitions
const COLUMNS: { id: TaskStatus; title: string; color: string; bg: string; border: string }[] = [
  {
    id: TaskStatus.TODO,
    title: "To Do",
    color: "#238A91",
    bg: "#F0F9FA",
    border: "#C8E8EB",
  },
  {
    id: TaskStatus.IN_PROGRESS,
    title: "In Progress",
    color: "#4C52A3",
    bg: "#F2F3FA",
    border: "#D1D5F0",
  },
  {
    id: TaskStatus.IN_REVIEW,
    title: "In Review",
    color: "#71357B",
    bg: "#F8F1FA",
    border: "#E7CEEC",
  },
  {
    id: TaskStatus.BLOCKED,
    title: "Blocked",
    color: "#E05828",
    bg: "#FEF2ED",
    border: "#FCD0C0",
  },
  {
    id: TaskStatus.COMPLETED,
    title: "Completed",
    color: "#1B6E4A",
    bg: "#EDF8F2",
    border: "#BEE6D1",
  },
];

export default function EventTasksPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventId = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [stats, setStats] = useState<TaskStatsDto | null>(null);
  const [teams, setTeams] = useState<EventTeamDto[]>([]);
  const [eligibleMembers, setEligibleMembers] = useState<EligibleMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [showCancelled, setShowCancelled] = useState(false);

  // Status transition popover / menu
  const [activeMenuTaskId, setActiveMenuTaskId] = useState<string | null>(null);
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<{ taskId: string; message: string } | null>(null);

  // Create Task Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<{
    title: string;
    description: string;
    teamId: string;
    priority: TaskPriority;
    dueDate: string;
    estimatedHours: string;
    checklistItems: string[];
    assigneeMembershipIds: string[];
  }>({
    title: "",
    description: "",
    teamId: "",
    priority: TaskPriority.MEDIUM,
    dueDate: "",
    estimatedHours: "",
    checklistItems: [""],
    assigneeMembershipIds: [],
  });
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const isOrganizer = useMemo(() => {
    if (!principal) return false;
    return (
      principal.roles?.some((r) => ["ORGANIZER", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase())) ||
      principal.permissions?.includes("event.update")
    );
  }, [principal]);

  // Load all initial data
  const loadData = async () => {
    if (!eventId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [evData, tasksRes, teamsRes, membersRes] = await Promise.all([
        eventsClient.getEvent(eventId),
        tasksClient.listEventTasks(eventId),
        teamsClient.getEventTeams(eventId).catch(() => ({ teams: [] })),
        teamsClient.getEligibleMembers(eventId).catch(() => ({ members: [] })),
      ]);

      setEvent(evData);
      setTasks(tasksRes.tasks || []);
      setStats(tasksRes.stats || null);
      setTeams(teamsRes.teams || []);
      setEligibleMembers(membersRes.members || []);
    } catch (err: any) {
      console.error("Failed to load tasks workspace", err);
      setErrorMsg(err?.message || "Failed to load event tasks.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId]);

  // Quick Status Transition handler
  const handleQuickStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    setStatusUpdating(taskId);
    setStatusError(null);
    setActiveMenuTaskId(null);
    try {
      await tasksClient.changeTaskStatus(eventId, taskId, {
        status: newStatus,
        reason: `Quick status update to ${newStatus}`,
      });
      // Refresh tasks and stats
      const updated = await tasksClient.listEventTasks(eventId);
      setTasks(updated.tasks || []);
      setStats(updated.stats || null);
    } catch (err: any) {
      console.error("Status transition failed", err);
      setStatusError({
        taskId,
        message: err?.message || "Transition rejected by state machine.",
      });
    } finally {
      setStatusUpdating(null);
    }
  };

  // Create Task Submission
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.title.trim()) {
      setCreateError("Task title is required.");
      return;
    }

    try {
      setCreateSubmitting(true);
      setCreateError(null);

      const payload: TaskCreateInput = {
        title: createForm.title.trim(),
        description: createForm.description.trim() || undefined,
        teamId: createForm.teamId || undefined,
        priority: createForm.priority,
        dueDate: createForm.dueDate ? new Date(createForm.dueDate).toISOString() : undefined,
        estimatedHours: createForm.estimatedHours ? parseInt(createForm.estimatedHours, 10) : undefined,
        initialChecklist: createForm.checklistItems
          .map((item) => item.trim())
          .filter((item) => item.length > 0),
        assigneeMembershipIds:
          createForm.assigneeMembershipIds.length > 0 ? createForm.assigneeMembershipIds : undefined,
      };

      await tasksClient.createTask(eventId, payload);
      setIsCreateModalOpen(false);
      // Reset form
      setCreateForm({
        title: "",
        description: "",
        teamId: "",
        priority: TaskPriority.MEDIUM,
        dueDate: "",
        estimatedHours: "",
        checklistItems: [""],
        assigneeMembershipIds: [],
      });

      // Reload tasks and stats
      const refreshed = await tasksClient.listEventTasks(eventId);
      setTasks(refreshed.tasks || []);
      setStats(refreshed.stats || null);
    } catch (err: any) {
      console.error("Failed to create task", err);
      setCreateError(err?.message || "Failed to create task.");
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesDesc = t.description?.toLowerCase().includes(q) || false;
        const matchesTeam = (t.teamName && t.teamName.toLowerCase().includes(q)) || false;
        if (!matchesTitle && !matchesDesc && !matchesTeam) return false;
      }
      // Team
      if (teamFilter !== "ALL" && t.teamId !== teamFilter) return false;
      // Priority
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      // Assignee
      if (assigneeFilter !== "ALL") {
        const hasAssignee = t.assignments?.some((a) => a.universityMembershipId === assigneeFilter);
        if (!hasAssignee) return false;
      }
      return true;
    });
  }, [tasks, search, teamFilter, priorityFilter, assigneeFilter]);

  // Priority badge helper
  const getPriorityBadge = (p: TaskPriority) => {
    switch (p) {
      case TaskPriority.URGENT:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FDE8E8] text-[#B4232A]">
            <Flag className="w-2.5 h-2.5 fill-current" /> URGENT
          </span>
        );
      case TaskPriority.HIGH:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FEF3EB] text-[#E05828]">
            <Flag className="w-2.5 h-2.5 fill-current" /> HIGH
          </span>
        );
      case TaskPriority.MEDIUM:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E6F4F6] text-[#238A91]">
            MEDIUM
          </span>
        );
      case TaskPriority.LOW:
      default:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F0F3F5] text-ef-textMuted">
            LOW
          </span>
        );
    }
  };

  const resetFilters = () => {
    setSearch("");
    setTeamFilter("ALL");
    setPriorityFilter("ALL");
    setAssigneeFilter("ALL");
    setShowCancelled(false);
  };

  if (loading) {
    return (
      <AppShell title="Tasks & Kanban">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">
            Loading authoritative task boards and sprint progress...
          </span>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event) {
    return (
      <AppShell title="Tasks Unavailable">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-10 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">
            Unable to Load Tasks
          </h2>
          <p className="text-xs text-ef-textMuted">{errorMsg || "Event not found."}</p>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            Back to Events Catalog
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={`${event.title} — Tasks & Kanban`}>
      <div className="space-y-6 pb-12">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="tasks" canEdit={isOrganizer} />

        {/* Global Error Banner if state machine transition fails */}
        {statusError && (
          <div className="p-3.5 rounded-xl bg-[#FDE8E8] border border-[#F8B4B4] text-[#B4232A] flex items-center justify-between text-xs font-medium">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Status change error: {statusError.message}</span>
            </div>
            <button
              onClick={() => setStatusError(null)}
              className="text-[#B4232A] hover:opacity-75 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
              Total Tasks
            </span>
            <span className="text-xl font-extrabold text-ef-text">{stats?.total ?? tasks.length}</span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-[#238A91] uppercase tracking-wider block">
              To Do
            </span>
            <span className="text-xl font-extrabold text-[#238A91]">
              {stats?.todo ?? 0}
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-[#4C52A3] uppercase tracking-wider block">
              In Progress
            </span>
            <span className="text-xl font-extrabold text-[#4C52A3]">
              {stats?.inProgress ?? 0}
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-[#71357B] uppercase tracking-wider block">
              In Review
            </span>
            <span className="text-xl font-extrabold text-[#71357B]">
              {stats?.inReview ?? 0}
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-[#E05828] uppercase tracking-wider block">
              Blocked
            </span>
            <span className="text-xl font-extrabold text-[#E05828]">
              {stats?.blocked ?? 0}
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1">
            <span className="text-[10px] font-bold text-[#1B6E4A] uppercase tracking-wider block">
              Completed
            </span>
            <span className="text-xl font-extrabold text-[#1B6E4A]">
              {stats?.completed ?? 0}
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[14px] p-3.5 shadow-xs space-y-1 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
              Progress
            </span>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold text-[#176B63]">
                {stats?.completionPercentage ?? 0}%
              </span>
              {(stats?.overdue ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FDE8E8] text-[#B4232A] text-[9px] font-bold">
                  {stats?.overdue} Overdue
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Toolbar & Filters */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-ef-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tasks, descriptions, or teams..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63] transition-colors"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Action Button: Create Task & Budget Link */}
            <div className="flex items-center gap-2">
              <Link
                href={`/events/${eventId}/budget`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
              >
                <Wallet className="w-3.5 h-3.5 text-[#9A680C]" />
                <span>Budget</span>
              </Link>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Task</span>
              </button>
            </div>
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-ef-border/60 text-xs">
            {/* Team Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-ef-textMuted font-medium">Team:</span>
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="py-1 px-2.5 rounded-lg bg-ef-surfaceSecondary border border-ef-border text-xs font-medium text-ef-text focus:outline-hidden focus:border-[#176B63]"
              >
                <option value="ALL">All Teams ({teams.length})</option>
                {teams.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    [{tm.code}] {tm.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-ef-textMuted font-medium">Priority:</span>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="py-1 px-2.5 rounded-lg bg-ef-surfaceSecondary border border-ef-border text-xs font-medium text-ef-text focus:outline-hidden focus:border-[#176B63]"
              >
                <option value="ALL">All Priorities</option>
                <option value={TaskPriority.URGENT}>Urgent</option>
                <option value={TaskPriority.HIGH}>High</option>
                <option value={TaskPriority.MEDIUM}>Medium</option>
                <option value={TaskPriority.LOW}>Low</option>
              </select>
            </div>

            {/* Assignee Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-ef-textMuted font-medium">Assignee:</span>
              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="py-1 px-2.5 rounded-lg bg-ef-surfaceSecondary border border-ef-border text-xs font-medium text-ef-text focus:outline-hidden focus:border-[#176B63]"
              >
                <option value="ALL">All Assignees</option>
                {eligibleMembers.map((m) => (
                  <option key={m.membershipId} value={m.membershipId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>

            {/* Show Cancelled Toggle */}
            <label className="flex items-center gap-1.5 cursor-pointer ml-auto text-ef-textMuted hover:text-ef-text">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="rounded border-ef-border text-[#176B63] focus:ring-0"
              />
              <span className="text-xs">Show Cancelled Tasks</span>
            </label>

            {/* Reset Filter Button */}
            {(search || teamFilter !== "ALL" || priorityFilter !== "ALL" || assigneeFilter !== "ALL" || showCancelled) && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                title="Reset all filters"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* 5-Column Interactive Kanban Board */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                className="flex flex-col rounded-[16px] bg-[#F8FAFB] border border-ef-border/80 overflow-hidden shadow-xs min-h-[500px]"
              >
                {/* Column Header */}
                <div
                  className="px-3.5 py-3 border-b border-ef-border/60 flex items-center justify-between"
                  style={{ borderTop: `3px solid ${col.color}` }}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-ef-text tracking-wide">
                      {col.title}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                      style={{ backgroundColor: col.bg, color: col.color }}
                    >
                      {colTasks.length}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      setIsCreateModalOpen(true);
                    }}
                    className="p-1 rounded text-ef-textMuted hover:text-ef-text hover:bg-white transition-colors"
                    title={`Add task to ${col.title}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Column Body / Card List */}
                <div className="p-2.5 flex-1 space-y-2.5 overflow-y-auto max-h-[700px]">
                  {colTasks.length === 0 ? (
                    <div className="py-10 text-center text-ef-textMuted text-xs italic">
                      No tasks in {col.title}
                    </div>
                  ) : (
                    colTasks.map((t) => {
                      const isUpdating = statusUpdating === t.id;
                      const isMenuOpen = activeMenuTaskId === t.id;

                      // Due date calculations
                      const dueDateObj = t.dueDate ? new Date(t.dueDate) : null;
                      const isOverdue = t.dueDate
                        ? new Date(t.dueDate) < new Date() &&
                          t.status !== TaskStatus.COMPLETED &&
                          t.status !== TaskStatus.CANCELLED
                        : false;
                      const formattedDue = dueDateObj
                        ? dueDateObj.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                        : null;

                      // Checklist progress
                      const totalChecklist = t.checklistTotal || 0;
                      const completedChecklist = t.checklistCompleted || 0;

                      return (
                        <div
                          key={t.id}
                          className="group relative bg-white border border-ef-border rounded-[14px] p-3.5 shadow-xs hover:border-[#176B63]/60 hover:shadow-sm transition-all flex flex-col justify-between gap-2.5"
                        >
                          {/* Card Top: Priority & Team pill */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {getPriorityBadge(t.priority)}
                              {t.teamCode && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#E8F5F3] text-[#176B63]">
                                  {t.teamCode}
                                </span>
                              )}
                            </div>

                            {/* Quick Status Action Menu Trigger */}
                            <div className="relative">
                              <button
                                onClick={() =>
                                  setActiveMenuTaskId((prev) => (prev === t.id ? null : t.id))
                                }
                                disabled={isUpdating}
                                className="p-1 rounded hover:bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text transition-colors"
                                title="Move status"
                              >
                                {isUpdating ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#176B63]" />
                                ) : (
                                  <MoreVertical className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {/* Dropdown Menu for 1-Click Status Moves */}
                              {isMenuOpen && (
                                <div className="absolute right-0 top-6 z-20 w-44 rounded-xl bg-white border border-ef-border shadow-md py-1.5 text-xs animate-in fade-in slide-in-from-top-1">
                                  <div className="px-2.5 py-1 text-[10px] font-bold text-ef-textMuted uppercase tracking-wider border-b border-ef-border/50">
                                    Move to Status
                                  </div>

                                  {COLUMNS.filter((c) => c.id !== t.status).map((c) => (
                                    <button
                                      key={c.id}
                                      onClick={() => handleQuickStatusChange(t.id, c.id)}
                                      className="w-full text-left px-3 py-1.5 font-medium hover:bg-ef-surfaceSecondary transition-colors flex items-center justify-between"
                                      style={{ color: c.color }}
                                    >
                                      <span>{c.title}</span>
                                      <ArrowRight className="w-3 h-3 opacity-60" />
                                    </button>
                                  ))}

                                  <div className="border-t border-ef-border/50 my-1" />

                                  <Link
                                    href={`/events/${eventId}/tasks/${t.id}`}
                                    className="w-full text-left px-3 py-1.5 font-medium text-ef-text hover:bg-ef-surfaceSecondary block transition-colors"
                                  >
                                    View Full Details →
                                  </Link>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Task Title (Click opens details) */}
                          <Link
                            href={`/events/${eventId}/tasks/${t.id}`}
                            className="font-bold text-xs text-ef-text hover:text-[#176B63] transition-colors line-clamp-2"
                          >
                            {t.title}
                          </Link>

                          {/* Dependency blocker warning */}
                          {t.isBlockedByDependency && (
                            <div className="p-1.5 rounded bg-[#FEF2ED] text-[#E05828] text-[10px] font-semibold flex items-center gap-1.5">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Blocked by prerequisite task</span>
                            </div>
                          )}

                          {/* Card Footer: Metadata indicators */}
                          <div className="flex items-center justify-between text-[11px] text-ef-textMuted pt-2 border-t border-ef-border/40 gap-2">
                            {/* Left badges: Due date & Checklist */}
                            <div className="flex items-center gap-2">
                              {formattedDue && (
                                <div
                                  className={`inline-flex items-center gap-1 ${
                                    isOverdue ? "text-[#B4232A] font-bold" : "text-ef-textMuted"
                                  }`}
                                  title={isOverdue ? "Task is overdue!" : `Due ${formattedDue}`}
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>{formattedDue}</span>
                                </div>
                              )}

                              {totalChecklist > 0 && (
                                <div
                                  className={`inline-flex items-center gap-1 ${
                                    completedChecklist === totalChecklist
                                      ? "text-[#1B6E4A] font-semibold"
                                      : "text-ef-textMuted"
                                  }`}
                                  title={`${completedChecklist} of ${totalChecklist} checklist items complete`}
                                >
                                  <ListChecks className="w-3 h-3" />
                                  <span>
                                    {completedChecklist}/{totalChecklist}
                                  </span>
                                </div>
                              )}

                              {(t.commentsCount || 0) > 0 && (
                                <div
                                  className="inline-flex items-center gap-1 text-ef-textMuted"
                                  title={`${t.commentsCount} comments`}
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>{t.commentsCount}</span>
                                </div>
                              )}
                            </div>

                            {/* Right: Assignees Avatars */}
                            <div className="flex items-center -space-x-1.5">
                              {t.assignments && t.assignments.length > 0 ? (
                                t.assignments.slice(0, 3).map((a) => {
                                  const name = a.memberName || "Assignee";
                                  const initials = a.memberName ? a.memberName.slice(0, 2).toUpperCase() : "U";
                                  return (
                                    <div
                                      key={a.id}
                                      className="w-5 h-5 rounded-full bg-[#DCEEE5] text-[#245C4B] border border-white flex items-center justify-center text-[9px] font-bold"
                                      title={name}
                                    >
                                      {initials}
                                    </div>
                                  );
                                })
                              ) : (
                                <span className="text-[10px] text-ef-textMuted/60 italic">
                                  Unassigned
                                </span>
                              )}
                              {t.assignments && t.assignments.length > 3 && (
                                <div className="w-5 h-5 rounded-full bg-ef-surfaceSecondary text-ef-textMuted border border-white flex items-center justify-center text-[8px] font-bold">
                                  +{t.assignments.length - 3}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Cancelled Tasks Drawer/Section */}
        {showCancelled && (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-ef-border">
              <h3 className="font-display font-bold text-sm text-ef-text">
                Cancelled Tasks Archive ({filteredTasks.filter((t) => t.status === TaskStatus.CANCELLED).length})
              </h3>
              <button
                onClick={() => setShowCancelled(false)}
                className="text-xs text-ef-textMuted hover:text-ef-text"
              >
                Hide
              </button>
            </div>

            {filteredTasks.filter((t) => t.status === TaskStatus.CANCELLED).length === 0 ? (
              <p className="text-xs text-ef-textMuted italic py-3">No cancelled tasks.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {filteredTasks
                  .filter((t) => t.status === TaskStatus.CANCELLED)
                  .map((ct) => (
                    <div
                      key={ct.id}
                      className="p-3 rounded-xl bg-ef-surfaceSecondary/60 border border-ef-border flex items-center justify-between"
                    >
                      <div className="space-y-1">
                        <Link
                          href={`/events/${eventId}/tasks/${ct.id}`}
                          className="font-bold text-xs text-ef-text hover:text-[#176B63] transition-colors"
                        >
                          {ct.title}
                        </Link>
                        <p className="text-[11px] text-ef-textMuted">
                          Cancelled • {ct.teamCode ? `[${ct.teamCode}]` : "No team"}
                        </p>
                      </div>
                      <Link
                        href={`/events/${eventId}/tasks/${ct.id}`}
                        className="text-xs font-semibold text-[#176B63] hover:underline"
                      >
                        Inspect →
                      </Link>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* Create Task Modal */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-xl rounded-[20px] bg-white border border-ef-border shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#E6F4F6] flex items-center justify-center">
                    <CheckSquare className="w-4 h-4 text-[#176B63]" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-ef-text">
                      Create Event Task
                    </h3>
                    <p className="text-xs text-ef-textMuted">
                      Add a new preparation task for {event.title}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-1 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {createError && (
                <div className="p-3 rounded-xl bg-[#FDE8E8] text-[#B4232A] text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <form onSubmit={handleCreateTask} className="space-y-4 text-xs">
                {/* Task Title */}
                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">
                    Task Title <span className="text-[#B4232A]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Set up audio mixer and wireless mics in Main Stage"
                    value={createForm.title}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Description</label>
                  <textarea
                    rows={3}
                    placeholder="Provide context, acceptance requirements, or instructions..."
                    value={createForm.description}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                  />
                </div>

                {/* Team & Priority in 2 Columns */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-ef-text">Organizing Team</label>
                    <select
                      value={createForm.teamId}
                      onChange={(e) =>
                        setCreateForm((prev) => ({ ...prev, teamId: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                    >
                      <option value="">No Team Assigned</option>
                      {teams.map((tm) => (
                        <option key={tm.id} value={tm.id}>
                          [{tm.code}] {tm.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-ef-text">Priority</label>
                    <select
                      value={createForm.priority}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          priority: e.target.value as TaskPriority,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                    >
                      <option value={TaskPriority.LOW}>Low</option>
                      <option value={TaskPriority.MEDIUM}>Medium</option>
                      <option value={TaskPriority.HIGH}>High</option>
                      <option value={TaskPriority.URGENT}>Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Due Date & Estimated Hours */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-ef-text">Due Date & Time</label>
                    <input
                      type="datetime-local"
                      value={createForm.dueDate}
                      onChange={(e) =>
                        setCreateForm((prev) => ({ ...prev, dueDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-ef-text">Estimated Hours</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="e.g. 4.5"
                      value={createForm.estimatedHours}
                      onChange={(e) =>
                        setCreateForm((prev) => ({ ...prev, estimatedHours: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                    />
                  </div>
                </div>

                {/* Initial Assignees */}
                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Assignees</label>
                  <select
                    multiple
                    value={createForm.assigneeMembershipIds}
                    onChange={(e) => {
                      const selected = Array.from(e.target.selectedOptions, (op) => op.value);
                      setCreateForm((prev) => ({ ...prev, assigneeMembershipIds: selected }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63] min-h-[80px]"
                  >
                    {eligibleMembers.map((m) => (
                      <option key={m.membershipId} value={m.membershipId}>
                        {m.fullName} ({m.role})
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-ef-textMuted">
                    Hold Cmd/Ctrl to select multiple assignees.
                  </span>
                </div>

                {/* Initial Checklist Items */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-ef-text">Initial Checklist Items</label>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateForm((prev) => ({
                          ...prev,
                          checklistItems: [...prev.checklistItems, ""],
                        }))
                      }
                      className="text-[#176B63] hover:underline text-[11px] font-semibold"
                    >
                      + Add Item
                    </button>
                  </div>

                  {createForm.checklistItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={`Checklist item ${idx + 1}...`}
                        value={item}
                        onChange={(e) => {
                          const updated = [...createForm.checklistItems];
                          updated[idx] = e.target.value;
                          setCreateForm((prev) => ({ ...prev, checklistItems: updated }));
                        }}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                      />
                      {createForm.checklistItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = createForm.checklistItems.filter((_, i) => i !== idx);
                            setCreateForm((prev) => ({ ...prev, checklistItems: updated }));
                          }}
                          className="p-1.5 text-ef-textMuted hover:text-[#B4232A]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Submit Actions */}
                <div className="pt-3 border-t border-ef-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {createSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create Task</span>
                      </>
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
