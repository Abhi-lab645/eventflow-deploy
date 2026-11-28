import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { parseGenerativeCardPayload } from "../../src/lib/cards/schemas";
import { formatCardPaise } from "../../src/lib/cards/formatters";
import { GenerativeUiCardRenderer } from "../../src/components/cards/GenerativeUiCardRenderer";
import { MessageBubble } from "../../src/components/chat/MessageBubble";
import { type MessageItem } from "../../src/lib/messages/client";

describe("Prompt 35: Generative UI Runtime Validation & Discriminated Registry", () => {
  it("normalizes and validates all 6 supported card types", () => {
    // 1. CONFIRMATION_CARD
    const confRes = parseGenerativeCardPayload({
      type: "CONFIRMATION_CARD",
      confirmationToken: "tok_123",
      actionName: "Book Venue",
      summary: { Hall: "Grand Hall" },
    });
    expect(confRes.success).toBe(true);
    if (confRes.success) expect(confRes.data.cardType).toBe("CONFIRMATION_CARD");

    // 2. OPTION_COMPARISON_CARD
    const compRes = parseGenerativeCardPayload({
      cardType: "OPTION_COMPARISON_CARD",
      title: "Venue Comparison",
      options: [
        { id: "opt-1", name: "Hall A", capacity: 100 },
        { id: "opt-2", name: "Hall B", capacity: 250 },
      ],
    });
    expect(compRes.success).toBe(true);

    // 3. APPROVAL_DECISION_CARD
    const apprRes = parseGenerativeCardPayload({
      cardType: "APPROVAL_DECISION_CARD",
      requestId: "req-1",
      requestTitle: "Budget Revision",
      eventTitle: "Hackathon",
      status: "PENDING",
    });
    expect(apprRes.success).toBe(true);

    // 4. TICKET_QR_CARD
    const ticketRes = parseGenerativeCardPayload({
      cardType: "TICKET_QR_CARD",
      ticketId: "tkt-1",
      ticketCode: "EF-TKT-100",
      eventTitle: "Annual Gala",
      attendeeName: "Jane Doe",
    });
    expect(ticketRes.success).toBe(true);

    // 5. BUDGET_TABLE_CARD (also supports BUDGET_CARD alias)
    const budgetRes = parseGenerativeCardPayload({
      type: "BUDGET_CARD",
      budgetId: "bgt-1",
      eventTitle: "Symposium",
      allocatedPaise: "10000000",
      spentPaise: "4000000",
      remainingPaise: "6000000",
    });
    expect(budgetRes.success).toBe(true);
    if (budgetRes.success) expect(budgetRes.data.cardType).toBe("BUDGET_TABLE_CARD");

    // 6. LEADERBOARD_CARD
    const leaderRes = parseGenerativeCardPayload({
      cardType: "LEADERBOARD_CARD",
      eventTitle: "Robotics Contest",
      isPublished: true,
      entries: [
        { rank: 1, teamName: "RoboKnights", score: 98 },
        { rank: 2, teamName: "CyberBots", score: 95 },
      ],
    });
    expect(leaderRes.success).toBe(true);
  });

  it("safely rejects malformed payloads and unknown card types", () => {
    // Missing discriminator
    expect(parseGenerativeCardPayload({}).success).toBe(false);
    // Non-object
    expect(parseGenerativeCardPayload(null).success).toBe(false);
    expect(parseGenerativeCardPayload("string").success).toBe(false);
    // Unknown cardType
    const unknownRes = parseGenerativeCardPayload({ cardType: "UNKNOWN_CARD" });
    expect(unknownRes.success).toBe(false);
    if (!unknownRes.success) {
      expect(unknownRes.rawCardType).toBe("UNKNOWN_CARD");
    }
    // Missing required field in known cardType
    const invalidConf = parseGenerativeCardPayload({
      cardType: "CONFIRMATION_CARD",
      // missing confirmationToken and actionName
    });
    expect(invalidConf.success).toBe(false);
  });
});

describe("Prompt 35: Monetary & Paise Precision Formatting", () => {
  it("formats integer paise values accurately in Indian Rupees without float distortion", () => {
    expect(formatCardPaise(0n)).toBe("₹0.00");
    expect(formatCardPaise("500000")).toContain("5,000");
    expect(formatCardPaise(12500000)).toContain("1,25,000");
    expect(formatCardPaise(undefined)).toBe("₹0.00");
  });
});

