import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import EventPostEventHubPage from "../../src/app/events/[eventId]/post-event/page";
import EventAnalyticsPage from "../../src/app/events/[eventId]/analytics/page";
import EventReportsPage from "../../src/app/events/[eventId]/reports/page";
import EventFinancialReconciliationPage from "../../src/app/events/[eventId]/finance/reconciliation/page";
import UniversityPostEventHubPage from "../../src/app/post-event/page";

import { postEventClient } from "../../src/lib/post-event/client";

const {
  push,
  mockPrincipalRef,
  mockEvent,
  mockMetrics,
  mockReconciliation,
  mockReport,
  mockSettlement,
  mockSummary,
} = vi.hoisted(() => {
  const mockEvent = {
    id: "ev-test-85",
    title: "National AI & Robotics Championship 2026",
    slug: "national-ai-robotics-2026",
    shortDescription: "Annual championship and technical summit.",
    status: "COMPLETED",
    startTime: "2026-11-18T09:00:00Z",
    endTime: "2026-11-19T18:00:00Z",
    category: { id: "cat-1", name: "Technical", code: "TECH" },
    campus: { id: "camp-1", name: "Main Campus" },
  };

  const mockMetrics = {
    eventId: "ev-test-85",
    calculatedAt: "2026-11-19T10:00:00Z",
    attendance: {
      registeredCount: 150,
      attendedCount: 135,
      turnoutRatePercent: 90,
      sessionCheckinsTotal: 220,
      checkInMethodBreakdown: { QR: 120, MANUAL: 15 },
    },
    registrations: {
      total: 150,
      confirmed: 140,
      waitlisted: 10,
      cancelled: 0,
    },
    tasks: {
      totalTasks: 20,
      completedTasks: 19,
      inProgressTasks: 1,
      overdueTasks: 0,
      completionRatePercent: 95,
    },
    incidents: {
      totalIncidents: 3,
      resolvedIncidents: 3,
      criticalIncidents: 0,
      openIncidents: 0,
      resolutionRatePercent: 100,
    },
    feedback: {
      totalResponses: 45,
      averageRating: 4.8,
      npsScore: 78,
      promoters: 38,
      passives: 5,
      detractors: 2,
    },
    certificates: {
      issuedCount: 135,
      revokedCount: 0,
      byType: { PARTICIPATION: 130, MERIT: 5 },
    },
    competitions: {
      submissionsCount: 24,
      judgedCount: 24,
      publishedAwardsCount: 3,
    },
    financial: {
      totalAllocatedPaise: "50000000",
      totalIncomePaise: "25000000",
      totalExpensePaise: "42000000",
      netBalancePaise: "-17000000",
      budgetVariancePaise: "8000000",
      budgetUtilizationPercent: 84,
    },
  };

  const mockReconciliation = {
    eventId: "ev-test-85",
    universityId: "univ-1",
    budgetAllocatedPaise: "50000000",
    totalIncomePaise: "25000000",
    totalExpensePaise: "42000000",
    netBalancePaise: "-17000000",
    variancePaise: "8000000",
    budgetUtilizationPercent: 84,
    discrepancies: [
      {
        type: "OVERSPENT_CATEGORY" as const,
        severity: "WARNING" as const,
        description: "Category 'Logistics & Audio' exceeded allocated budget by ₹10,000",
        amountPaise: "1000000",
      },
    ],
    isBalanced: true,
    canSettle: true,
    blockingReasons: [],
    reconciledAt: "2026-11-19T10:00:00Z",
  };

  const mockReport = {
    id: "rep-1",
    universityId: "univ-1",
    eventId: "ev-test-85",
    generatedByMembershipId: "mem-1",
    generatedByName: "Prof. S. R. Raman",
    publishedByMembershipId: "mem-1",
    publishedByName: "Prof. S. R. Raman",
    summary: "The 2026 Championship concluded with exceptional participation and high student engagement.",
    participantCount: 135,
    financialSummary: {
      totalIncomePaise: "25000000",
      totalExpensePaise: "42000000",
      netBalancePaise: "-17000000",
      budgetAllocatedPaise: "50000000",
      utilizationPercent: 84,
    },
    challenges: "Wi-Fi density in Hall B approached capacity during the afternoon robotics trial.",
    recommendations: "Deploy dual access points in high-density demonstration halls next year.",
    status: "PUBLISHED" as const,
    version: 1,
    sourceSnapshot: null,
    publishedAt: "2026-11-19T11:00:00Z",
    createdAt: "2026-11-19T10:30:00Z",
    updatedAt: "2026-11-19T11:00:00Z",
  };

  const mockSettlement = {
    id: "setl-1",
    universityId: "univ-1",
    eventId: "ev-test-85",
    settledByMembershipId: "mem-1",
    settledByName: "Prof. S. R. Raman",
    disputedByMembershipId: null,
    disputedByName: null,
    totalIncomePaise: "25000000",
    totalExpensePaise: "42000000",
    netBalancePaise: "-17000000",
    settlementStatus: "SETTLED" as const,
    version: 1,
    settledAt: "2026-11-19T11:15:00Z",
    disputedAt: null,
    disputeReason: null,
    notes: "All receipts verified and ledger reconciled.",
    reconciliationSnapshot: null,
    createdAt: "2026-11-19T10:00:00Z",
    updatedAt: "2026-11-19T11:15:00Z",
  };

  const mockSummary = {
    eventId: "ev-test-85",
    eventTitle: "National AI & Robotics Championship 2026",
    eventStatus: "COMPLETED",
    startDate: "2026-11-18T09:00:00Z",
    endDate: "2026-11-19T18:00:00Z",
    isReadyForSettlement: true,
    metrics: mockMetrics,
    latestReport: mockReport,
    settlement: mockSettlement,
    reconciliation: mockReconciliation,
    nextRecommendedAction: "Event lifecycle fully finalized and settled.",
  };

  const mockPrincipalRef: { current: { userId: string; roles: string[]; permissions: string[] } } = {
    current: {
      userId: "user-1",
      roles: ["ORGANIZER", "ADMIN", "FINANCE_OFFICER"],
      permissions: ["event.update", "event.manage", "event.publish"],
    },
  };

  return {
    push: vi.fn(),
    mockPrincipalRef,
    mockEvent,
    mockMetrics,
    mockReconciliation,
    mockReport,
    mockSettlement,
    mockSummary,
  };
});

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "ev-test-85" }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/ev-test-85/post-event",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    status: "authenticated",
    principal: mockPrincipalRef.current,
  }),
  useOptionalAuth: () => ({
    status: "authenticated",
    principal: mockPrincipalRef.current,
  }),
}));

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({
    unreadCount: 0,
  }),
}));

