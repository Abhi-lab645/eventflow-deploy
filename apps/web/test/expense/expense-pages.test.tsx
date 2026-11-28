import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EventExpensesPage from "../../src/app/events/[eventId]/expenses/page";
import ExpenseRequestDetailPage from "../../src/app/events/[eventId]/expense-requests/[requestId]/page";
import ExpenseDetailPage from "../../src/app/events/[eventId]/expenses/[expenseId]/page";
import EventFinancialLedgerPage from "../../src/app/events/[eventId]/finance/ledger/page";
import MyExpenseRequestsPage from "../../src/app/my-expense-requests/page";
import UniversityExpensesPage from "../../src/app/finance/expenses/page";
import type {
  ExpenseRequestDto,
  ExpenseDto,
  ExpenseFinanceSummaryDto,
  FinancialTransactionDto,
} from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const { mockEvent, mockSummary, mockRequests, mockExpenses, mockLedger } = vi.hoisted(() => {
  const mEvent = {
    id: "e0000000-0000-0000-0000-000000000001",
    title: "Techfest 2026",
    status: "PUBLISHED",
    startTime: "2026-11-20T10:00:00Z",
    endTime: "2026-11-22T18:00:00Z",
    location: "Main Auditorium",
  };

  const mSummary: ExpenseFinanceSummaryDto = {
    totalBudgetPaise: "10000000", // ₹100,000.00
    totalAllocatedPaise: "8000000",
    totalRequestedPaise: "2500000",
    pendingApprovalPaise: "1000000",
    approvedCommitmentsPaise: "1500000",
    totalRecordedExpensesPaise: "3000000",
    totalSettledSpendPaise: "2000000",
    unallocatedPaise: "2000000",
    remainingBalancePaise: "6500000",
    currency: "INR",
    categoryBreakdown: [],
    warnings: [],
  };

  const mRequests: ExpenseRequestDto[] = [
    {
      id: "req-1",
      universityId: "u0000000-0000-0000-0000-000000000001",
      eventId: mEvent.id,
      eventTitle: mEvent.title,
      budgetItemId: "cat-1",
      categoryName: "Stage Lighting",
      requestedByMembershipId: "mem-other",
      requesterName: "Priya Patel",
      requesterRole: "ORGANIZER",
      title: "Audio Cables & Adapters",
      description: "Cables for stage speakers",
      amountPaise: "450000",
      formattedAmount: "₹4,500.00",
      status: "PENDING",
      approvalRequestId: "app-1",
      approvalSteps: [],
      canDecide: true,
      canCancel: true,
      linkedExpenseCount: 0,
      createdAt: "2026-11-18T10:00:00Z",
      updatedAt: "2026-11-18T10:00:00Z",
    },
  ];

  const mExpenses: ExpenseDto[] = [
    {
      id: "exp-1",
      universityId: "u0000000-0000-0000-0000-000000000001",
      eventId: mEvent.id,
      eventTitle: mEvent.title,
      expenseRequestId: "req-1",
      expenseRequestTitle: "Audio Cables & Adapters",
      budgetItemId: "cat-1",
      categoryName: "Stage Lighting",
      payeeName: "Sound Wave Electronics",
      amountPaise: "450000",
      formattedAmount: "₹4,500.00",
      paymentMode: "BANK_TRANSFER",
      paidAt: "2026-11-18T12:00:00Z",
      status: "SETTLED",
      receipts: [
        {
          id: "rec-1",
          expenseId: "exp-1",
          fileId: "f-1",
          fileName: "tax-invoice.pdf",
          fileSizeBytes: "1024",
          mimeType: "application/pdf",
          receiptNumber: "INV-902",
          receiptUrl: "/api/files/f-1",
          notes: "Official invoice",
          createdAt: "2026-11-18T12:05:00Z",
        },
      ],
      canSettle: false,
      canDispute: true,
      canVoid: true,
      settlementReference: "UTR99887766",
      createdAt: "2026-11-18T11:00:00Z",
      updatedAt: "2026-11-18T12:00:00Z",
    },
  ];

  const mLedger: FinancialTransactionDto[] = [
    {
      id: "tx-1",
      universityId: "u0000000-0000-0000-0000-000000000001",
      eventId: mEvent.id,
      eventTitle: mEvent.title,
      transactionType: "DEBIT",
      sourceType: "EXPENSE",
      sourceId: "exp-1",
      amountPaise: "450000",
      formattedAmount: "₹4,500.00",
      currency: "INR",
      referenceNumber: "UTR99887766",
      status: "COMPLETED",
      transactionTime: "2026-11-18T12:00:00Z",
      createdAt: "2026-11-18T12:00:00Z",
    },
  ];

  return {
    mockEvent: mEvent,
    mockSummary: mSummary,
    mockRequests: mRequests,
    mockExpenses: mExpenses,
    mockLedger: mLedger,
  };
});

