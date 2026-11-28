"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Sliders,
  Plus,
  Trash2,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  ArrowLeft,
  X,
  Edit2,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { JudgingRubricDto, CreateJudgingRubricInput } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function JudgingRubricsPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [rubrics, setRubrics] = useState<JudgingRubricDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [selectedRubricId, setSelectedRubricId] = useState<string | null>(null);

  // Form Fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [maxScore, setMaxScore] = useState(100);
  const [isActive, setIsActive] = useState(true);
  const [criteria, setCriteria] = useState<
    Array<{ name: string; description: string; maxPoints: number; weight: number }>
  >([
    { name: "Technical Execution & Architecture", description: "Code quality and depth of engineering", maxPoints: 40, weight: 40 },
    { name: "Design & User Experience", description: "Intuitive flow, responsiveness, and accessibility", maxPoints: 30, weight: 30 },
    { name: "Innovation & Practical Impact", description: "Novelty of approach and real-world viability", maxPoints: 30, weight: 30 },
  ]);
  const [saving, setSaving] = useState(false);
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
        const [eventData, rubricsData] = await Promise.all([
          eventsClient.getEvent(eventId),
          judgingClient.listRubrics(eventId),
        ]);
        setEvent(eventData);
        setRubrics(rubricsData);
      } catch (err: any) {
        setError(err.message || "Failed to load judging rubrics");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId]);

  const handleOpenCreate = () => {
    setModalMode("create");
    setSelectedRubricId(null);
    setName("");
    setDescription("");
    setMaxScore(100);
    setIsActive(true);
    setCriteria([
      { name: "Technical Complexity", description: "Quality and depth of implementation", maxPoints: 40, weight: 40 },
      { name: "Design & UX", description: "Polish, aesthetics, and usability", maxPoints: 30, weight: 30 },
      { name: "Innovation & Viability", description: "Originality and market impact", maxPoints: 30, weight: 30 },
    ]);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (r: JudgingRubricDto) => {
    if (r.isLocked) return;
    setModalMode("edit");
    setSelectedRubricId(r.id);
    setName(r.name);
    setDescription(r.description || "");
    setMaxScore(r.maxScore);
    setIsActive(r.isActive);
    setCriteria(
      (r.criteria || []).map((c) => ({
        name: c.name,
        description: c.description || "",
        maxPoints: c.maxPoints,
        weight: c.weight,
      }))
    );
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleAddCriterion = () => {
    setCriteria([
      ...criteria,
      { name: "", description: "", maxPoints: 20, weight: 20 },
    ]);
  };

  const handleRemoveCriterion = (idx: number) => {
    if (criteria.length <= 1) return;
    setCriteria(criteria.filter((_, i) => i !== idx));
  };

  const handleCriterionChange = (
    index: number,
    field: "name" | "description" | "maxPoints" | "weight",
    value: any
  ) => {
    const updated = [...criteria];
    const item = { ...updated[index]! };
    if (field === "maxPoints" || field === "weight") {
      item[field] = Number(value);
    } else {
      item[field] = String(value);
    }
    updated[index] = item;
    setCriteria(updated);
  };

  const totalWeight = criteria.reduce((sum, c) => sum + (c.weight || 0), 0);

  const handleSaveRubric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Rubric name is required.");
      return;
    }
    if (criteria.length === 0) {
      setFormError("At least one evaluation criterion is required.");
      return;
    }
    for (const c of criteria) {
      if (!c.name.trim()) {
        setFormError("Every criterion must have a name.");
        return;
      }
      if (c.maxPoints <= 0 || c.weight <= 0) {
        setFormError("Points and weights must be positive numbers.");
        return;
      }
    }

    try {
      setSaving(true);
      setFormError(null);

      if (modalMode === "create") {
        const input: CreateJudgingRubricInput = {
          name: name.trim(),
          description: description.trim() || undefined,
          maxScore: Number(maxScore),
          isActive,
          criteria: criteria.map((c, i) => ({
            name: c.name.trim(),
            description: c.description.trim() || undefined,
            maxPoints: c.maxPoints,
            weight: c.weight,
            sequenceOrder: i + 1,
          })),
        };
        const created = await judgingClient.createRubric(eventId, input);
        setRubrics([created, ...rubrics.map((r) => (isActive ? { ...r, isActive: false } : r))]);
      } else if (selectedRubricId) {
        const updated = await judgingClient.updateRubric(eventId, selectedRubricId, {
          name: name.trim(),
          description: description.trim() || undefined,
          maxScore: Number(maxScore),
          isActive,
          criteria: criteria.map((c, i) => ({
            name: c.name.trim(),
            description: c.description.trim() || undefined,
            maxPoints: c.maxPoints,
            weight: c.weight,
            sequenceOrder: i + 1,
          })),
        });
        setRubrics(
          rubrics.map((r) =>
            r.id === selectedRubricId
              ? updated
              : isActive
              ? { ...r, isActive: false }
              : r
          )
        );
      }

      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || "Failed to save rubric");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRubric = async (rubricId: string) => {
    if (!confirm("Are you sure you want to delete this rubric?")) return;
    try {
      await judgingClient.deleteRubric(eventId, rubricId);
      setRubrics(rubrics.filter((r) => r.id !== rubricId));
    } catch (err: any) {
      alert(err.message || "Failed to delete rubric");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Rubrics Workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="competition" canEdit={isOrganizer} />}

        {/* Workspace Breadcrumbs & Top Bar */}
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
              <Sliders className="w-6 h-6 text-ef-teal" />
              <span>Judging Rubrics & Evaluation Criteria</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Define transparent, weighted criteria used by judges to evaluate participant submissions.
            </p>
          </div>

          {isOrganizer && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Rubric</span>
            </button>
          )}
        </div>

        {/* Rubrics Listing */}
        {rubrics.length === 0 ? (
          <div className="bg-ef-surface border border-dashed border-ef-border rounded-[18px] p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-ef-sage flex items-center justify-center text-ef-teal mx-auto">
              <Sliders className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-ef-text">No Rubrics Configured</h3>
            <p className="text-xs text-ef-textMuted max-w-md mx-auto">
              Create an evaluation rubric with weighted criteria so judges can begin scoring submissions.
            </p>
            {isOrganizer && (
              <button
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
              >
                <Plus className="w-4 h-4" />
                <span>Build First Rubric</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {rubrics.map((r) => (
              <div
                key={r.id}
                className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-ef-border pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-display font-bold text-lg text-ef-text">{r.name}</h3>
                      {r.isActive && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-ef-sage text-ef-teal border border-ef-teal/20">
                          Active Rubric
                        </span>
                      )}
                      {r.isLocked ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <Lock className="w-3 h-3" />
                          <span>Locked (Scores Recorded)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-surfaceSecondary text-ef-textMuted">
                          <Unlock className="w-3 h-3" />
                          <span>Draft (Editable)</span>
                        </span>
                      )}
                    </div>
                    {r.description && (
                      <p className="text-xs text-ef-textMuted max-w-2xl">{r.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <div className="text-right mr-3">
                      <span className="text-xs text-ef-textMuted block">Scale</span>
                      <span className="font-mono font-bold text-sm text-ef-text">0–{r.maxScore} pts</span>
                    </div>

                    {isOrganizer && !r.isLocked && (
                      <>
                        <button
                          onClick={() => handleOpenEdit(r)}
                          className="p-2 rounded-lg hover:bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text transition-colors"
                          title="Edit Rubric"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRubric(r.id)}
                          className="p-2 rounded-lg hover:bg-red-50 text-ef-textMuted hover:text-red-600 transition-colors"
                          title="Delete Rubric"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Criteria Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-ef-border text-ef-textMuted font-semibold">
                        <th className="py-2.5 px-3 w-12">#</th>
                        <th className="py-2.5 px-3">Evaluation Criterion</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3 w-28 text-right">Max Points</th>
                        <th className="py-2.5 px-3 w-28 text-right">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ef-border">
                      {(r.criteria ?? []).map((c, idx) => (
                        <tr key={c.id} className="hover:bg-ef-canvas/50 transition-colors">
                          <td className="py-3 px-3 font-mono font-bold text-ef-textMuted">
                            {c.sequenceOrder || idx + 1}
                          </td>
                          <td className="py-3 px-3 font-semibold text-ef-text">{c.name}</td>
                          <td className="py-3 px-3 text-ef-textMuted max-w-md">{c.description || "—"}</td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-ef-text">
                            {c.maxPoints} pts
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-ef-teal">
                            {c.weight}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create / Edit Rubric Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-2xl w-full p-6 shadow-xl space-y-5 my-8">
              <div className="flex items-center justify-between border-b border-ef-border pb-3">
                <div className="flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-ef-teal" />
                  <h3 className="font-display font-bold text-lg text-ef-text">
                    {modalMode === "create" ? "Build New Rubric" : "Edit Rubric"}
                  </h3>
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

              <form onSubmit={handleSaveRubric} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-ef-text">Rubric Name *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Hackathon Finalist Rubric"
                      className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-ef-text">Max Total Score</label>
                    <input
                      type="number"
                      value={maxScore}
                      onChange={(e) => setMaxScore(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ef-text">Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Instructions for judges..."
                    className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-ef-teal"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isActiveRubric"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded text-ef-teal focus:ring-ef-teal"
                  />
                  <label htmlFor="isActiveRubric" className="text-xs font-medium text-ef-text cursor-pointer">
                    Set as Active Rubric for this event (evaluations will use this rubric)
                  </label>
                </div>

                {/* Criteria List Builder */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-ef-text">
                        Evaluation Criteria
                      </h4>
                      <p className="text-[11px] text-ef-textMuted">
                        Weights are normalized proportionally in scoring formulas.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCriterion}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-ef-teal" />
                      <span>Add Criterion</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {criteria.map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-ef-border bg-ef-canvas space-y-2 relative"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ef-teal">#{idx + 1}</span>
                          {criteria.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCriterion(idx)}
                              className="text-ef-textMuted hover:text-red-500 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div className="sm:col-span-2 space-y-1">
                            <input
                              type="text"
                              value={c.name}
                              onChange={(e) => handleCriterionChange(idx, "name", e.target.value)}
                              placeholder="Criterion Name *"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal font-medium"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <input
                              type="number"
                              value={c.maxPoints}
                              onChange={(e) => handleCriterionChange(idx, "maxPoints", e.target.value)}
                              placeholder="Max Pts"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal"
                              title="Maximum Points"
                              min={1}
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <input
                              type="number"
                              value={c.weight}
                              onChange={(e) => handleCriterionChange(idx, "weight", e.target.value)}
                              placeholder="Weight"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal"
                              title="Weight Percentage"
                              min={1}
                              required
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={c.description}
                          onChange={(e) => handleCriterionChange(idx, "description", e.target.value)}
                          placeholder="Criterion description / guidelines for judges..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal text-ef-textMuted"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-ef-border">
                    <span className="text-ef-textMuted">Total Weight Sum:</span>
                    <span className="font-mono font-bold text-ef-text">{totalWeight}%</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover disabled:opacity-50"
                  >
                    {saving ? "Saving..." : modalMode === "create" ? "Save Rubric" : "Update Rubric"}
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
