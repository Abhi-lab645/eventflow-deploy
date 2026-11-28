"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProposalDetailDto, ProposalReadinessDto } from "@eventflow/shared";
import { proposalsClient, UpdateProposalPayload, ProposalDocumentItem } from "@/lib/proposals/client";
import {
  FileText,
  Target,
  IndianRupee,
  Calendar,
  Paperclip,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Save,
  AlertTriangle,
  Upload,
  Trash2,
} from "lucide-react";

interface ProposalBuilderProps {
  proposal: ProposalDetailDto;
  readiness?: ProposalReadinessDto;
  onRefresh?: () => Promise<void>;
  isReadOnly?: boolean;
}

export const ProposalBuilder: React.FC<ProposalBuilderProps> = ({
  proposal,
  readiness,
  onRefresh,
  isReadOnly = false,
}) => {
  const router = useRouter();

  // Steps
  const steps = [
    { id: 1, title: "Overview", icon: FileText, desc: "Title & rationale" },
    { id: 2, title: "Objectives", icon: Target, desc: "Outcomes & value" },
    { id: 3, title: "Budget", icon: IndianRupee, desc: "Financial estimates" },
    { id: 4, title: "Schedule", icon: Calendar, desc: "Agenda & timeline" },
    { id: 5, title: "Documents", icon: Paperclip, desc: "Supporting files" },
    { id: 6, title: "Review", icon: CheckCircle2, desc: "Readiness & submit" },
  ];

  const [activeStep, setActiveStep] = useState(1);

  // Form Fields
  const [title, setTitle] = useState(proposal.title);
  const [rationale, setRationale] = useState(proposal.rationale || "");
  const [expectedOutcomes, setExpectedOutcomes] = useState(proposal.expectedOutcomes || "");
  // Budget in Rupees for intuitive input (paise / 100)
  const initialRupees = (Number(proposal.estimatedBudgetPaise) / 100).toString();
  const [budgetRupees, setBudgetRupees] = useState(initialRupees);
  const [changesSummary, setChangesSummary] = useState("");

  // Documents state
  const [documents, setDocuments] = useState<ProposalDocumentItem[]>([]);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocUrl, setNewDocUrl] = useState("");

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Save changes handler
  const handleSave = async (customSummary?: string) => {
    if (isReadOnly) return;
    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const budgetPaise = Math.round(Number(budgetRupees || "0") * 100).toString();
      const payload: UpdateProposalPayload = {
        title: title.trim(),
        rationale: rationale.trim() || undefined,
        expectedOutcomes: expectedOutcomes.trim() || undefined,
        estimatedBudgetPaise: budgetPaise,
        changesSummary: customSummary || changesSummary.trim() || "Updated proposal draft content",
        expectedVersion: proposal.currentVersionNumber,
      };

      await proposalsClient.updateProposal(proposal.id, payload);
      setSaveSuccess(true);
      setChangesSummary("");
      if (onRefresh) await onRefresh();
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to save proposal revisions.");
    } finally {
      setIsSaving(false);
    }
  };

  // Document add handler
  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocUrl.trim() || isReadOnly) return;

    try {
      const doc = await proposalsClient.attachDocument(proposal.id, {
        title: newDocTitle.trim(),
        fileUrl: newDocUrl.trim(),
        category: "PROPOSAL_ATTACHMENT",
      });
      setDocuments((prev) => [...prev, doc]);
      setNewDocTitle("");
      setNewDocUrl("");
      if (onRefresh) await onRefresh();
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to attach document.");
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (isReadOnly) return;
    try {
      await proposalsClient.detachDocument(proposal.id, docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (onRefresh) await onRefresh();
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to remove document.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Step Rail Navigation */}
      <div className="bg-white rounded-xl border border-[#E2E7EB] p-3 sm:p-4 shadow-xs overflow-x-auto">
        <div className="flex items-center justify-between min-w-[620px] gap-2">
          {steps.map((s, idx) => {
            const Icon = s.icon;
            const isActive = activeStep === s.id;
            const isCompleted = activeStep > s.id;

            return (
              <React.Fragment key={s.id}>
                <button
                  type="button"
                  onClick={() => setActiveStep(s.id)}
                  className={`flex items-center gap-3 p-2 rounded-xl transition-all text-left ${
                    isActive
                      ? "bg-[#F5EDF6] text-[#71357B] font-bold ring-1 ring-[#71357B]"
                      : isCompleted
                      ? "text-[#1B6E4A] hover:bg-[#F8FAF9]"
                      : "text-[#627080] hover:bg-[#F0F3F5]"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? "bg-[#71357B] text-white"
                        : isCompleted
                        ? "bg-[#EBF7F0] text-[#1B6E4A]"
                        : "bg-[#F0F3F5] text-[#8E9CA8]"
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="text-xs font-semibold leading-tight">{s.title}</div>
                    <div className="text-[10px] text-[#8E9CA8] hidden sm:block">{s.desc}</div>
                  </div>
                </button>
                {idx < steps.length - 1 && (
                  <div className="w-6 h-0.5 bg-[#E2E7EB] shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Save Notification / Errors */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-[#FEF1EC] border border-[#FBCDC0] text-xs text-[#E05828] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-[#EBF7F0] border border-[#BFE5CE] text-xs text-[#1B6E4A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Draft saved successfully. New immutable revision logged.</span>
        </div>
      )}

      {/* Form Body By Step */}
      <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 sm:p-7 shadow-xs">
        {/* STEP 1: OVERVIEW */}
        {activeStep === 1 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 1: Event Proposal Overview</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Define the proposal title, strategic rationale, and alignment with academic goals.
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-[#202A35] block mb-1">
                Proposal Title <span className="text-[#E05828]">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={isReadOnly}
                placeholder="e.g., Annual Tech Symposium & Hackathon 2026 Proposal"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] focus:border-transparent outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#202A35] block mb-1">
                Academic & Institutional Rationale <span className="text-[#E05828]">*</span>
              </label>
              <textarea
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                disabled={isReadOnly}
                rows={5}
                placeholder="Describe why this event should be approved, its academic relevance, target university cohort, and faculty mentorship..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] focus:border-transparent outline-none resize-y"
              />
              <p className="text-[11px] text-[#8E9CA8] mt-1">Minimum 20 characters recommended.</p>
            </div>
          </div>
        )}

        {/* STEP 2: OBJECTIVES */}
        {activeStep === 2 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 2: Objectives & Expected Outcomes</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Outline tangible metrics, student participation goals, and skill outcomes.
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-[#202A35] block mb-1">
                Expected Outcomes & Deliverables <span className="text-[#E05828]">*</span>
              </label>
              <textarea
                value={expectedOutcomes}
                onChange={(e) => setExpectedOutcomes(e.target.value)}
                disabled={isReadOnly}
                rows={6}
                placeholder="List measurable deliverables (e.g. 150 student attendees, 30 prototype project submissions, 2 industry keynote addresses, open-source repositories created)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] focus:border-transparent outline-none resize-y"
              />
            </div>
          </div>
        )}

        {/* STEP 3: BUDGET */}
        {activeStep === 3 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 3: Financial & Budget Estimates</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Provide estimated funding requirements for logistics, catering, honorariums, and AV equipment.
              </p>
            </div>

            <div className="max-w-md">
              <label className="text-xs font-bold text-[#202A35] block mb-1">
                Estimated Total Budget (INR ₹) <span className="text-[#E05828]">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-xs text-[#8E9CA8] font-semibold">₹</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={budgetRupees}
                  onChange={(e) => setBudgetRupees(e.target.value)}
                  disabled={isReadOnly}
                  placeholder="50000"
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] focus:border-transparent outline-none font-semibold"
                />
              </div>
              <p className="text-[11px] text-[#8E9CA8] mt-1.5">
                Paise equivalent: {(Number(budgetRupees || "0") * 100).toLocaleString()} paise
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FEF8EC] border border-[#FBE4B5] text-xs text-[#9A680C]">
              <p className="font-semibold mb-1">Financial Governance Notice</p>
              <p className="leading-relaxed text-[11px]">
                Budget estimates over ₹25,000 will require administrative bursar approval in governance stage. Ensure itemized quotations are ready.
              </p>
            </div>
          </div>
        )}

        {/* STEP 4: SCHEDULE */}
        {activeStep === 4 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 4: Schedule & Key Execution Plan</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Review the timeline and sessions defined in the parent event workspace.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5] text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#1B6E4A] mb-1">
                <Calendar className="w-4 h-4" />
                <span>Connected Event Schedule</span>
              </div>
              <p className="text-[#627080] leading-relaxed">
                Agenda items, keynote sessions, and workshop timelines configured in the Event Schedule workspace are automatically bundled into the proposal dossier.
              </p>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => router.push(`/events/${proposal.eventId}/schedule`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#71357B] hover:underline"
                >
                  <span>Open Event Schedule Builder</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: DOCUMENTS */}
        {activeStep === 5 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 5: Supporting Documents & Compliance</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Attach sponsorship approvals, faculty advisor recommendation letters, or budget spreadsheets.
              </p>
            </div>

            {!isReadOnly && (
              <form onSubmit={handleAddDocument} className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] space-y-3">
                <div className="text-xs font-bold text-[#202A35]">Attach Supporting File / Document</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Document Title (e.g., Faculty Recommendation)"
                    className="px-3 py-2 rounded-lg border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] outline-none"
                  />
                  <input
                    type="url"
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="Document URL / Cloud Storage Link"
                    className="px-3 py-2 rounded-lg border border-[#E2E7EB] text-xs text-[#202A35] focus:ring-2 focus:ring-[#71357B] outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!newDocTitle.trim() || !newDocUrl.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#71357B] text-white font-semibold text-xs disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Attach Document</span>
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {documents.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#627080] border border-dashed border-[#E2E7EB] rounded-xl">
                  No documents attached yet. Documents strengthen your proposal approval chances.
                </div>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-[#E2E7EB] bg-white text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Paperclip className="w-4 h-4 text-[#71357B]" />
                      <a
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[#202A35] hover:underline"
                      >
                        {doc.title}
                      </a>
                    </div>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="text-[#E05828] hover:text-[#C53030] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* STEP 6: REVIEW */}
        {activeStep === 6 && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Step 6: Review & Final Readiness</h3>
              <p className="text-xs text-[#627080] mt-0.5">
                Verify that all sections are populated and ready for institutional submission.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#E2E7EB] bg-[#F8FAF9]">
                <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                  Proposal Title
                </span>
                <span className="font-bold text-[#202A35] text-sm">{title}</span>
              </div>
              <div className="p-4 rounded-xl border border-[#E2E7EB] bg-[#F8FAF9]">
                <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                  Estimated Budget
                </span>
                <span className="font-bold text-[#202A35] text-sm">
                  ₹{Number(budgetRupees || "0").toLocaleString()}
                </span>
              </div>
            </div>

            {readiness && (
              <div className="p-4 rounded-xl border border-[#E2E7EB] bg-white text-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-[#202A35]">Readiness Score</span>
                  <span className="font-bold text-[#71357B]">{readiness.completionPercentage}%</span>
                </div>
                <div className="w-full h-2 bg-[#F0F3F5] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#71357B] rounded-full transition-all"
                    style={{ width: `${readiness.completionPercentage}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Button Bar */}
        <div className="mt-8 pt-5 border-t border-[#E2E7EB] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {activeStep > 1 && (
              <button
                type="button"
                onClick={() => setActiveStep((prev) => prev - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E2E7EB] text-xs font-semibold text-[#627080] hover:bg-[#F0F3F5] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
            )}

            {activeStep < 6 && (
              <button
                type="button"
                onClick={() => setActiveStep((prev) => prev + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#202A35] hover:bg-[#121820] text-white text-xs font-semibold transition-colors"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isReadOnly && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-[#71357B] hover:bg-[#5C2B64] text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50 cursor-pointer active:scale-[0.99]"
            >
              {isSaving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Saving Revision...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Draft Revision (v{proposal.currentVersionNumber}.0)</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