vi.mock("@/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue(mockEvent),
  },
}));

vi.mock("@/lib/post-event/client", () => ({
  postEventClient: {
    getPostEventSummary: vi.fn().mockResolvedValue(mockSummary),
    getSummary: vi.fn().mockResolvedValue(mockSummary),
    getMetrics: vi.fn().mockResolvedValue(mockMetrics),
    recalculateMetrics: vi.fn().mockResolvedValue(mockMetrics),
    getFinancialReconciliation: vi.fn().mockResolvedValue(mockReconciliation),
    getReconciliation: vi.fn().mockResolvedValue(mockReconciliation),
    getSettlement: vi.fn().mockResolvedValue(mockSettlement),
    createSettlementDraft: vi.fn().mockResolvedValue(mockSettlement),
    submitSettlementForReview: vi.fn().mockResolvedValue(mockSettlement),
    finalizeSettlement: vi.fn().mockResolvedValue(mockSettlement),
    disputeSettlement: vi.fn().mockResolvedValue(mockSettlement),
    listReports: vi.fn().mockResolvedValue([mockReport]),
    getReport: vi.fn().mockResolvedValue(mockReport),
    createReport: vi.fn().mockResolvedValue(mockReport),
    updateReport: vi.fn().mockResolvedValue(mockReport),
    submitReportForReview: vi.fn().mockResolvedValue(mockReport),
    publishReport: vi.fn().mockResolvedValue(mockReport),
    getReportDownloadUrl: vi.fn().mockReturnValue("/api/events/ev-test-85/reports/rep-1/download"),
    getPostEventOverview: vi.fn().mockResolvedValue([
      {
        id: "ev-test-85",
        title: "National AI & Robotics Championship 2026",
        status: "COMPLETED",
        startDate: "2026-11-18T09:00:00Z",
        endDate: "2026-11-19T18:00:00Z",
        category: { name: "Technical", code: "TECH" },
        totalRegistrations: 150,
        attendedCount: 135,
        latestReport: { status: "PUBLISHED", publishedAt: "2026-11-19T11:00:00Z", id: "rep-1" },
        settlement: { status: "SETTLED", settledAt: "2026-11-19T11:15:00Z", netBalancePaise: "-17000000" },
        budget: { allocatedPaise: "50000000", spentPaise: "42000000" },
      },
    ]),
  },
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe("Prompt 85 — Post-Event Frontend Workspaces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrincipalRef.current = {
      userId: "user-1",
      roles: ["ORGANIZER", "ADMIN", "FINANCE_OFFICER"],
      permissions: ["event.update", "event.manage", "event.publish"],
    };
    vi.mocked(postEventClient.getReconciliation).mockResolvedValue(mockReconciliation);
    vi.mocked(postEventClient.getSettlement).mockResolvedValue(mockSettlement);
  });

  it("1. renders EventPostEventHubPage with executive summary and key KPI cards", async () => {
    renderWithProviders(<EventPostEventHubPage />);

    await waitFor(() => {
      expect(screen.getByText(/Closure & Analytics/i)).toBeDefined();
      expect(screen.getByText(/Operational Analytics/i)).toBeDefined();
      expect(screen.getAllByText(/Executive Reports/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Reconciliation & Settlement/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Credentials & Feedback/i)).toBeDefined();
    });

    // Check Turnout 90%
    expect(screen.getAllByText(/90%/i).length).toBeGreaterThan(0);
    // Check Task Completion 95%
    expect(screen.getAllByText(/95%/i).length).toBeGreaterThan(0);
  });

  it("2. renders EventAnalyticsPage with detailed attendance funnel and operations stats", async () => {
    renderWithProviders(<EventAnalyticsPage />);

    await waitFor(() => {
      expect(screen.getByText(/Analytics & Impact/i)).toBeDefined();
      expect(screen.getByText(/Attendance Funnel & Turnout/i)).toBeDefined();
      expect(screen.getByText(/Task Execution/i)).toBeDefined();
      expect(screen.getByText(/Incident Management/i)).toBeDefined();
      expect(screen.getByText(/Financial Budget Realization/i)).toBeDefined();
    });

    expect(screen.getByText(/Total Registered/i)).toBeDefined();
    expect(screen.getAllByText("150").length).toBeGreaterThan(0);
    expect(screen.getAllByText("135").length).toBeGreaterThan(0);
  });

  it("3. renders EventReportsPage with report list, versioning, and download PDF button", async () => {
    renderWithProviders(<EventReportsPage />);

    await waitFor(() => {
      expect(screen.getByText(/Official Event Reports/i)).toBeDefined();
      expect(screen.getByText(/v1/i)).toBeDefined();
      expect(screen.getByText(/Download PDF/i)).toBeDefined();
    });
  });

  it("4. renders EventFinancialReconciliationPage with financial summary, discrepancy checks, and settlement status", async () => {
    renderWithProviders(<EventFinancialReconciliationPage />);

    await waitFor(() => {
      expect(screen.getByText(/Institutional Ledger Settlement/i)).toBeDefined();
      expect(screen.getByText(/Event Financial Summary & Settlement Reconciliation/i)).toBeDefined();
      expect(screen.getByText(/Institutional Audit & Discrepancy Checks/i)).toBeDefined();
      expect(screen.getByText(/Locked & Settled/i)).toBeDefined();
    });

    expect(screen.getByText(/OVERSPENT CATEGORY/i)).toBeDefined();
  });

  it("5. renders UniversityPostEventHubPage with institutional post-event list and KPI metrics", async () => {
    renderWithProviders(<UniversityPostEventHubPage />);

    await waitFor(() => {
      expect(screen.getByText(/Post-Event Management & Settlements/i)).toBeDefined();
      expect(screen.getByText(/Total Events/i)).toBeDefined();
      expect(screen.getByText(/Settled Events/i)).toBeDefined();
      expect(screen.getByText(/National AI & Robotics Championship 2026/i)).toBeDefined();
    });
  });

  it("6. blocks Student Participant on /post-event without calling overview API or showing Settle links", async () => {
    mockPrincipalRef.current = {
      userId: "student-1",
      roles: ["STUDENT"],
      permissions: ["event.read", "club.read", "venue.read"],
    };

    renderWithProviders(<UniversityPostEventHubPage />);

    await waitFor(() => {
      expect(screen.getByText(/Institutional Authorization Required/i)).toBeDefined();
    });

    expect(postEventClient.getPostEventOverview).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Settle$/i)).toBeNull();
  });

  it("7. renders Access Denied for Student Participant on reconciliation page with zero settlement controls", async () => {
    mockPrincipalRef.current = {
      userId: "student-1",
      roles: ["STUDENT"],
      permissions: ["event.read", "club.read", "venue.read"],
    };

    renderWithProviders(<EventFinancialReconciliationPage />);

    await waitFor(() => {
      expect(screen.getByText(/Access Denied — Institutional Authorization Required/i)).toBeDefined();
    });

    expect(postEventClient.getReconciliation).not.toHaveBeenCalled();
    expect(postEventClient.getSettlement).not.toHaveBeenCalled();
    expect(screen.queryByText(/Create Settlement Draft/i)).toBeNull();
    expect(screen.queryByText(/Submit for Review/i)).toBeNull();
    expect(screen.queryByText(/Finalize Settlement/i)).toBeNull();
  });

  it("8. renders Access Denied when backend returns 403 for an out-of-scope organizer", async () => {
    mockPrincipalRef.current = {
      userId: "org-other",
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.update", "budget.manage"],
    };
    const forbidden = Object.assign(new Error("Out of event scope"), { status: 403 });
    vi.mocked(postEventClient.getReconciliation).mockRejectedValueOnce(forbidden);

    renderWithProviders(<EventFinancialReconciliationPage />);

    await waitFor(() => {
      expect(screen.getByText(/Access Denied — Institutional Authorization Required/i)).toBeDefined();
      expect(screen.getByText(/Out of event scope/i)).toBeDefined();
    });

    expect(screen.queryByText(/Create Settlement Draft/i)).toBeNull();
  });
});