// Mock Next.js navigation
vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: mockEvent.id, requestId: "req-1", expenseId: "exp-1" }),
  useRouter: () => ({ push }),
  usePathname: () => `/events/${mockEvent.id}/expenses`,
}));

// Mock AppShell to avoid full Layout / Tooltip provider requirements in component unit tests
vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));

// Mock Auth
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u-1", fullName: "Aarav Sharma", email: "organizer@test.edu" },
    principal: {
      userId: "u-1",
      activeMembershipId: "mem-org",
      roles: ["FINANCE_OFFICER", "ORGANIZER"],
      permissions: ["expense.manage", "expense.approve", "budget.manage"],
      isSuperadmin: false,
    },
    status: "authenticated",
  }),
}));

// Mock API clients
vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue(mockEvent),
  },
}));

vi.mock("../../src/lib/budget/client", () => ({
  budgetClient: {
    getEventBudget: vi.fn().mockResolvedValue({
      id: "b-1",
      status: "ACTIVE",
      currency: "INR",
      totalAllocatedPaise: "10000000",
      totalSpentPaise: "2000000",
      items: [
        {
          id: "cat-1",
          categoryName: "Stage Lighting",
          allocatedPaise: "4000000",
          spentPaise: "450000",
        },
      ],
      revisions: [],
      stats: { hasPendingRevision: false },
    }),
  },
}));

vi.mock("../../src/lib/expense/client", () => ({
  expenseClient: {
    getEventFinanceSummary: vi.fn().mockResolvedValue(mockSummary),
    listEventExpenseRequests: vi.fn().mockResolvedValue(mockRequests),
    listEventExpenses: vi.fn().mockResolvedValue(mockExpenses),
    getExpenseRequestDetails: vi.fn().mockResolvedValue(mockRequests[0]),
    getExpenseDetails: vi.fn().mockResolvedValue(mockExpenses[0]),
    listExpenseReceipts: vi.fn().mockResolvedValue(mockExpenses[0]?.receipts || []),
    getExpenseHistory: vi.fn().mockResolvedValue([
      {
        id: "h-1",
        action: "EXPENSE_RECORDED",
        actorName: "Aarav Sharma",
        details: "Expense recorded",
        timestamp: "2026-11-18T11:00:00Z",
      },
    ]),
    getEventFinancialLedger: vi.fn().mockResolvedValue(mockLedger),
    listMyExpenseRequests: vi.fn().mockResolvedValue(mockRequests),
    listUniversityExpenses: vi.fn().mockResolvedValue({
      expenses: mockExpenses,
      total: 1,
    }),
    createExpenseRequest: vi.fn().mockResolvedValue(mockRequests[0]),
    createExpense: vi.fn().mockResolvedValue(mockExpenses[0]),
    recordExternalSettlement: vi.fn().mockResolvedValue(mockExpenses[0]),
    decideExpenseRequest: vi.fn().mockResolvedValue(mockRequests[0]),
    cancelExpenseRequest: vi.fn().mockResolvedValue(mockRequests[0]),
    disputeExpense: vi.fn().mockResolvedValue(mockExpenses[0]),
    voidExpense: vi.fn().mockResolvedValue(mockExpenses[0]),
    attachReceipt: vi.fn().mockResolvedValue(mockExpenses[0]?.receipts[0]),
  },
}));