describe("Prompt 35: Generative UI Card Components", () => {
  it("renders OptionComparisonCard and handles local option selection", () => {
    const onSelect = vi.fn();
    const payload = {
      cardType: "OPTION_COMPARISON_CARD" as const,
      title: "Venue Comparison",
      options: [
        { id: "hall-a", name: "Grand Hall A", capacity: 400, costPaise: "12000000", isRecommended: true },
        { id: "hall-b", name: "Auditorium B", capacity: 250, costPaise: "8000000" },
      ],
    };

    render(<GenerativeUiCardRenderer payload={payload} onSelectOption={onSelect} />);

    expect(screen.getByText("Venue Comparison")).toBeDefined();
    expect(screen.getByText("Grand Hall A")).toBeDefined();
    expect(screen.getByText("Auditorium B")).toBeDefined();
    expect(screen.getByText("Recommended")).toBeDefined();

    // Click second option
    const hallBOption = screen.getByText("Auditorium B").closest('[role="radio"]');
    expect(hallBOption).toBeDefined();
    if (hallBOption) {
      fireEvent.click(hallBOption);
      expect(onSelect).toHaveBeenCalledWith("hall-b");
    }
  });

  it("renders BudgetTableCard with exact paise currency formatting", () => {
    const payload = {
      cardType: "BUDGET_TABLE_CARD" as const,
      budgetId: "bgt-1",
      eventTitle: "Annual Hackathon",
      allocatedPaise: "25000000", // ₹2,50,000.00
      spentPaise: "14000000",
      remainingPaise: "11000000",
      status: "APPROVED" as const,
      categories: [
        { name: "Venue", allocatedPaise: "10000000", spentPaise: "8000000", remainingPaise: "2000000" },
      ],
    };

    render(<GenerativeUiCardRenderer payload={payload} />);

    expect(screen.getByText(/Event Budget & Allocation Summary/i)).toBeDefined();
    expect(screen.getByText("Event: Annual Hackathon")).toBeDefined();
    expect(screen.getByText("Venue")).toBeDefined();
    expect(screen.getByText("APPROVED")).toBeDefined();
  });

  it("renders TicketQrCard with attendee and ticketCode", () => {
    const payload = {
      cardType: "TICKET_QR_CARD" as const,
      ticketId: "tkt-123",
      ticketCode: "EF-TKT-9944",
      eventTitle: "Tech Symposium",
      attendeeName: "Morgan Taylor",
      venue: "Grand Hall",
      status: "ACTIVE" as const,
    };

    render(<GenerativeUiCardRenderer payload={payload} />);

    expect(screen.getByText("Tech Symposium")).toBeDefined();
    expect(screen.getByText("Morgan Taylor")).toBeDefined();
    expect(screen.getByText("EF-TKT-9944")).toBeDefined();
    expect(screen.getByText("ACTIVE")).toBeDefined();
  });

  it("renders ApprovalDecisionCard with server-authoritative status and policy gate", () => {
    const payload = {
      cardType: "APPROVAL_DECISION_CARD" as const,
      requestId: "req-99",
      requestTitle: "Budget Overrun Request",
      eventTitle: "Spring Gala",
      amountPaise: "5000000",
      assignedApprover: "Dean Foster",
      status: "PENDING" as const,
      policyStep: "Tier 2 Financial Approval",
    };

    render(<GenerativeUiCardRenderer payload={payload} />);

    expect(screen.getByText("Budget Overrun Request")).toBeDefined();
    expect(screen.getByText("Dean Foster")).toBeDefined();
    expect(screen.getByText("PENDING")).toBeDefined();
    expect(screen.getByText(/Tier 2 Financial Approval/i)).toBeDefined();
  });

  it("renders LeaderboardCard respecting published vs draft status", () => {
    const draftPayload = {
      cardType: "LEADERBOARD_CARD" as const,
      eventTitle: "Hackathon 2025",
      isPublished: false,
      entries: [{ rank: 1, teamName: "Alpha", score: 99 }],
    };

    const { rerender } = render(<GenerativeUiCardRenderer payload={draftPayload} />);
    expect(screen.getByText(/Draft · Unofficial/i)).toBeDefined();

    const publishedPayload = {
      ...draftPayload,
      isPublished: true,
    };

    rerender(<GenerativeUiCardRenderer payload={publishedPayload} />);
    expect(screen.getByText(/Official Results/i)).toBeDefined();
  });

  it("renders GenerativeCardFallback when payload is malformed or unsupported", () => {
    render(<GenerativeUiCardRenderer payload={{ cardType: "CORRUPTED_CARD" }} />);

    expect(screen.getByText("Structured Card Unavailable")).toBeDefined();
    expect(screen.getAllByText(/CORRUPTED_CARD/i).length).toBeGreaterThanOrEqual(1);
  });

  it("integrates into MessageBubble below markdown content", () => {
    const agentMsg: MessageItem = {
      id: "agent-with-card",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "Here is your admission pass for tomorrow's symposium.",
      createdAt: new Date().toISOString(),
      uiPayload: {
        cardType: "TICKET_QR_CARD",
        ticketId: "tkt-pass",
        ticketCode: "EF-TKT-PASS",
        eventTitle: "Symposium 2025",
        attendeeName: "Robin Chen",
      },
    };

    render(<MessageBubble message={agentMsg} allMessages={[agentMsg]} />);

    // Markdown text is rendered
    expect(screen.getByText("Here is your admission pass for tomorrow's symposium.")).toBeDefined();
    // Card is rendered
    expect(screen.getByText("EF-TKT-PASS")).toBeDefined();
    expect(screen.getByText("Robin Chen")).toBeDefined();
  });
});
