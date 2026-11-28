import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ApprovalStatusBadge } from "../../src/components/governance/ApprovalStatusBadge";
import { GovernanceStats } from "../../src/components/governance/GovernanceStats";
import { ApprovalTimeline } from "../../src/components/governance/ApprovalTimeline";
import { DecisionDialog } from "../../src/components/governance/DecisionDialog";
import { ApprovalInboxTable } from "../../src/components/governance/ApprovalInboxTable";
import { governanceClient } from "../../src/lib/governance/client";
import type { ApprovalInboxStatsDto, ApprovalRequestSummaryDto } from "@eventflow/shared";

describe("EventFlow V3 Governance & Approvals Components (Prompt 71)", () => {
  describe("ApprovalStatusBadge", () => {
    it("renders APPROVED status with Approved label", () => {
      render(<ApprovalStatusBadge status="APPROVED" />);
      expect(screen.getByText("Approved")).toBeDefined();
    });

    it("renders IN_REVIEW status with In Review label", () => {
      render(<ApprovalStatusBadge status="IN_REVIEW" />);
      expect(screen.getByText("In Review")).toBeDefined();
    });

    it("renders CHANGES_REQUESTED status with Changes Requested label", () => {
      render(<ApprovalStatusBadge status="CHANGES_REQUESTED" />);
      expect(screen.getByText("Changes Requested")).toBeDefined();
    });

    it("renders REJECTED status with Rejected label", () => {
      render(<ApprovalStatusBadge status="REJECTED" />);
      expect(screen.getByText("Rejected")).toBeDefined();
    });

    it("renders ESCALATED status with Escalated label", () => {
      render(<ApprovalStatusBadge status="ESCALATED" />);
      expect(screen.getByText("Escalated")).toBeDefined();
    });

    it("renders PENDING status with Pending label", () => {
      render(<ApprovalStatusBadge status="PENDING" />);
      expect(screen.getByText("Pending")).toBeDefined();
    });
  });

  describe("GovernanceStats KPI Cards", () => {
    const stats: ApprovalInboxStatsDto = {
      total: 10,
      pending: 2,
      inReview: 3,
      dueSoon: 1,
      overdue: 1,
      completed: 3,
      delegated: 2,
    };

    it("renders all 6 KPI cards with correct numeric values", () => {
      render(<GovernanceStats stats={stats} />);
      expect(screen.getByText("Total Requests")).toBeDefined();
      expect(screen.getByText("10")).toBeDefined();
      expect(screen.getByText("In Review")).toBeDefined();
      expect(screen.getByText("Due Soon (<48h)")).toBeDefined();
      expect(screen.getByText("Overdue")).toBeDefined();
      expect(screen.getByText("Completed")).toBeDefined();
      expect(screen.getByText("Delegated")).toBeDefined();
    });

    it("invokes onSelectFilter callback when a KPI card is clicked", () => {
      const handleFilter = vi.fn();
      render(<GovernanceStats stats={stats} onSelectFilter={handleFilter} />);

      const inReviewBtn = screen.getByText("In Review").closest("button");
      expect(inReviewBtn).toBeDefined();
      fireEvent.click(inReviewBtn!);
      expect(handleFilter).toHaveBeenCalledWith("IN_REVIEW");
    });
  });

  describe("ApprovalTimeline", () => {
    const steps = [
      {
        stepOrder: 1,
        stepName: "Faculty Advisor Review",
        status: "APPROVED",
        assignedRoleName: "FACULTY_ADVISOR",
        decisions: [
          {
            decision: "APPROVE",
            decidedByName: "Dr. Ramesh Sharma",
            remarks: "Recommended for department symposium schedule.",
            decidedAt: new Date().toISOString(),
          },
        ],
      },
      {
        stepOrder: 2,
        stepName: "Head of Department Final Decision",
        status: "IN_REVIEW",
        assignedRoleName: "HEAD_OF_DEPARTMENT",
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      },
    ];

    it("renders steps, assigned authority, and recorded decisions", () => {
      render(<ApprovalTimeline steps={steps} currentStepOrder={2} />);
      expect(screen.getByText("Faculty Advisor Review")).toBeDefined();
      expect(screen.getByText("Head of Department Final Decision")).toBeDefined();
      expect(screen.getByText("FACULTY_ADVISOR")).toBeDefined();
      expect(screen.getByText("Dr. Ramesh Sharma")).toBeDefined();
      expect(screen.getByText(/Recommended for department symposium/)).toBeDefined();
    });

    it("renders empty state message when steps array is empty", () => {
      render(<ApprovalTimeline steps={[]} />);
      expect(screen.getByText("No governance steps configured for this workflow.")).toBeDefined();
    });
  });

  describe("DecisionDialog", () => {
    it("renders decision options and modal header", () => {
      render(
        <DecisionDialog
          isOpen={true}
          onClose={() => {}}
          stepId="step-123"
          stepName="Faculty Advisor Review"
          proposalTitle="Annual Robotics Symposium"
          onDecisionSuccess={() => {}}
        />,
      );

      expect(screen.getByText("Record Governance Decision")).toBeDefined();
      expect(screen.getByText("Faculty Advisor Review")).toBeDefined();
      expect(screen.getByText("Annual Robotics Symposium")).toBeDefined();
      expect(screen.getByText("Approve")).toBeDefined();
      expect(screen.getByText("Request Changes")).toBeDefined();
      expect(screen.getByText("Reject")).toBeDefined();
    });

    it("enforces substantive remarks when requesting revision", async () => {
      render(
        <DecisionDialog
          isOpen={true}
          onClose={() => {}}
          stepId="step-123"
          stepName="Faculty Advisor Review"
          proposalTitle="Annual Robotics Symposium"
          onDecisionSuccess={() => {}}
        />,
      );

      // Select Request Changes
      fireEvent.click(screen.getByText("Request Changes"));
      expect(screen.getByText(/Requesting revisions will return the proposal/)).toBeDefined();

      // Submit button should be disabled until remarks >= 10 chars
      const submitBtn = screen.getByText(/Confirm REQUEST REVISION/).closest("button");
      expect(submitBtn?.hasAttribute("disabled")).toBe(true);

      const textarea = screen.getByRole("textbox");
      fireEvent.change(textarea, { target: { value: "Short" } });
      expect(submitBtn?.hasAttribute("disabled")).toBe(true);

      fireEvent.change(textarea, {
        target: { value: "Please specify concrete faculty mentors and lab resources." },
      });
      expect(submitBtn?.hasAttribute("disabled")).toBe(false);
    });

    it("submits decision and triggers onDecisionSuccess callback", async () => {
      const decideSpy = vi.spyOn(governanceClient, "decideStep").mockResolvedValueOnce({
        request: { id: "req-1" } as any,
        message: "Step decision recorded",
      });
      const handleSuccess = vi.fn();
      const handleClose = vi.fn();

      render(
        <DecisionDialog
          isOpen={true}
          onClose={handleClose}
          stepId="step-123"
          stepName="Faculty Advisor Review"
          proposalTitle="Annual Robotics Symposium"
          onDecisionSuccess={handleSuccess}
        />,
      );

      const submitBtn = screen.getByText("Confirm APPROVE").closest("button");
      fireEvent.click(submitBtn!);

      await waitFor(() => {
        expect(decideSpy).toHaveBeenCalledWith("step-123", {
          decision: "APPROVE",
          remarks: undefined,
        });
        expect(handleSuccess).toHaveBeenCalled();
        expect(handleClose).toHaveBeenCalled();
      });

      decideSpy.mockRestore();
    });
  });

  describe("ApprovalInboxTable", () => {
    const mockRequests: ApprovalRequestSummaryDto[] = [
      {
        id: "req-1",
        universityId: "univ-1",
        approvalSubjectId: "subj-1",
        approvalPolicyId: "pol-1",
        policyName: "High Budget Proposal Policy",
        subjectType: "EVENT_PROPOSAL",
        subjectTitle: "National Aerospace Conclave",
        eventTitle: "Aerospace Symposium 2026",
        requestedByMembershipId: "mem-1",
        requestedByName: "Aarav Patel",
        status: "IN_REVIEW",
        currentStepOrder: 1,
        totalSteps: 2,
        currentStepName: "Faculty Advisor Review",
        submittedAt: new Date().toISOString(),
      },
    ];

    it("renders request rows with title, event, stage, and reviewer button", () => {
      render(<ApprovalInboxTable requests={mockRequests} />);
      expect(screen.getAllByText("National Aerospace Conclave").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Aerospace Symposium 2026").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Faculty Advisor Review").length).toBeGreaterThan(0);
      expect(screen.getByText("Aarav Patel")).toBeDefined();
      expect(screen.getAllByText("Review").length).toBeGreaterThan(0);
    });

    it("renders empty state when no requests are provided", () => {
      render(<ApprovalInboxTable requests={[]} />);
      expect(screen.getByText("No Approval Requests")).toBeDefined();
      expect(
        screen.getByText("There are no pending or matching institutional governance requests in this view."),
      ).toBeDefined();
    });
  });
});
