"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  ListChecks,
  MessageSquare,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
  AlertCircle,
  Loader2,
  GitBranch,
  AlertTriangle,
  Send,
  Edit,
  Save,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { teamsClient } from "../../../../../lib/teams/client";
import { tasksClient } from "../../../../../lib/tasks/client";
import {
  TaskStatus,
  TaskPriority,
  TaskDependencyType,
  type TaskDetailDto,
  type TaskDto,
  type EligibleMemberDto,
  type EventTeamDto,
} from "@eventflow/shared";

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventId = params.eventId as string;
  const taskId = params.taskId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [task, setTask] = useState<TaskDetailDto | null>(null);
  const [allEventTasks, setAllEventTasks] = useState<TaskDto[]>([]);
  const [eligibleMembers, setEligibleMembers] = useState<EligibleMemberDto[]>([]);
  const [teams, setTeams] = useState<EventTeamDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Action status states
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Status override modal for completion with pending checklists
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  // Cancel modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // Checklist state
  const [newChecklistTitle, setNewChecklistTitle] = useState("");
  const [checklistSubmitting, setChecklistSubmitting] = useState(false);

  // Comment state
  const [newCommentContent, setNewCommentContent] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // Assignee modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedMembershipId, setSelectedMembershipId] = useState("");
  const [assignRole, setAssignRole] = useState("PRIMARY");
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Dependency modal
  const [isDepModalOpen, setIsDepModalOpen] = useState(false);
  const [selectedDependsOnTaskId, setSelectedDependsOnTaskId] = useState("");
  const [depType, setDepType] = useState<TaskDependencyType>(TaskDependencyType.FINISH_TO_START);
  const [depSubmitting, setDepSubmitting] = useState(false);

  // Edit task mode
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);
  const [editDueDate, setEditDueDate] = useState("");
  const [editEstimatedHours, setEditEstimatedHours] = useState("");
  const [editTeamId, setEditTeamId] = useState("");

  const loadData = async () => {
    if (!eventId || !taskId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [evRes, taskRes, allTasksRes, membersRes, teamsRes] = await Promise.all([
        eventsClient.getEvent(eventId),
        tasksClient.getTask(eventId, taskId),
        tasksClient.listEventTasks(eventId),
        teamsClient.getEligibleMembers(eventId).catch(() => ({ members: [] })),
        teamsClient.getEventTeams(eventId).catch(() => ({ teams: [] })),
      ]);

      setEvent(evRes);
      setTask(taskRes.task);
      setAllEventTasks(allTasksRes.tasks.filter((t) => t.id !== taskId));
      setEligibleMembers(membersRes.members || []);
      setTeams(teamsRes.teams || []);

      // Seed edit form
      setEditTitle(taskRes.task.title);
      setEditDescription(taskRes.task.description || "");
      setEditPriority(taskRes.task.priority);
      setEditDueDate(
        taskRes.task.dueDate ? new Date(taskRes.task.dueDate).toISOString().slice(0, 16) : ""
      );
      setEditEstimatedHours(
        taskRes.task.estimatedHours ? taskRes.task.estimatedHours.toString() : ""
      );
      setEditTeamId(taskRes.task.teamId || "");
    } catch (err: any) {
      console.error("Failed to load task details", err);
      setErrorMsg(err?.message || "Failed to load task details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId, taskId]);

  // Handle status transition
  const handleTransition = async (newStatus: TaskStatus, reason?: string) => {
    try {
      setActionLoading(true);
      setActionError(null);
      setActionSuccess(null);

      // Check if trying to complete with incomplete checklist items
      if (newStatus === TaskStatus.COMPLETED && !reason) {
        const hasIncompleteChecklist = task?.checklists.some((item) => !item.isCompleted);
        if (hasIncompleteChecklist) {
          setIsOverrideModalOpen(true);
          setActionLoading(false);
          return;
        }
      }

      const res = await tasksClient.changeTaskStatus(eventId, taskId, {
        status: newStatus,
        reason: reason || `Transitioned status to ${newStatus}`,
      });

      setTask((prev) => (prev ? { ...prev, ...res.task } : null));
      setActionSuccess(`Status updated to ${newStatus}`);
    } catch (err: any) {
      console.error("Transition failed", err);
      setActionError(err?.message || "Failed to transition status.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle save edit metadata
  const handleSaveEdit = async () => {
    try {
      setActionLoading(true);
      setActionError(null);
      const res = await tasksClient.updateTask(eventId, taskId, {
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        priority: editPriority,
        dueDate: editDueDate ? new Date(editDueDate).toISOString() : undefined,
        estimatedHours: editEstimatedHours ? parseInt(editEstimatedHours, 10) : undefined,
        teamId: editTeamId || undefined,
      });
      setTask((prev) => (prev ? { ...prev, ...res.task } : null));
      setIsEditing(false);
      setActionSuccess("Task updated successfully.");
    } catch (err: any) {
      console.error("Update failed", err);
      setActionError(err?.message || "Failed to update task.");
    } finally {
      setActionLoading(false);
    }
  };

  // Checklist Actions
  const handleToggleChecklist = async (itemId: string, currentCompleted: boolean) => {
    try {
      setActionError(null);
      const res = await tasksClient.updateChecklistItem(eventId, taskId, itemId, {
        isCompleted: !currentCompleted,
      });
      setTask((prev) =>
        prev
          ? {
              ...prev,
              checklists: prev.checklists.map((item) => (item.id === itemId ? res.item : item)),
            }
          : prev
      );
    } catch (err: any) {
      console.error("Failed to update checklist item", err);
      setActionError(err?.message || "Failed to update checklist item.");
    }
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistTitle.trim()) return;

    try {
      setChecklistSubmitting(true);
      setActionError(null);
      const res = await tasksClient.addChecklistItem(eventId, taskId, {
        title: newChecklistTitle.trim(),
      });
      setTask((prev) =>
        prev
          ? {
              ...prev,
              checklists: [...prev.checklists, res.item],
            }
          : prev
      );
      setNewChecklistTitle("");
    } catch (err: any) {
      console.error("Failed to add checklist item", err);
      setActionError(err?.message || "Failed to add checklist item.");
    } finally {
      setChecklistSubmitting(false);
    }
  };

  const handleDeleteChecklist = async (itemId: string) => {
    try {
      setActionError(null);
      await tasksClient.deleteChecklistItem(eventId, taskId, itemId);
      setTask((prev) =>
        prev
          ? {
              ...prev,
              checklists: prev.checklists.filter((item) => item.id !== itemId),
            }
          : prev
      );
    } catch (err: any) {
      console.error("Failed to delete checklist item", err);
      setActionError(err?.message || "Failed to delete checklist item.");
    }
  };

  // Comment Actions
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentContent.trim()) return;

    try {
      setCommentSubmitting(true);
      setActionError(null);
      const res = await tasksClient.addComment(eventId, taskId, {
        comment: newCommentContent.trim(),
      });
      setTask((prev) =>
        prev
          ? {
              ...prev,
              comments: [...prev.comments, res.comment],
            }
          : prev
      );
      setNewCommentContent("");
    } catch (err: any) {
      console.error("Failed to add comment", err);
      setActionError(err?.message || "Failed to post comment.");
    } finally {
      setCommentSubmitting(false);
    }
  };

  // Assignee Actions
  const handleAssignMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMembershipId) return;

    try {
      setAssignSubmitting(true);
      setActionError(null);
      const res = await tasksClient.assignMember(eventId, taskId, {
        universityMembershipId: selectedMembershipId,
      });
      setTask((prev) =>
        prev
          ? {
              ...prev,
              assignments: [...prev.assignments, res.assignment],
            }
          : prev
      );
      setIsAssignModalOpen(false);
      setSelectedMembershipId("");
    } catch (err: any) {
      console.error("Failed to assign member", err);
      setActionError(err?.message || "Failed to assign member.");
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleRemoveAssignee = async (membershipId: string) => {
    try {
      setActionError(null);
      await tasksClient.removeAssignee(eventId, taskId, membershipId);
      setTask((prev) =>
        prev
          ? {
              ...prev,
              assignments: prev.assignments.filter((a) => a.universityMembershipId !== membershipId),
            }
          : prev
      );
    } catch (err: any) {
      console.error("Failed to remove assignee", err);
      setActionError(err?.message || "Failed to remove assignee.");
    }
  };

  // Dependency Actions
  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDependsOnTaskId) return;

    try {
      setDepSubmitting(true);
      setActionError(null);
      await tasksClient.addDependency(eventId, taskId, {
        dependsOnTaskId: selectedDependsOnTaskId,
        dependencyType: depType,
      });

      // Reload full task details to refresh dependencies and blocking status
      const refreshed = await tasksClient.getTask(eventId, taskId);
      setTask(refreshed.task);
      setIsDepModalOpen(false);
      setSelectedDependsOnTaskId("");
    } catch (err: any) {
      console.error("Failed to add dependency", err);
      setActionError(err?.message || "Failed to add dependency.");
    } finally {
      setDepSubmitting(false);
    }
  };

  const handleRemoveDependency = async (depId: string) => {
    try {
      setActionError(null);
      await tasksClient.removeDependency(eventId, taskId, depId);
      // Reload task
      const refreshed = await tasksClient.getTask(eventId, taskId);
      setTask(refreshed.task);
    } catch (err: any) {
      console.error("Failed to remove dependency", err);
      setActionError(err?.message || "Failed to remove dependency.");
    }
  };

  if (loading) {
    return (
      <AppShell title="Task Workspace">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">Loading task details...</span>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !task || !event) {
    return (
      <AppShell title="Task Not Found">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-10 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">Task Not Found</h2>
          <p className="text-xs text-ef-textMuted">{errorMsg || "The task does not exist."}</p>
          <Link
            href={`/events/${eventId}/tasks`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            Back to Kanban Board
          </Link>
        </div>
      </AppShell>
    );
  }

  // Calculate checklist progress
  const totalChecklists = task.checklists.length;
  const completedChecklists = task.checklists.filter((c) => c.isCompleted).length;
  const checklistPercent =
    totalChecklists > 0 ? Math.round((completedChecklists / totalChecklists) * 100) : 0;
  const isOverdue = task.dueDate
    ? new Date(task.dueDate) < new Date() &&
      task.status !== TaskStatus.COMPLETED &&
      task.status !== TaskStatus.CANCELLED
    : false;

  return (
    <AppShell title={`${task.title} — Task Workspace`}>
      <div className="space-y-6 pb-12">
        {/* Breadcrumb Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-ef-textMuted flex-wrap">
            <Link href="/events" className="hover:text-ef-text">
              Events
            </Link>
            <span>/</span>
            <Link href={`/events/${eventId}`} className="hover:text-ef-text">
              {event.title}
            </Link>
            <span>/</span>
            <Link href={`/events/${eventId}/tasks`} className="hover:text-ef-text font-medium">
              Tasks
            </Link>
            <span>/</span>
            <span className="text-ef-text font-bold truncate max-w-xs">{task.title}</span>
          </div>

          <Link
            href={`/events/${eventId}/tasks`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B63] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Kanban Board</span>
          </Link>
        </div>

        {/* Global Notifications */}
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

        {actionSuccess && (
          <div className="p-3 rounded-xl bg-[#EDF8F2] text-[#1B6E4A] text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button onClick={() => setActionSuccess(null)} className="p-1 hover:opacity-75">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Task Header & Quick Status Transitions */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2 flex-1">
              {/* Badges strip */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#DCEEE5] text-[#245C4B]">
                  {task.status}
                </span>

                <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#E6F4F6] text-[#238A91]">
                  Priority: {task.priority}
                </span>

                {task.teamCode && (
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#ECEEF8] text-[#4C52A3]">
                    [{task.teamCode}] {task.teamName}
                  </span>
                )}

                {isOverdue && (
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#FDE8E8] text-[#B4232A]">
                    OVERDUE
                  </span>
                )}

                {task.isBlockedByDependency && (
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#FEF2ED] text-[#E05828] flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Blocked by Dependency
                  </span>
                )}
              </div>

              {/* Task Title */}
              {isEditing ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full text-lg font-bold px-3 py-1.5 rounded-lg border border-[#176B63] focus:outline-hidden"
                  />
                  <textarea
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-ef-border focus:outline-hidden"
                    placeholder="Task description..."
                  />
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSaveEdit}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold"
                    >
                      <Save className="w-3.5 h-3.5" /> Save Changes
                    </button>
                    <button
                      onClick={() => setIsEditing(false)}
                      className="px-3 py-1.5 rounded-lg border border-ef-border text-xs font-semibold text-ef-text"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h1 className="font-display font-extrabold text-xl text-ef-text">
                      {task.title}
                    </h1>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="p-1 rounded text-ef-textMuted hover:text-ef-text"
                      title="Edit task details"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                  {task.description && (
                    <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed whitespace-pre-wrap">
                      {task.description}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* State Transition Actions Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              {task.status === TaskStatus.TODO && (
                <>
                  <button
                    onClick={() => handleTransition(TaskStatus.IN_PROGRESS)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#4C52A3] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Start Working
                  </button>
                  <button
                    onClick={() => handleTransition(TaskStatus.BLOCKED)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#E05828] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Mark Blocked
                  </button>
                  <button
                    onClick={() => setIsCancelModalOpen(true)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel Task
                  </button>
                </>
              )}

              {task.status === TaskStatus.IN_PROGRESS && (
                <>
                  <button
                    onClick={() => handleTransition(TaskStatus.IN_REVIEW)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#71357B] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Submit for Review
                  </button>
                  <button
                    onClick={() => handleTransition(TaskStatus.COMPLETED)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#1B6E4A] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Mark Completed
                  </button>
                  <button
                    onClick={() => handleTransition(TaskStatus.BLOCKED)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#E05828] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Mark Blocked
                  </button>
                </>
              )}

              {task.status === TaskStatus.IN_REVIEW && (
                <>
                  <button
                    onClick={() => handleTransition(TaskStatus.COMPLETED)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#1B6E4A] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Approve & Complete
                  </button>
                  <button
                    onClick={() => handleTransition(TaskStatus.IN_PROGRESS)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Request Changes
                  </button>
                </>
              )}

              {task.status === TaskStatus.BLOCKED && (
                <>
                  <button
                    onClick={() => handleTransition(TaskStatus.IN_PROGRESS)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-[#4C52A3] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Unblock & Resume
                  </button>
                  <button
                    onClick={() => handleTransition(TaskStatus.TODO)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Move to To Do
                  </button>
                </>
              )}

              {(task.status === TaskStatus.COMPLETED || task.status === TaskStatus.CANCELLED) && (
                <button
                  onClick={() => handleTransition(TaskStatus.TODO)}
                  disabled={actionLoading}
                  className="px-3 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors"
                >
                  Reopen Task
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2-Column Grid: Left Column (Details, Checklists, Comments), Right Column (Metadata, Assignees, Dependencies) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Area: 2 spans */}
          <div className="lg:col-span-2 space-y-6">
            {/* Interactive Checklist Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#EDF8F2] flex items-center justify-center">
                    <ListChecks className="w-4 h-4 text-[#1B6E4A]" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-ef-text">
                      Preparation Checklist ({completedChecklists}/{totalChecklists})
                    </h3>
                    <p className="text-xs text-ef-textMuted">
                      Subtasks required for full completion
                    </p>
                  </div>
                </div>

                <span className="text-xs font-extrabold text-[#1B6E4A]">
                  {checklistPercent}% done
                </span>
              </div>

              {/* Progress Bar */}
              <div className="h-2 w-full rounded-full bg-ef-border/60 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1B6E4A] transition-all duration-300"
                  style={{ width: `${checklistPercent}%` }}
                />
              </div>

              {/* Checklist Items List */}
              <div className="space-y-2">
                {task.checklists.length === 0 ? (
                  <p className="text-xs text-ef-textMuted italic py-2">
                    No checklist items added yet.
                  </p>
                ) : (
                  task.checklists.map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-center justify-between p-2.5 rounded-xl bg-ef-surfaceSecondary/60 hover:bg-ef-surfaceSecondary border border-ef-border/60 transition-colors"
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none">
                        <input
                          type="checkbox"
                          checked={item.isCompleted}
                          onChange={() => handleToggleChecklist(item.id, item.isCompleted)}
                          className="w-4 h-4 rounded border-ef-border text-[#1B6E4A] focus:ring-0"
                        />
                        <span
                          className={`text-xs ${
                            item.isCompleted
                              ? "line-through text-ef-textMuted"
                              : "font-medium text-ef-text"
                          }`}
                        >
                          {item.title}
                        </span>
                      </label>

                      <button
                        onClick={() => handleDeleteChecklist(item.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-ef-textMuted hover:text-[#B4232A] transition-opacity"
                        title="Delete checklist item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Checklist Item Form */}
              <form onSubmit={handleAddChecklist} className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  placeholder="Add a new checklist step..."
                  value={newChecklistTitle}
                  onChange={(e) => setNewChecklistTitle(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                />
                <button
                  type="submit"
                  disabled={checklistSubmitting || !newChecklistTitle.trim()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item</span>
                </button>
              </form>
            </div>

            {/* Discussion Comments Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#F0F9FA] flex items-center justify-center">
                    <MessageSquare className="w-4 h-4 text-[#238A91]" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-ef-text">
                      Team Discussion & Notes ({task.comments.length})
                    </h3>
                    <p className="text-xs text-ef-textMuted">
                      Collaborate and post status updates with your team
                    </p>
                  </div>
                </div>
              </div>

              {/* Comments List */}
              <div className="space-y-3">
                {task.comments.length === 0 ? (
                  <p className="text-xs text-ef-textMuted italic py-2">
                    No comments yet. Start the conversation!
                  </p>
                ) : (
                  task.comments.map((comm) => {
                    const authorName = comm.authorName || "Team Member";
                    const createdDate = new Date(comm.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    });
                    return (
                      <div
                        key={comm.id}
                        className="p-3.5 rounded-xl bg-ef-surfaceSecondary/70 border border-ef-border/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-ef-text">{authorName}</span>
                          </div>
                          <span className="text-[11px] text-ef-textMuted">{createdDate}</span>
                        </div>
                        <p className="text-xs text-ef-text leading-relaxed whitespace-pre-wrap">
                          {comm.comment}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Comment Form */}
              <form onSubmit={handleAddComment} className="space-y-2 pt-2 border-t border-ef-border/60">
                <textarea
                  rows={3}
                  placeholder="Share a progress update, question, or note..."
                  value={newCommentContent}
                  onChange={(e) => setNewCommentContent(e.target.value)}
                  className="w-full p-3 text-xs rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={commentSubmitting || !newCommentContent.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Post Comment</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Sidebar: 1 span */}
          <div className="space-y-6">
            {/* Metadata Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs space-y-3 text-xs">
              <h3 className="font-display font-bold text-xs text-ef-text uppercase tracking-wider pb-2 border-b border-ef-border">
                Task Attributes
              </h3>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-ef-textMuted">Due Date</span>
                  <span
                    className={`font-semibold ${
                      isOverdue ? "text-[#B4232A]" : "text-ef-text"
                    }`}
                  >
                    {task.dueDate
                      ? new Date(task.dueDate).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "Not set"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-ef-textMuted">Estimated Work</span>
                  <span className="font-semibold text-ef-text">
                    {task.estimatedHours ? `${task.estimatedHours} hrs` : "Unspecified"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-ef-textMuted">Created By</span>
                  <span className="font-semibold text-ef-text">
                    {task.creatorName || "Organizer"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-ef-textMuted">Created Date</span>
                  <span className="font-semibold text-ef-text">
                    {new Date(task.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Assignees Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#176B63]" />
                  <h3 className="font-display font-bold text-xs text-ef-text uppercase tracking-wider">
                    Assignees ({task.assignments.length})
                  </h3>
                </div>

                <button
                  onClick={() => setIsAssignModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B63] hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Assign</span>
                </button>
              </div>

              <div className="space-y-2">
                {task.assignments.length === 0 ? (
                  <p className="text-xs text-ef-textMuted italic py-1">No assignees yet.</p>
                ) : (
                  task.assignments.map((assignee) => (
                    <div
                      key={assignee.id}
                      className="p-2.5 rounded-xl bg-ef-surfaceSecondary/60 border border-ef-border/60 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <span className="font-bold text-ef-text">
                          {assignee.memberName}
                        </span>
                        <div className="text-[10px] text-ef-textMuted flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-white border border-ef-border font-medium">
                            {assignee.memberRole || "ASSIGNED"}
                          </span>
                          <span>{assignee.memberEmail}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleRemoveAssignee(assignee.universityMembershipId)}
                        className="p-1 text-ef-textMuted hover:text-[#B4232A]"
                        title="Remove assignee"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Task Dependencies Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-[#4C52A3]" />
                  <h3 className="font-display font-bold text-xs text-ef-text uppercase tracking-wider">
                    Dependencies
                  </h3>
                </div>

                <button
                  onClick={() => setIsDepModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C52A3] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Dependency</span>
                </button>
              </div>

              {/* Prerequisites */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                  Prerequisites (Depends On):
                </span>
                {task.dependencies.length === 0 ? (
                  <p className="text-xs text-ef-textMuted italic">No prerequisites.</p>
                ) : (
                  task.dependencies.map((dep) => (
                    <div
                      key={dep.id}
                      className="p-2 rounded-lg bg-ef-surfaceSecondary/60 border border-ef-border/60 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5 truncate pr-2">
                        <Link
                          href={`/events/${eventId}/tasks/${dep.dependsOnTaskId}`}
                          className="font-bold text-ef-text hover:text-[#176B63] truncate block"
                        >
                          {dep.dependsOnTaskTitle}
                        </Link>
                        <div className="text-[10px] flex items-center gap-1.5">
                          <span className="font-medium text-ef-textMuted">[{dep.dependencyType}]</span>
                          <span
                            className={`font-semibold ${
                              dep.dependsOnTaskStatus === TaskStatus.COMPLETED
                                ? "text-[#1B6E4A]"
                                : "text-[#E05828]"
                            }`}
                          >
                            {dep.dependsOnTaskStatus}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleRemoveDependency(dep.id)}
                        className="p-1 text-ef-textMuted hover:text-[#B4232A]"
                        title="Remove dependency"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Dependent Tasks */}
              <div className="space-y-1.5 pt-2 border-t border-ef-border/40">
                <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                  Dependent Tasks (Blocks):
                </span>
                {task.dependents.length === 0 ? (
                  <p className="text-xs text-ef-textMuted italic">No downstream tasks blocked.</p>
                ) : (
                  task.dependents.map((dep) => {
                    const downstreamTask = allEventTasks.find((t) => t.id === dep.taskId);
                    const title = downstreamTask ? downstreamTask.title : `Task #${dep.taskId.slice(0, 8)}`;
                    const status = downstreamTask ? downstreamTask.status : "PENDING";
                    return (
                      <div
                        key={dep.id}
                        className="p-2 rounded-lg bg-ef-surfaceSecondary/60 border border-ef-border/60 text-xs"
                      >
                        <Link
                          href={`/events/${eventId}/tasks/${dep.taskId}`}
                          className="font-bold text-ef-text hover:text-[#176B63] truncate block"
                        >
                          {title}
                        </Link>
                        <span className="text-[10px] text-ef-textMuted">Status: {status}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Override Modal for Completing with Incomplete Checklist */}
        {isOverrideModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-[20px] bg-white border border-ef-border shadow-xl p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center gap-2 text-[#E05828]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-display font-bold text-base text-ef-text">
                  Incomplete Checklist Warning
                </h3>
              </div>

              <p className="text-xs text-ef-textMuted leading-relaxed">
                This task contains incomplete checklist items. To mark it as Completed, an organizer
                override reason is required for institutional audit compliance.
              </p>

              <div className="space-y-1">
                <label className="font-semibold text-xs text-ef-text">
                  Override Justification <span className="text-[#B4232A]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Remaining items handled by stage supervisor directly on-site..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOverrideModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-ef-border text-xs font-semibold text-ef-text"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!overrideReason.trim()}
                  onClick={() => {
                    setIsOverrideModalOpen(false);
                    handleTransition(TaskStatus.COMPLETED, overrideReason.trim());
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#1B6E4A] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  Confirm Completion
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cancel Task Modal */}
        {isCancelModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-[20px] bg-white border border-ef-border shadow-xl p-6 space-y-4 animate-in fade-in zoom-in-95">
              <h3 className="font-display font-bold text-base text-ef-text">Cancel Task</h3>
              <p className="text-xs text-ef-textMuted">
                Are you sure you want to cancel this task? Please provide an institutional reason.
              </p>

              <div className="space-y-1">
                <label className="font-semibold text-xs text-ef-text">Cancellation Reason</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Scope changed or task superseded by venue booking..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden focus:border-[#176B63]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCancelModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-ef-border text-xs font-semibold text-ef-text"
                >
                  Keep Task
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCancelModalOpen(false);
                    handleTransition(TaskStatus.CANCELLED, cancelReason.trim() || undefined);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#B4232A] text-white text-xs font-semibold hover:opacity-90"
                >
                  Confirm Cancellation
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Assign Member Modal */}
        {isAssignModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-[20px] bg-white border border-ef-border shadow-xl p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-2 border-b border-ef-border">
                <h3 className="font-display font-bold text-base text-ef-text">Assign Member</h3>
                <button
                  onClick={() => setIsAssignModalOpen(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAssignMember} className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Select Eligible Member</label>
                  <select
                    required
                    value={selectedMembershipId}
                    onChange={(e) => setSelectedMembershipId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden"
                  >
                    <option value="">-- Choose Member --</option>
                    {eligibleMembers
                      .filter((m) => !task.assignments.some((a) => a.universityMembershipId === m.membershipId))
                      .map((m) => (
                        <option key={m.membershipId} value={m.membershipId}>
                          {m.fullName} ({m.role})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Assignment Role</label>
                  <input
                    type="text"
                    value={assignRole}
                    onChange={(e) => setAssignRole(e.target.value)}
                    placeholder="e.g. PRIMARY, VOLUNTEER, LEAD, REVIEWER"
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-ef-border font-semibold text-ef-text"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assignSubmitting || !selectedMembershipId}
                    className="px-4 py-1.5 rounded-lg bg-[#176B63] text-white font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {assignSubmitting ? "Assigning..." : "Assign"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Add Dependency Modal */}
        {isDepModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-[20px] bg-white border border-ef-border shadow-xl p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-2 border-b border-ef-border">
                <h3 className="font-display font-bold text-base text-ef-text">Add Prerequisite Dependency</h3>
                <button
                  onClick={() => setIsDepModalOpen(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddDependency} className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Prerequisite Task (Must happen first)</label>
                  <select
                    required
                    value={selectedDependsOnTaskId}
                    onChange={(e) => setSelectedDependsOnTaskId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden"
                  >
                    <option value="">-- Choose Task --</option>
                    {allEventTasks
                      .filter((t) => !task.dependencies.some((d) => d.dependsOnTaskId === t.id))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.status})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-ef-text">Dependency Relation</label>
                  <select
                    value={depType}
                    onChange={(e) => setDepType(e.target.value as TaskDependencyType)}
                    className="w-full px-3 py-2 rounded-xl bg-ef-surfaceSecondary border border-ef-border focus:outline-hidden"
                  >
                    <option value={TaskDependencyType.FINISH_TO_START}>
                      Finish to Start (Prerequisite must be COMPLETED before this starts)
                    </option>
                    <option value={TaskDependencyType.START_TO_START}>
                      Start to Start (Prerequisite must start before this starts)
                    </option>
                    <option value={TaskDependencyType.FINISH_TO_FINISH}>
                      Finish to Finish (Prerequisite must be COMPLETED before this completes)
                    </option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsDepModalOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-ef-border font-semibold text-ef-text"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={depSubmitting || !selectedDependsOnTaskId}
                    className="px-4 py-1.5 rounded-lg bg-[#4C52A3] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {depSubmitting ? "Linking..." : "Add Dependency"}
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
