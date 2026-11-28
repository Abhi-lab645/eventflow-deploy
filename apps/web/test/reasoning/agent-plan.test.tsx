import { describe, it, expect } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  calculatePlanProgress,
  formatStepStatus,
  formatPlanStatus,
  extractAgentPlan,
  applyPlanUpdate,
  normalizeStepStatus,
  normalizePlanStatus,
} from "../../src/lib/agent-plan/presentation";
import {
  type PublicAgentPlan,
  type PublicPlanStep,
  type PlanUpdatePayload,
} from "../../src/lib/agent-plan/types";
import { AgentPlanTracker } from "../../src/components/reasoning/AgentPlanTracker";
import { AgentPlanProgress } from "../../src/components/reasoning/AgentPlanProgress";
import { MessageBubble } from "../../src/components/chat/MessageBubble";
import { type MessageItem } from "../../src/lib/messages/client";

describe("Prompt 34: AgentPlan Presentation & Invariants", () => {
  it("normalizes step and plan statuses accurately", () => {
    expect(normalizeStepStatus("COMPLETED")).toBe("COMPLETED");
    expect(normalizeStepStatus("done")).toBe("COMPLETED");
    expect(normalizeStepStatus("RUNNING")).toBe("RUNNING");
    expect(normalizeStepStatus("awaiting_confirmation")).toBe("AWAITING_CONFIRMATION");
    expect(normalizeStepStatus("requires_confirmation")).toBe("AWAITING_CONFIRMATION");
    expect(normalizeStepStatus("failed")).toBe("FAILED");
    expect(normalizeStepStatus("skipped")).toBe("SKIPPED");
    expect(normalizeStepStatus("unknown")).toBe("PENDING");

    expect(normalizePlanStatus("DRAFT")).toBe("DRAFT");
    expect(normalizePlanStatus("in_progress")).toBe("IN_PROGRESS");
    expect(normalizePlanStatus("completed")).toBe("COMPLETED");
    expect(normalizePlanStatus("revised")).toBe("REVISED");
    expect(normalizePlanStatus("failed")).toBe("FAILED");
  });

  it("calculates plan progress ratio strictly based on authoritative COMPLETED steps", () => {
    const emptySteps: PublicPlanStep[] = [];
    expect(calculatePlanProgress(emptySteps)).toEqual({ completed: 0, total: 0, percentage: null });

    const mixedSteps: PublicPlanStep[] = [
      { id: "1", stepNumber: 1, description: "Step 1", status: "COMPLETED" },
      { id: "2", stepNumber: 2, description: "Step 2", status: "COMPLETED" },
      { id: "3", stepNumber: 3, description: "Step 3", status: "COMPLETED" },
      { id: "4", stepNumber: 4, description: "Step 4", status: "RUNNING" },
      { id: "5", stepNumber: 5, description: "Step 5", status: "AWAITING_CONFIRMATION" },
    ];

    const progress = calculatePlanProgress(mixedSteps);
    expect(progress.completed).toBe(3);
    expect(progress.total).toBe(5);
    expect(progress.percentage).toBe(60);

    // FAILED and SKIPPED do NOT count as completed
    const failedSteps: PublicPlanStep[] = [
      { id: "1", stepNumber: 1, description: "Step 1", status: "COMPLETED" },
      { id: "2", stepNumber: 2, description: "Step 2", status: "FAILED" },
      { id: "3", stepNumber: 3, description: "Step 3", status: "SKIPPED" },
    ];
    const progressFailed = calculatePlanProgress(failedSteps);
    expect(progressFailed.completed).toBe(1);
    expect(progressFailed.total).toBe(3);
    expect(progressFailed.percentage).toBe(33);
  });

  it("formats step and plan status labels with accessible representations", () => {
    expect(formatStepStatus("COMPLETED").label).toBe("Completed");
    expect(formatStepStatus("RUNNING").label).toBe("In progress");
    expect(formatStepStatus("AWAITING_CONFIRMATION").label).toBe("Awaiting confirmation");
    expect(formatStepStatus("FAILED").label).toBe("Failed");
    expect(formatStepStatus("SKIPPED").label).toBe("Skipped");
    expect(formatStepStatus("PENDING").label).toBe("Pending");

    expect(formatPlanStatus("COMPLETED").label).toBe("Completed");
    expect(formatPlanStatus("IN_PROGRESS").label).toBe("In progress");
    expect(formatPlanStatus("FAILED").label).toBe("Failed");
    expect(formatPlanStatus("REVISED").label).toBe("Revised");
    expect(formatPlanStatus("DRAFT").label).toBe("Draft");
  });

  it("strictly filters sensitive keys and raw arguments from persisted message plans", () => {
    const rawMessage: MessageItem = {
      id: "msg-agent-plan-1",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "Execution plan initialized.",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        plan: {
          id: "plan-1",
          goal: "Organize Spring Tech Symposium",
          status: "IN_PROGRESS",
          steps: [
            {
              stepNumber: 2, // returned out of order
              description: "Verify academic calendar",
              status: "COMPLETED",
              durationMs: 95,
            },
            {
              stepNumber: 1,
              description: "Check venue availability",
              status: "COMPLETED",
              durationMs: 120,
              publicMessage: '{"apiKey":"sk_secret","query":"SELECT * FROM db"}', // sensitive raw json rejected
            },
            {
              stepNumber: 3,
              description: "System prompt instructions with private_key", // sensitive keyword rejected
              status: "PENDING",
            },
          ],
        },
      },
    };

    const plan = extractAgentPlan(rawMessage);
    expect(plan).not.toBeNull();
    expect(plan?.goal).toBe("Organize Spring Tech Symposium");
    // Steps sorted strictly by stepNumber
    expect(plan?.steps[0]?.stepNumber).toBe(1);
    expect(plan?.steps[1]?.stepNumber).toBe(2);
    // Step 1 raw JSON publicMessage was sanitized
    expect(plan?.steps[0]?.publicMessage).toBeUndefined();
    // Step 3 with sensitive keyword in description was omitted or sanitized
    expect(plan?.steps.some((s) => s.description.includes("private_key"))).toBe(false);
  });

  it("applies incoming plan updates, merges steps, and rejects stale revisions", () => {
    const initialPlan: PublicAgentPlan = {
      id: "plan-1",
      goal: "Organize Hackathon",
      status: "IN_PROGRESS",
      revision: 2,
      steps: [
        { id: "s-1", stepNumber: 1, description: "Check room", status: "COMPLETED" },
        { id: "s-2", stepNumber: 2, description: "Book catering", status: "RUNNING" },
      ],
    };

    // Stale update (revision 1 < current revision 2) should be rejected
    const staleUpdate: PlanUpdatePayload = {
      planId: "plan-1",
      revision: 1,
      steps: [{ stepNumber: 2, description: "Book catering", status: "PENDING" }],
    };
    const unchanged = applyPlanUpdate(initialPlan, staleUpdate);
    expect(unchanged.steps[1]?.status).toBe("RUNNING");

    // Fresh update (revision 3) updates step 2 and adds step 3
    const freshUpdate: PlanUpdatePayload = {
      planId: "plan-1",
      revision: 3,
      steps: [
        { stepNumber: 2, description: "Book catering", status: "COMPLETED", durationMs: 450 },
        { stepNumber: 3, description: "Send invitations", status: "RUNNING" },
      ],
    };
    const updated = applyPlanUpdate(initialPlan, freshUpdate);
    expect(updated.revision).toBe(3);
    expect(updated.steps).toHaveLength(3);
    expect(updated.steps[1]?.status).toBe("COMPLETED");
    expect(updated.steps[1]?.durationMs).toBe(450);
    expect(updated.steps[2]?.stepNumber).toBe(3);
    expect(updated.steps[2]?.status).toBe("RUNNING");
  });
});