describe("Prompt 80 Frontend Workspace & Components Unit Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("EventExpensesPage renders overview cards, requests tab, and allows switching to expenses tab", async () => {
    render(<EventExpensesPage />);

    // Wait for event header and overview cards to appear
    await waitFor(() => {
      expect(screen.getByText("Audio Cables & Adapters")).toBeDefined();
    });

    expect(screen.getByText("Total Budget")).toBeDefined();
    expect(screen.getByText("Approved Commitments")).toBeDefined();
    expect(screen.getByText("Settled Spending")).toBeDefined();

    // Verify requests tab is active by default
    expect(screen.getByText("Expense Requests (1)")).toBeDefined();
    expect(screen.queryByText("Sound Wave Electronics")).toBeNull(); // On expenses tab

    // Switch to expenses tab
    const expensesTabBtn = screen.getByText("Expenses & Payments (1)");
    fireEvent.click(expensesTabBtn);

    // Verify expenses are now displayed
    await waitFor(() => {
      expect(screen.getByText("Sound Wave Electronics")).toBeDefined();
    });
    expect(screen.getByText("UTR99887766")).toBeDefined();
  });

  it("EventExpensesPage opens New Expense Request modal", async () => {
    render(<EventExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText("Request Expense")).toBeDefined();
    });

    const requestBtn = screen.getByText("Request Expense");
    fireEvent.click(requestBtn);

    expect(screen.getByText("Request Expense Approval")).toBeDefined();
    expect(screen.getByPlaceholderText("e.g. Stage Sound Monitor Adapters")).toBeDefined();
  });

  it("ExpenseRequestDetailPage renders request details and action buttons", async () => {
    render(<ExpenseRequestDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Audio Cables & Adapters")).toBeDefined();
    });

    expect(screen.getByText("Approve Commitment")).toBeDefined();
    expect(screen.getByText("Reject Request")).toBeDefined();
    expect(screen.getByText("Cancel Request")).toBeDefined();
  });

  it("ExpenseDetailPage renders payee, payment mode, settlement details, and attached receipts", async () => {
    render(<ExpenseDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Payee: Sound Wave Electronics")).toBeDefined();
    });

    expect(screen.getByText("UTR99887766")).toBeDefined();
    expect(screen.getByText("tax-invoice.pdf")).toBeDefined();
    expect(screen.getByText("Receipt #INV-902")).toBeDefined();
  });

  it("EventFinancialLedgerPage renders double-entry ledger entries and summary metrics", async () => {
    render(<EventFinancialLedgerPage />);

    await waitFor(() => {
      expect(screen.getByText("Double-Entry Accounting Ledger")).toBeDefined();
    });

    expect(screen.getByText("Total Debits (Disbursed)")).toBeDefined();
    expect(screen.getByText("Total Credits (Reversals)")).toBeDefined();
    expect(screen.getByText("DEBIT")).toBeDefined();
    expect(screen.getByText("UTR99887766")).toBeDefined();
  });

  it("MyExpenseRequestsPage renders submitted requests in self-service portal", async () => {
    render(<MyExpenseRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText("My Expense Requests")).toBeDefined();
    });

    expect(screen.getByText("Audio Cables & Adapters")).toBeDefined();
    expect(screen.getAllByText("PENDING").length).toBeGreaterThan(0);
  });

  it("UniversityExpensesPage renders institutional expenses directory for finance officers", async () => {
    render(<UniversityExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText("University Expenses Directory")).toBeDefined();
    });

    expect(screen.getByText("Sound Wave Electronics")).toBeDefined();
    expect(screen.getByText("UTR99887766")).toBeDefined();
  });
});
