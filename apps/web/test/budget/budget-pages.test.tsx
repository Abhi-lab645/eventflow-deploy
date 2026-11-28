import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EventBudgetPage from "../../src/app/events/[eventId]/budget/page";
import EventBudgetRevisionsPage from "../../src/app/events/[eventId]/budget/revisions/page";
import EventBudgetHistoryPage from "../../src/app/events/[eventId]/budget/history/page";
import UniversityBudgetsPage from "../../src/app/budgets/page";
import type { EventBudgetDto, BudgetHistoryEntryDto } from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const { mockBudget, mockHistory, mockUniversityBudgets } = vi.hoisted(() => {
  const mBudget: EventBudgetDto = {
    id: "b0000000-0000-0000-0000-000000000001",
    universityId: "u0000000-0000-0000-0000-000000000001",
    eventId: "e0000000-0000-0000-0000-000000000001",
    eventTitle: "Techfest 2026",
    eventStatus: "PUBLISHED",
    totalAllocatedPaise: "10000000", // ₹100,000.00
    totalSpentPaise: "1500000",
    currency: "INR",
    status: "ACTIVE",
    items: [
      {
        id: "item-1",
        budgetId: "b0000000-0000-0000-0000-000000000001",
        categoryName: "Venue & Stage",
        description: "Auditorium and stage lighting",
        allocatedPaise: "4000000", // ₹40,000.00
        spentPaise: "1000000", // ₹10,000.00
        remainingPaise: "3000000", // ₹30,000.00
        percentageSpent: 25,
        percentageOfTotalBudget: 40,
        isOverrun: false,
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
      },
      {
        id: "item-2",
        budgetId: "b0000000-0000-0000-0000-000000000001",
        categoryName: "Catering",
        description: "Lunches and refreshments",
        allocatedPaise: "3000000", // ₹30,000.00
        spentPaise: "500000", // ₹5,000.00
        remainingPaise: "2500000", // ₹25,000.00
        percentageSpent: 16.7,
        percentageOfTotalBudget: 30,
        isOverrun: false,
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
      },
    ],
    revisions: [
      {
        id: "rev-1",
        budgetId: "b0000000-0000-0000-0000-000000000001",
        revisionNumber: 1,
        previousAmountPaise: "10000000",
        revisedAmountPaise: "12500000",
        reason: "Expansion of guest workshops and celebrity speaker",
        requestedByMembershipId: "m-org",
        requesterName: "Aarav Sharma",
        requesterRole: "ORGANIZER",
        approvedAt: null,
        createdAt: "2026-11-18T10:00:00Z",
        status: "PENDING",
        approvalRequestId: "app-req-1",
        approvalSteps: [
          {
            stepOrder: 1,
            stepName: "Finance Officer Authorization",
            status: "PENDING",
            decisionBy: null,
            decidedAt: null,
            notes: null,
          },
        ],
      },
    ],
    stats: {
      totalBudgetPaise: "10000000",
      totalAllocatedPaise: "7000000",
      totalSpentPaise: "1500000",
      unallocatedPaise: "3000000",
      remainingBalancePaise: "8500000",
      utilizationPercentage: 15,
      allocationPercentage: 70,
      currency: "INR",
      categoryCount: 2,
      hasPendingRevision: true,
      pendingRevisionId: "rev-1",
      pendingRevisionAmountPaise: "12500000",
      warnings: [],
    },
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
  };

  const mHistory: BudgetHistoryEntryDto[] = [
    {
      id: "hist-1",
      action: "BUDGET_CREATED",
      entityId: "b0000000-0000-0000-0000-000000000001",
      entityName: "Techfest 2026 Budget",
      details: "Initialized budget with envelope of ₹100,000.00",
      previousValue: null,
      newValue: "10000000",
      actorName: "Aarav Sharma",
      actorRole: "ORGANIZER",
      timestamp: "2026-11-18T00:00:00Z",
    },
    {
      id: "hist-2",
      action: "CATEGORY_ADDED",
      entityId: "item-1",
      entityName: "Venue & Stage",
      details: "Allocated ₹40,000.00 to Venue & Stage",
      previousValue: null,
      newValue: "4000000",
      actorName: "Aarav Sharma",
      actorRole: "ORGANIZER",
      timestamp: "2026-11-18T01:00:00Z",
    },
  ];

  const mUnivBudgets = [
    {
      id: "b0000000-0000-0000-0000-000000000001",
      eventId: "e0000000-0000-0000-0000-000000000001",
      eventTitle: "Techfest 2026",
      eventStatus: "PUBLISHED",
      eventStartTime: "2026-11-20T10:00:00Z",
      totalBudgetPaise: "10000000",
      totalAllocatedToCategoriesPaise: "7000000",
      totalSpentPaise: "1500000",
      currency: "INR",
      categoryCount: 2,
      createdAt: "2026-11-18T00:00:00Z",
    },
  ];

  return { mockBudget: mBudget, mockHistory: mHistory, mockUniversityBudgets: mUnivBudgets };
});

vi.mock("next/navigation", () => ({
  useParams: () => ({
    eventId: "e0000000-0000-0000-0000-000000000001",
  }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/e0000000-0000-0000-0000-000000000001/budget",
}));

vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));

vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    principal: {
      userId: "u-1",
      membershipId: "m-1",
      fullName: "Finance Officer Priya",
      isSuperadmin: false,
      roles: ["FINANCE_OFFICER", "ORGANIZER"],
      permissions: ["budget.manage", "budget.approve"],
    },
    isAuthenticated: true,
    loading: false,
  }),
}));

vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue({
      id: "e0000000-0000-0000-0000-000000000001",
      title: "Techfest 2026",
      status: "PUBLISHED",
      startTime: "2026-11-20T10:00:00Z",
      endTime: "2026-11-22T18:00:00Z",
    }),
  },
}));

vi.mock("../../src/lib/budget/client", () => ({
  budgetClient: {
    getEventBudget: vi.fn().mockImplementation(() => Promise.resolve(mockBudget)),
    createBudget: vi.fn().mockImplementation((_, data) =>
      Promise.resolve({ ...mockBudget, totalAllocatedPaise: "10000000" })
    ),
    addBudgetItem: vi.fn().mockImplementation((_, data) =>
      Promise.resolve({
        ...mockBudget,
        items: [
          ...mockBudget.items,
          {
            id: "item-3",
            budgetId: mockBudget.id,
            categoryName: data.categoryName,
            description: data.description || null,
            allocatedPaise: "1000000",
            spentPaise: "0",
            remainingPaise: "1000000",
            createdAt: new Date().toISOString(),
          },
        ],
      })
    ),
    updateBudgetItem: vi.fn().mockResolvedValue(mockBudget),
    reallocateFunds: vi.fn().mockResolvedValue(mockBudget),
    requestBudgetRevision: vi.fn().mockResolvedValue(mockBudget),
    approveBudgetRevision: vi.fn().mockImplementation(() =>
      Promise.resolve({
        ...mockBudget,
        revisions: [
          {
            ...mockBudget.revisions[0],
            status: "APPROVED",
            approvedAt: new Date().toISOString(),
          },
        ],
      })
    ),
    rejectBudgetRevision: vi.fn().mockResolvedValue(mockBudget),
    getBudgetHistory: vi.fn().mockResolvedValue(mockHistory),
    getUniversityBudgets: vi.fn().mockResolvedValue(mockUniversityBudgets),
  },
}));

describe("Budget Workspaces Frontend Automated Tests (Prompt 79)", () => {
  it("EventBudgetPage: renders budget KPI strip and category allocations", async () => {
    render(<EventBudgetPage />);

    // Wait for event title and budget details to load
    await waitFor(() => {
      expect(screen.getByText("Financial Budget & Allocations")).toBeDefined();
    });

    // Check KPI strip amounts
    expect(screen.getByText("Total Budget Envelope")).toBeDefined();
    expect(screen.getByText("Allocated to Categories")).toBeDefined();
    expect(screen.getAllByText("Unallocated Reserve").length).toBeGreaterThan(0);

    // Check categories table
    expect(screen.getByText("Venue & Stage")).toBeDefined();
    expect(screen.getByText("Catering")).toBeDefined();

    // Check pending revision banner
    expect(screen.getByText("Budget Revision Pending Institutional Review")).toBeDefined();
  });

  it("EventBudgetPage: opens Add Category modal and submits new category", async () => {
    render(<EventBudgetPage />);

    await waitFor(() => {
      expect(screen.getByText("Financial Budget & Allocations")).toBeDefined();
    });

    const addBtns = screen.getAllByText("Add Category");
    expect(addBtns.length).toBeGreaterThan(0);
    fireEvent.click(addBtns[0]!);

    // Modal should be visible
    expect(screen.getAllByText("Category Name").length).toBeGreaterThan(1);

    // Fill form
    const nameInput = screen.getByPlaceholderText("e.g. Venue & Audio/Visual");
    fireEvent.change(nameInput, { target: { value: "Marketing & Posters" } });

    const amountInput = screen.getByPlaceholderText("25000.00");
    fireEvent.change(amountInput, { target: { value: "10000.00" } });

    // Submit
    const submitBtn = screen.getByText("Save Allocation");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("Category 'Marketing & Posters' added successfully.")).toBeDefined();
    });
  });

  it("EventBudgetRevisionsPage: renders revisions and allows Finance Officer to review", async () => {
    render(<EventBudgetRevisionsPage />);

    await waitFor(() => {
      expect(screen.getByText("Budget Envelope Revisions & Governance")).toBeDefined();
    });

    // Verify revision request #1 is listed
    expect(screen.getByText("Revision Request #1")).toBeDefined();
    expect(screen.getByText("Expansion of guest workshops and celebrity speaker")).toBeDefined();
    expect(screen.getByText("PENDING REVIEW")).toBeDefined();

    // Click Approve Revision
    const approveBtn = screen.getByText("Approve Revision");
    fireEvent.click(approveBtn);

    // Modal opens
    expect(screen.getByText("Approval Notes / Committee Remarks (Optional)")).toBeDefined();

    // Confirm
    const confirmBtn = screen.getByText("Confirm Approval");
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText("Revision #1 approved successfully. Budget envelope updated.")).toBeDefined();
    });
  });

  it("EventBudgetHistoryPage: renders chronological financial audit trail", async () => {
    render(<EventBudgetHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText("Financial Audit Trail & Event Ledger")).toBeDefined();
    });

    expect(screen.getAllByText("Budget Initialized").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Category Added").length).toBeGreaterThan(0);
    expect(screen.getByText("Initialized budget with envelope of ₹100,000.00")).toBeDefined();
  });

  it("UniversityBudgetsPage: renders aggregate institutional stats and event budget index", async () => {
    render(<UniversityBudgetsPage />);

    await waitFor(() => {
      expect(screen.getByText("University Event Budgets & Financial Directory")).toBeDefined();
    });

    expect(screen.getByText("Total Approved Envelopes")).toBeDefined();
    expect(screen.getByText("Techfest 2026")).toBeDefined();
    expect(screen.getByText("Open Budget")).toBeDefined();
  });
});
