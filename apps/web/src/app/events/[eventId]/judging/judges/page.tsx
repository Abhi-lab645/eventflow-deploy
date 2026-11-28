"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Users,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  ArrowLeft,
  X,
  AlertCircle,
  Sliders,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { JudgeAssignmentDto, JudgingRubricDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function JudgeAssignmentsPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [judges, setJudges] = useState<JudgeAssignmentDto[]>([]);
  const [rubrics, setRubrics] = useState<JudgingRubricDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [judgeMembershipId, setJudgeMembershipId] = useState("");
  const [selectedRubricId, setSelectedRubricId] = useState("");
  const [trackOrCategory, setTrackOrCategory] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isOrganizer =
    principal?.roles?.includes("ORGANIZER") ||
    principal?.roles?.includes("ADMIN") ||
    principal?.roles?.includes("UNIVERSITY_ADMIN") ||
    principal?.permissions?.includes("event.update");

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [eventData, judgesData, rubricsData] = await Promise.all([
          eventsClient.getEvent(eventId),
          judgingClient.listJudges(eventId),
          judgingClient.listRubrics(eventId),
        ]);
        setEvent(eventData);
        setJudges(judgesData);
        setRubrics(rubricsData);
        if (rubricsData.length > 0) {
          const active = rubricsData.find((r: JudgingRubricDto) => r.isActive);
          setSelectedRubricId(active ? active.id : rubricsData[0]!.id);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load judge roster");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId]);

  const handleOpenAssign = () => {
    setJudgeMembershipId("");
    setTrackOrCategory("");
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleAssignJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!judgeMembershipId.trim()) {
      setFormError("Judge membership ID is required.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);

      const assigned = await judgingClient.assignJudge(eventId, {
        judgeMembershipId: judgeMembershipId.trim(),
        rubricId: selectedRubricId || undefined,
        trackOrCategory: trackOrCategory.trim() || undefined,
      });

      setJudges([...judges, assigned]);
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || "Failed to assign judge");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveJudge = async (assignmentId: string) => {
    if (!confirm("Remove this judge from the evaluation panel?")) return;
    try {
      await judgingClient.removeJudge(eventId, assignmentId);
      setJudges(judges.filter((j) => j.id !== assignmentId));
    } catch (err: any) {
      alert(err.message || "Failed to remove judge");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Judge Roster...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="competition" canEdit={isOrganizer} />}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href={`/events/${eventId}/competition`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Competition Hub</span>
            </Link>
            <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2">
              <Users className="w-6 h-6 text-ef-teal" />
              <span>Evaluation Panel & Judge Workload</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Appoint faculty, industry mentors, and alumni judges. Track scoring progress across submissions.
            </p>
          </div>

          {isOrganizer && (
            <button
              onClick={handleOpenAssign}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Assign New Judge</span>
            </button>
          )}
        </div>

        {/* Judges Roster Table */}
        {judges.length === 0 ? (
          <div className="bg-ef-surface border border-dashed border-ef-border rounded-[18px] p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-ef-lavender flex items-center justify-center text-ef-lavenderFg mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-ef-text">No Judges Appointed</h3>
            <p className="text-xs text-ef-textMuted max-w-md mx-auto">
              Assign university faculty or industry mentors to evaluate project submissions against rubrics.
            </p>
            {isOrganizer && (
              <button
                onClick={handleOpenAssign}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
              >
                <Plus className="w-4 h-4" />
                <span>Assign First Judge</span>
              </button>
            )}
          </div>
        ) : (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] overflow-hidden shadow-xs">
            <div className="p-4 sm:p-5 border-b border-ef-border flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-ef-text">Appointed Judges ({judges.length})</h3>
                <p className="text-xs text-ef-textMuted">Evaluation panel members and workload completion.</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ef-border text-ef-textMuted font-semibold bg-ef-canvas/50">
                    <th className="py-3 px-4">Judge Name & Email</th>
                    <th className="py-3 px-4">Assigned Rubric</th>
                    <th className="py-3 px-4">Track / Category</th>
                    <th className="py-3 px-4">Workload Progress</th>
                    <th className="py-3 px-4 w-28 text-center">Status</th>
                    {isOrganizer && <th className="py-3 px-4 w-20 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {judges.map((j) => {
                    const total = j.assignedSubmissionsCount || 0;
                    const completed = j.completedEvaluationsCount || 0;
                    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

                    return (
                      <tr key={j.id} className="hover:bg-ef-canvas/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-ef-text flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-ef-teal" />
                            <span>{j.judgeName}</span>
                          </div>
                          <span className="text-[11px] text-ef-textMuted block font-mono">
                            {j.judgeEmail}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-ef-text">
                          {j.rubricName || "General Rubric"}
                        </td>
                        <td className="py-3.5 px-4 text-ef-textMuted">
                          {j.trackOrCategory || "All Tracks"}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1 max-w-[180px]">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-ef-text">
                                {completed} / {total} scored
                              </span>
                              <span className="font-mono text-ef-textMuted">{percent}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-ef-border overflow-hidden">
                              <div
                                className="h-full bg-ef-teal rounded-full transition-all"
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              j.status === "ACTIVE"
                                ? "bg-ef-sage text-ef-teal border border-ef-teal/20"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {j.status}
                          </span>
                        </td>
                        {isOrganizer && (
                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() => handleRemoveJudge(j.id)}
                              className="p-1.5 rounded-lg text-ef-textMuted hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Unassign Judge"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Conflict of Interest Advisory Card */}
        <div className="p-4 rounded-xl border border-ef-border bg-ef-surface flex items-start gap-3 shadow-xs">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-ef-text">Strict Conflict of Interest Governance</h4>
            <p className="text-xs text-ef-textMuted leading-relaxed">
              University competition policy strictly prohibits judges from evaluating any project where they are a
              registered participant or team member. The platform enforces this constraint at the database layer.
            </p>
          </div>
        </div>

        {/* Assign Judge Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-ef-border pb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-ef-teal" />
                  <h3 className="font-display font-bold text-lg text-ef-text">Assign Judge</h3>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleAssignJudge} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ef-text">
                    Judge University Membership ID *
                  </label>
                  <input
                    type="text"
                    value={judgeMembershipId}
                    onChange={(e) => setJudgeMembershipId(e.target.value)}
                    placeholder="e.g. 123e4567-e89b-12d3-a456-426614174000"
                    className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal font-mono"
                    required
                  />
                  <p className="text-[11px] text-ef-textMuted">
                    Enter the university membership UUID of the appointed faculty or mentor.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ef-text">Assign Rubric</label>
                  <select
                    value={selectedRubricId}
                    onChange={(e) => setSelectedRubricId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal"
                  >
                    <option value="">Default (Event Active Rubric)</option>
                    {rubrics.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.maxScore} pts)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ef-text">Track / Category (Optional)</label>
                  <input
                    type="text"
                    value={trackOrCategory}
                    onChange={(e) => setTrackOrCategory(e.target.value)}
                    placeholder="e.g. AI / Autonomous Robotics"
                    className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover disabled:opacity-50"
                  >
                    {submitting ? "Assigning..." : "Assign Judge"}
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