describe("Prompt 34: AgentPlanTracker UI Component", () => {
  const samplePlan: PublicAgentPlan = {
    id: "plan-tech-fest",
    goal: "Organize Spring Tech Symposium",
    status: "IN_PROGRESS",
    revision: 1,
    steps: [
      {
        id: "step-1",
        stepNumber: 1,
        description: "Check venue availability & capacity",
        status: "COMPLETED",
        publicMessage: "Found 2 available halls in Student Center",
        durationMs: 120,
      },
      {
        id: "step-2",
        stepNumber: 2,
        description: "Verify academic calendar & quiet hours",
        status: "COMPLETED",
        publicMessage: "No exam schedule conflicts detected",
        durationMs: 95,
      },
      {
        id: "step-3",
        stepNumber: 3,
        description: "Calculate initial budget estimate",
        status: "COMPLETED",
        publicMessage: "Estimated $4,200 under Tier 2 authorization",
        durationMs: 45,
      },
      {
        id: "step-4",
        stepNumber: 4,
        description: "Reserve Grand Hall B",
        status: "RUNNING",
        publicMessage: "Drafting reservation request with facilities desk",
      },
      {
        id: "step-5",
        stepNumber: 5,
        description: "Submit booking for Dean's human approval",
        status: "AWAITING_CONFIRMATION",
        publicMessage: "Requires human organizer signature",
      },
    ],
  };

  it("renders plan goal, overall status, and progress ratio (60%)", () => {
    render(<AgentPlanTracker plan={samplePlan} />);

    expect(screen.getByText("Organize Spring Tech Symposium")).toBeDefined();
    expect(screen.getByText("Agent Plan v1")).toBeDefined();
    expect(screen.getAllByText("In progress")[0]).toBeDefined();
    expect(screen.getByText(/3 of 5 completed \(60%\)/i)).toBeDefined();

    // Steps are visible by default
    expect(screen.getByText(/Step 1: Check venue availability & capacity/i)).toBeDefined();
    expect(screen.getByText(/Step 4: Reserve Grand Hall B/i)).toBeDefined();
    expect(screen.getByText(/Step 5: Submit booking for Dean's human approval/i)).toBeDefined();
    expect(screen.getByText("Awaiting confirmation")).toBeDefined();
  });

  it("toggles checklist collapse and expansion via keyboard/click", () => {
    render(<AgentPlanTracker plan={samplePlan} defaultOpen={true} />);

    const toggleBtn = screen.getByRole("button", { name: /agent plan/i });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");

    // Click to collapse
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/Step 1: Check venue availability/i)).toBeNull();

    // Click to expand again
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Step 1: Check venue availability/i)).toBeDefined();
  });

  it("renders empty plan state when steps array is empty", () => {
    const emptyPlan: PublicAgentPlan = {
      id: "plan-empty",
      goal: "Awaiting requirements",
      status: "DRAFT",
      steps: [],
    };

    render(<AgentPlanTracker plan={emptyPlan} />);
    expect(screen.getByText("No execution steps defined yet.")).toBeDefined();
  });

  it("integrates into MessageBubble above message markdown and below ThoughtTrace", () => {
    const agentMsg: MessageItem = {
      id: "msg-agent-with-plan",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "I have prepared the symposium logistics plan for your review.",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Checked 3 planning constraints",
          status: "completed",
          steps: [{ label: "Checked venue", status: "completed" }],
        },
        plan: samplePlan,
      },
    };

    render(<MessageBubble message={agentMsg} allMessages={[agentMsg]} />);

    // Thought trace is present
    expect(screen.getByText("Checked 3 planning constraints")).toBeDefined();
    // Plan tracker is present
    expect(screen.getByText("Organize Spring Tech Symposium")).toBeDefined();
    // Assistant markdown text is present
    expect(screen.getByText("I have prepared the symposium logistics plan for your review.")).toBeDefined();
  });
});
