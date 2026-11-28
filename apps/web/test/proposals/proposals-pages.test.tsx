import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProposalStatusBadge } from "../../src/components/proposals/ProposalStatusBadge";
import { ProposalStats } from "../../src/components/proposals/ProposalStats";
import { ProposalReadinessChecklist } from "../../src/components/proposals/ProposalReadinessChecklist";
import { ProposalVersionTimeline } from "../../src/components/proposals/ProposalVersionTimeline";
import { ProposalSubmissionDialog } from "../../src/components/proposals/ProposalSubmissionDialog";
import { ProposalTable } from "../../src/components/proposals/ProposalTable";
import type {
  ProposalStatsDto,
  ProposalReadinessDto,
  ProposalVersionSummaryDto,
  ProposalSummaryDto,
} from "@eventflow/shared";

describe("EventFlow V3 Proposal Management Components (Prompt 70)", () => {
  describe("ProposalStatusBadge", () => {
    it("renders DRAFT status with Draft label", () => {
      render(<ProposalStatusBadge status="DRAFT" />);
      expect(screen.getByText("Draft")).toBeDefined();
    });

    it("renders SUBMITTED status with Submitted label", () => {
      render(<ProposalStatusBadge status="SUBMITTED" />);
      expect(screen.getByText("Submitted")).toBeDefined();
    });

    it("renders UNDER_REVIEW status with Under Review label", () => {
      render(<ProposalStatusBadge status="UNDER_REVIEW" />);
      expect(screen.getByText("Under Review")).toBeDefined();
    });

    it("renders CHANGES_REQUESTED status with Changes Requested label", () => {
      render(<ProposalStatusBadge status="CHANGES_REQUESTED" />);
      expect(screen.getByText("Changes Requested")).toBeDefined();
    });

    it("renders APPROVED status with Approved label", () => {
      render(<ProposalStatusBadge status="APPROVED" />);
      expect(screen.getByText("Approved")).toBeDefined();
    });

    it("renders REJECTED status with Rejected label", () => {
      render(<ProposalStatusBadge status="REJECTED" />);
      expect(screen.getByText("Rejected")).toBeDefined();
    });
  });

  describe("ProposalStats KPI Cards", () => {
    const stats: ProposalStatsDto = {
      total: 12,
      draft: 4,
      submitted: 5,
      underReview: 1,
      changesRequested: 1,
      approved: 2,
      rejected: 0,
    };

    it("renders KPI counts and labels", () => {
      render(<ProposalStats stats={stats} />);

      expect(screen.getByText("Total Proposals")).toBeDefined();
      expect(screen.getByText("12")).toBeDefined();
      expect(screen.getByText("Drafts")).toBeDefined();
      expect(screen.getByText("4")).toBeDefined();
      expect(screen.getByText("Submitted")).toBeDefined();
      expect(screen.getByText("5")).toBeDefined();
      expect(screen.getByText("Needs Changes")).toBeDefined();
      expect(screen.getByText("Approved")).toBeDefined();
      expect(screen.getByText("2")).toBeDefined();
    });

    it("triggers onSelectStatus callback on click", () => {
      const handleSelect = vi.fn();
      render(<ProposalStats stats={stats} onSelectStatus={handleSelect} />);

      const draftCard = screen.getByText("Drafts");
      fireEvent.click(draftCard);
      expect(handleSelect).toHaveBeenCalledWith("DRAFT");
    });
  });

  describe("ProposalReadinessChecklist", () => {
    const mockReadiness: ProposalReadinessDto = {
      proposalId: "prop-123",
      eventId: "evt-123",
      isSubmittable: true,
      completionPercentage: 100,
      blockingIssues: [],
      warnings: ["Consider uploading departmental budget co-sponsor letter."],
      recommendations: [],
      conflicts: [],
      checklist: [
        {
          id: "core-title",
          category: "PROPOSAL",
          label: "Proposal Title",
          description: "Descriptive title for academic review",
          status: "PASSED",
          severity: "BLOCKING",
          isPassed: true,
        },
        {
          id: "core-rationale",
          category: "PROPOSAL",
          label: "Strategic Rationale",
          description: "Alignment with university curriculum",
          status: "PASSED",
          severity: "BLOCKING",
          isPassed: true,
        },
      ],
    };

    it("renders completion percentage and checklist items", () => {
      render(<ProposalReadinessChecklist readiness={mockReadiness} />);

      expect(screen.getByText("100%")).toBeDefined();
      expect(screen.getByText("Proposal Title")).toBeDefined();
      expect(screen.getByText("Strategic Rationale")).toBeDefined();
      expect(screen.getByText("Submit Proposal")).toBeDefined();
    });

    it("displays blocking issues banner and disables submit when not submittable", () => {
      const blockedReadiness: ProposalReadinessDto = {
        ...mockReadiness,
        isSubmittable: false,
        completionPercentage: 50,
        blockingIssues: ["Proposal Title must be at least 3 characters"],
      };

      render(<ProposalReadinessChecklist readiness={blockedReadiness} />);

      expect(screen.getByText("50%")).toBeDefined();
      expect(screen.getByText(/1 Blocking Issue Prevent Submission/)).toBeDefined();
      expect(screen.getByText("Proposal Title must be at least 3 characters")).toBeDefined();

      const submitBtn = screen.getByRole("button", { name: /submit proposal/i });
      expect((submitBtn as HTMLButtonElement).disabled).toBe(true);
    });
  });

  describe("ProposalVersionTimeline", () => {
    const mockVersions: ProposalVersionSummaryDto[] = [
      {
        id: "ver-2",
        eventProposalId: "prop-123",
        versionNumber: 2,
        changesSummary: "Updated budget estimate to ₹50,000",
        createdByMembershipId: "mem-1",
        createdAt: "2026-11-16T12:00:00.000Z",
      },
      {
        id: "ver-1",
        eventProposalId: "prop-123",
        versionNumber: 1,
        changesSummary: "Initial proposal draft created",
        createdByMembershipId: "mem-1",
        createdAt: "2026-11-15T10:00:00.000Z",
      },
    ];

    it("renders version numbers and commit summaries", () => {
      render(
        <ProposalVersionTimeline
          versions={mockVersions}
          currentVersionNumber={2}
        />,
      );

      expect(screen.getByText("v2.0")).toBeDefined();
      expect(screen.getByText("v1.0")).toBeDefined();
      expect(screen.getByText("Current Active")).toBeDefined();
      expect(screen.getByText("Updated budget estimate to ₹50,000")).toBeDefined();
      expect(screen.getByText("Initial proposal draft created")).toBeDefined();
    });
  });

  describe("ProposalSubmissionDialog", () => {
    it("renders modal with proposal title and confirmation inputs", () => {
      const handleConfirm = vi.fn();
      const handleClose = vi.fn();

      render(
        <ProposalSubmissionDialog
          isOpen={true}
          onClose={handleClose}
          onConfirm={handleConfirm}
          isSubmitting={false}
          proposalTitle="Annual Robotics Exhibition Proposal"
        />,
      );

      expect(screen.getByText("Submit Event Proposal")).toBeDefined();
      expect(screen.getByText("Annual Robotics Exhibition Proposal")).toBeDefined();
      expect(screen.getByText("Confirm Submission")).toBeDefined();
    });
  });

  describe("ProposalTable", () => {
    const mockProposals: ProposalSummaryDto[] = [
      {
        id: "prop-1",
        universityId: "univ-1",
        eventId: "evt-1",
        eventTitle: "Annual Robotics Exhibition",
        eventStatus: "DRAFT",
        proposedByMembershipId: "mem-1",
        title: "Annual Robotics Exhibition Proposal",
        status: "SUBMITTED",
        estimatedBudgetPaise: "5000000",
        estimatedBudgetFormatted: "₹50,000.00",
        currentVersionNumber: 2,
        versionsCount: 2,
        commentsCount: 3,
        startDate: "2026-11-20T10:00:00.000Z",
        endDate: "2026-11-20T18:00:00.000Z",
        submittedAt: "2026-11-16T12:00:00.000Z",
        approvedAt: null,
        rejectedAt: null,
        createdAt: "2026-11-15T10:00:00.000Z",
        updatedAt: "2026-11-16T12:00:00.000Z",
      },
    ];

    it("renders proposal title, linked event, budget, and version", () => {
      render(<ProposalTable proposals={mockProposals} />);

      expect(screen.getAllByText("Annual Robotics Exhibition Proposal").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Annual Robotics Exhibition/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("₹50,000.00").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("v2.0").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Submitted").length).toBeGreaterThanOrEqual(1);
    });
  });
});
