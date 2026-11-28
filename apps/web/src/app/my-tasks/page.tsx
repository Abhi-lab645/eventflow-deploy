"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  CheckSquare,
  Clock,
  Filter,
  Search,
  CheckCircle2,
  AlertCircle,
  Flag,
  ArrowRight,
  Loader2,
  Calendar,
  ListChecks,
  Users,
  ShieldAlert,
  X,
  Play,
  Send,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { AccessDeniedCard } from "../../components/auth/AccessDeniedCard";
import { useAuth } from "../../hooks/useAuth";
import { canAccessMyTasks } from "../../lib/auth/capabilities";
import { tasksClient } from "../../lib/tasks/client";
import {
  TaskStatus,
  TaskPriority,
  type MyTaskDto,
} from "@eventflow/shared";

export default function MyTasksPage() {
  const { principal, status: authStatus } = useAuth();
  const [tasks, setTasks] = useState<MyTaskDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const allowTasks = canAccessMyTasks(principal);

  // Filters
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<"ALL" | "ACTIVE" | "IN_REVIEW" | "COMPLETED" | "OVERDUE">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");

  // Status update
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadTasks = async () => {
    if (!authReady) return;
    if (!allowTasks) {
      setTasks([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await tasksClient.listMyTasks();
      setTasks(res.tasks || []);
    } catch (err: any) {
      console.error("Failed to load personal tasks", err);
      setErrorMsg(err?.message || "Failed to load assigned tasks.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      loadTasks();
    }
  }, [authReady, allowTasks]);

  const handleQuickStatusChange = async (item: MyTaskDto, newStatus: TaskStatus) => {
    try {
      setUpdatingTaskId(item.task.id);
      setActionError(null);
      await tasksClient.changeTaskStatus(item.task.eventId, item.task.id, {
        status: newStatus,
        reason: `Volunteer quick update to ${newStatus}`,
      });
      await loadTasks();
    } catch (err: any) {
      console.error("Quick status transition failed", err);
      setActionError(err?.message || "Status change failed.");
    } finally {
      setUpdatingTaskId(null);
    }
  };

  // Filtered list
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesTitle = t.task.title.toLowerCase().includes(q);
        const matchesDesc = t.task.description?.toLowerCase().includes(q) || false;
        const matchesEvent = t.eventName.toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesEvent) return false;
      }

      // Priority
      if (priorityFilter !== "ALL" && t.task.priority !== priorityFilter) {
        return false;
      }

      // Status Tab
      if (statusTab === "ACTIVE") {
        return t.task.status === TaskStatus.TODO || t.task.status === TaskStatus.IN_PROGRESS;
      }
      if (statusTab === "IN_REVIEW") {
        return t.task.status === TaskStatus.IN_REVIEW;
      }
      if (statusTab === "COMPLETED") {
        return t.task.status === TaskStatus.COMPLETED;
      }
      if (statusTab === "OVERDUE") {
        return (
          t.isOverdue &&
          t.task.status !== TaskStatus.COMPLETED &&
          t.task.status !== TaskStatus.CANCELLED
        );
      }

      return true;
    });
  }, [tasks, search, priorityFilter, statusTab]);

  const overdueCount = useMemo(() => {
    return tasks.filter(
      (t) =>
        t.isOverdue &&
        t.task.status !== TaskStatus.COMPLETED &&
        t.task.status !== TaskStatus.CANCELLED
    ).length;
  }, [tasks]);

  const getPriorityBadge = (p: TaskPriority) => {
    switch (p) {
      case TaskPriority.URGENT:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FDE8E8] text-[#B4232A]">
            URGENT
          </span>
        );
      case TaskPriority.HIGH:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FEF3EB] text-[#E05828]">
            HIGH
          </span>
        );
      case TaskPriority.MEDIUM:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E6F4F6] text-[#238A91]">
            MEDIUM
          </span>
        );
      case TaskPriority.LOW:
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F0F3F5] text-ef-textMuted">
            LOW
          </span>
        );
    }
  };

  const getStatusBadge = (s: TaskStatus) => {
    switch (s) {
      case TaskStatus.COMPLETED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EDF8F2] text-[#1B6E4A]">
            Completed
          </span>
        );
      case TaskStatus.IN_PROGRESS:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F2F3FA] text-[#4C52A3]">
            In Progress
          </span>
        );
      case TaskStatus.IN_REVIEW:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F8F1FA] text-[#71357B]">
            In Review
          </span>
        );
      case TaskStatus.BLOCKED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF2ED] text-[#E05828]">
            Blocked
          </span>
        );
      case TaskStatus.CANCELLED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0F3F5] text-ef-textMuted line-through">
            Cancelled
          </span>
        );
      case TaskStatus.TODO:
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F0F9FA] text-[#238A91]">
            To Do
          </span>
        );
    }
  };

  if (authReady && !allowTasks) {
    return (
      <AppShell title="My Assigned Tasks">
        <AccessDeniedCard
          title="Assigned Tasks Restricted"
          description="Operational task tracking is limited to volunteers, organizers, and team members assigned to event preparation duties."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="My Assigned Tasks">
      <div className="space-y-6 pb-12 max-w-6xl mx-auto">
        {/* Header Title & Intro */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display font-extrabold text-2xl text-ef-text">
              My Assigned Tasks
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Track event duties, complete checklists, and report preparation progress
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/my-event-teams"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ef-surface border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <Users className="w-4 h-4 text-[#176B63]" />
              <span>My Event Teams</span>
            </Link>
          </div>
        </div>

        {/* Action Error Banner */}
        {actionError && (
          <div className="p-3 rounded-xl bg-[#FDE8E8] text-[#B4232A] text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button onClick={() => setActionError(null)} className="p-1 hover:opacity-75">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs & Filters */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-4">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs border-b border-ef-border/60">
            <button
              onClick={() => setStatusTab("ALL")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusTab === "ALL"
                  ? "bg-[#176B63] text-white"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
              }`}
            >
              All Tasks ({tasks.length})
            </button>

            <button
              onClick={() => setStatusTab("ACTIVE")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusTab === "ACTIVE"
                  ? "bg-[#176B63] text-white"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
              }`}
            >
              Active Work (
              {
                tasks.filter(
                  (t) => t.task.status === TaskStatus.TODO || t.task.status === TaskStatus.IN_PROGRESS
                ).length
              }
              )
            </button>

            <button
              onClick={() => setStatusTab("IN_REVIEW")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusTab === "IN_REVIEW"
                  ? "bg-[#176B63] text-white"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
              }`}
            >
              In Review ({tasks.filter((t) => t.task.status === TaskStatus.IN_REVIEW).length})
            </button>

            <button
              onClick={() => setStatusTab("COMPLETED")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusTab === "COMPLETED"
                  ? "bg-[#176B63] text-white"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
              }`}
            >
              Completed ({tasks.filter((t) => t.task.status === TaskStatus.COMPLETED).length})
            </button>

            {overdueCount > 0 && (
              <button
                onClick={() => setStatusTab("OVERDUE")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 flex items-center gap-1.5 ${
                  statusTab === "OVERDUE"
                    ? "bg-[#B4232A] text-white"
                    : "text-[#B4232A] bg-[#FDE8E8] hover:bg-[#FCD0C0]"
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Overdue ({overdueCount})</span>
              </button>
            )}
          </div>

          {/* Search & Priority Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-ef-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by title, description, or event..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-ef-textMuted font-medium">Priority:</span>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="py-1.5 px-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border font-medium text-ef-text focus:outline-hidden focus:border-[#176B63]"
              >
                <option value="ALL">All Priorities</option>
                <option value={TaskPriority.URGENT}>Urgent</option>
                <option value={TaskPriority.HIGH}>High</option>
                <option value={TaskPriority.MEDIUM}>Medium</option>
                <option value={TaskPriority.LOW}>Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Task Cards List */}
        {loading ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
            <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
            <span className="text-xs text-ef-textMuted">Loading your assigned duties...</span>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-12 text-center space-y-3">
            <CheckSquare className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
            <h3 className="font-display font-bold text-base text-ef-text">No Tasks Found</h3>
            <p className="text-xs text-ef-textMuted max-w-md mx-auto">
              {tasks.length === 0
                ? "You do not have any tasks assigned yet. As an event team member or volunteer, tasks assigned by organizers will appear here."
                : "No tasks match the active filters or search query."}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <Link
                href="/my-event-teams"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F]"
              >
                <span>View My Event Teams</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((item) => {
              const t = item.task;
              const isUpdating = updatingTaskId === t.id;
              const dueDateObj = t.dueDate ? new Date(t.dueDate) : null;
              const formattedDue = dueDateObj
                ? dueDateObj.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                : null;

              return (
                <div
                  key={t.id}
                  className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs hover:border-[#176B63]/60 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  {/* Left Column: Event Title, Task Title, Badges */}
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <Link
                        href={`/events/${t.eventId}`}
                        className="font-bold text-[#176B63] hover:underline"
                      >
                        {item.eventName}
                      </Link>
                      {t.teamCode && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#ECEEF8] text-[#4C52A3]">
                          [{t.teamCode}] {t.teamName}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/events/${t.eventId}/tasks/${t.id}`}
                      className="font-display font-bold text-base text-ef-text hover:text-[#176B63] transition-colors block"
                    >
                      {t.title}
                    </Link>

                    {t.description && (
                      <p className="text-xs text-ef-textMuted line-clamp-1">{t.description}</p>
                    )}

                    {/* Metadata strip */}
                    <div className="flex items-center gap-3 text-[11px] text-ef-textMuted pt-1 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {getStatusBadge(t.status)}
                        {getPriorityBadge(t.priority)}
                      </div>

                      {formattedDue && (
                        <span
                          className={`flex items-center gap-1 ${
                            item.isOverdue ? "text-[#B4232A] font-bold" : "text-ef-textMuted"
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Due: {formattedDue}</span>
                        </span>
                      )}

                      {t.checklistTotal > 0 && (
                        <span className="flex items-center gap-1 text-ef-textMuted">
                          <ListChecks className="w-3.5 h-3.5" />
                          <span>
                            {t.checklistCompleted}/{t.checklistTotal} steps
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Column: 1-Click Action Buttons & Details link */}
                  <div className="flex items-center gap-2 shrink-0">
                    {t.status === TaskStatus.TODO && (
                      <button
                        onClick={() => handleQuickStatusChange(item, TaskStatus.IN_PROGRESS)}
                        disabled={isUpdating}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4C52A3] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        {isUpdating ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>Start Work</span>
                      </button>
                    )}

                    {t.status === TaskStatus.IN_PROGRESS && (
                      <button
                        onClick={() => handleQuickStatusChange(item, TaskStatus.IN_REVIEW)}
                        disabled={isUpdating}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#71357B] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        {isUpdating ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Submit Review</span>
                      </button>
                    )}

                    <Link
                      href={`/events/${t.eventId}/tasks/${t.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                    >
                      <span>Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
