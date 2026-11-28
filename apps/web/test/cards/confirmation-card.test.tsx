import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { ConfirmationCard } from "../../src/components/cards/ConfirmationCard";
import { type ConfirmationCardPayload } from "../../src/lib/cards/types";
import { confirmationClient } from "../../src/lib/confirmations/client";
import { ConfirmationApiError } from "../../src/lib/confirmations/types";

// Mock AuthContext
vi.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    token: "mock-auth-jwt",
    principal: {
      userId: "user-1",
      activeUniversityId: "univ-1",
      activeMembershipId: "mem-1",
      roles: ["ORGANIZER"],
      permissions: ["event:write"],
    },
    user: { id: "user-1", fullName: "Aarav Sharma" },
  }),
}));

describe("ConfirmationCard Component (Prompt 36)", () => {
  const baseT2Payload: ConfirmationCardPayload = {
    cardType: "CONFIRMATION_CARD",
    confirmationToken: "tok_test_t2_12345",
    riskTier: "T2",
    actionName: "Reserve Grand Hall B",
    targetEntity: "Grand Hall B (North Campus Center)",
    summary: {
      "Venue": "Grand Hall B",
      "Date": "March 15, 2025",
      "Liability Amount": "12500000", // paise format: ₹1,25,000.00
      "Capacity": "450 attendees",
    },
    expiresAt: new Date(Date.now() + 12 * 60 * 1000).toISOString(),
    status: "PENDING",
    consequences: [
      "Submits booking reservation to university facilities registrar.",
      "Deducts ₹1,25,000 from sanctioned departmental event budget.",
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders T2 confirmation card with header, summary, and consequences", () => {
    render(<ConfirmationCard payload={baseT2Payload} />);

    expect(screen.getByText("Reserve Grand Hall B")).toBeDefined();
    expect(screen.getByText(/Target: Grand Hall B/i)).toBeDefined();
    expect(screen.getByText(/T2 · Resource Commitment/i)).toBeDefined();
    expect(screen.getByText("PENDING")).toBeDefined();

    // Summary fields
    expect(screen.getByText("Grand Hall B")).toBeDefined();
    expect(screen.getByText("March 15, 2025")).toBeDefined();
    expect(screen.getByText("450 attendees")).toBeDefined();

    // Consequences section
    expect(screen.getByText(/What happens if you confirm\?/i)).toBeDefined();
    expect(screen.getByText(/Submits booking reservation to university facilities registrar/i)).toBeDefined();

    // Buttons
    expect(screen.getByRole("button", { name: /Confirm & Execute/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Cancel Request/i })).toBeDefined();
  });

  it("renders T3 high-impact card with critical badge and role requirement", () => {
    const t3Payload: ConfirmationCardPayload = {
      cardType: "CONFIRMATION_CARD",
      confirmationToken: "tok_test_t3_9999",
      riskTier: "T3",
      actionName: "Authorize Major Budget Revision",
      targetEntity: "ACM Student Chapter Account",
      summary: {
        "Revision Amount": "₹50,000.00",
        "Reason": "Additional international guest travel support",
      },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      status: "PENDING",
      requiresApprovalFromRole: "Dean of Academic Affairs",
    };

    render(<ConfirmationCard payload={t3Payload} />);

    expect(screen.getByText(/T3 · High Impact/i)).toBeDefined();
    expect(screen.getByText(/Requires authorization from role:/i)).toBeDefined();
    expect(screen.getByText("Dean of Academic Affairs")).toBeDefined();
  });

  it("formats countdown timer properly and detects expiration", () => {
    const futureExpiresAt = new Date(Date.now() + 5 * 60 * 1000 + 30 * 1000).toISOString();
    const payload: ConfirmationCardPayload = {
      ...baseT2Payload,
      expiresAt: futureExpiresAt,
    };

    render(<ConfirmationCard payload={payload} />);

    // Should contain "Expires in 05m" or similar
    expect(screen.getByText(/Expires in 05m/i)).toBeDefined();
  });

  it("renders already EXPIRED confirmation without action buttons", () => {
    const expiredPayload: ConfirmationCardPayload = {
      ...baseT2Payload,
      status: "EXPIRED",
      expiresAt: new Date(Date.now() - 60 * 1000).toISOString(),
    };

    render(<ConfirmationCard payload={expiredPayload} />);

    expect(screen.getByText("EXPIRED")).toBeDefined();
    expect(screen.getByText(/Confirmation expired/i)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Confirm & Execute/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Cancel Request/i })).toBeNull();
  });

  it("renders already CONFIRMED status banner without action buttons", () => {
    const confirmedPayload: ConfirmationCardPayload = {
      ...baseT2Payload,
      status: "CONFIRMED",
    };

    render(<ConfirmationCard payload={confirmedPayload} />);

    expect(screen.getByText("CONFIRMED")).toBeDefined();
    expect(screen.getByText(/Confirmed by authorized user/i)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Confirm & Execute/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Cancel Request/i })).toBeNull();
  });

  it("renders already REJECTED status banner without action buttons", () => {
    const rejectedPayload: ConfirmationCardPayload = {
      ...baseT2Payload,
      status: "REJECTED",
    };

    render(<ConfirmationCard payload={rejectedPayload} />);

    expect(screen.getByText("REJECTED")).toBeDefined();
    expect(screen.getByText(/Confirmation request declined/i)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Confirm & Execute/i })).toBeNull();
  });

  it("submits CONFIRM decision and updates card to CONFIRMED on success", async () => {
    const mockSuccessResponse = {
      status: "ok" as const,
      decision: "CONFIRM" as const,
      isSuccess: true,
      confirmation: {
        id: "conf-123",
        universityId: "univ-1",
        conversationId: "conv-1",
        agentRunId: "run-1",
        toolName: "reserve_venue",
        riskTier: "T2" as const,
        summary: {},
        payloadHash: "hash-123",
        confirmationToken: baseT2Payload.confirmationToken,
        status: "CONFIRMED" as const,
        expiresAt: baseT2Payload.expiresAt!,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };

    const decideSpy = vi
      .spyOn(confirmationClient, "decide")
      .mockResolvedValue(mockSuccessResponse);

    const onDecisionSuccess = vi.fn();

    render(
      <ConfirmationCard
        payload={baseT2Payload}
        onDecisionSuccess={onDecisionSuccess}
      />
    );

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Execute/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith(
        baseT2Payload.confirmationToken,
        { decision: "CONFIRM" },
        expect.objectContaining({ bearerToken: "mock-auth-jwt" })
      );
    });

    await waitFor(() => {
      expect(screen.getByText("CONFIRMED")).toBeDefined();
      expect(screen.getByText(/Confirmed by authorized user/i)).toBeDefined();
      expect(onDecisionSuccess).toHaveBeenCalledWith(mockSuccessResponse);
    });
  });

  it("submits REJECT decision and updates card to REJECTED on success", async () => {
    const mockRejectResponse = {
      status: "ok" as const,
      decision: "REJECT" as const,
      isSuccess: false,
      confirmation: {
        id: "conf-123",
        universityId: "univ-1",
        conversationId: "conv-1",
        agentRunId: "run-1",
        toolName: "reserve_venue",
        riskTier: "T2" as const,
        summary: {},
        payloadHash: "hash-123",
        confirmationToken: baseT2Payload.confirmationToken,
        status: "REJECTED" as const,
        expiresAt: baseT2Payload.expiresAt!,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };

    const decideSpy = vi
      .spyOn(confirmationClient, "decide")
      .mockResolvedValue(mockRejectResponse);

    const onDecisionSuccess = vi.fn();

    render(
      <ConfirmationCard
        payload={baseT2Payload}
        onDecisionSuccess={onDecisionSuccess}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: /Cancel Request/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith(
        baseT2Payload.confirmationToken,
        { decision: "REJECT" },
        expect.objectContaining({ bearerToken: "mock-auth-jwt" })
      );
    });

    await waitFor(() => {
      expect(screen.getByText("REJECTED")).toBeDefined();
      expect(screen.getByText(/Confirmation request declined/i)).toBeDefined();
    });
  });

  it("displays error message when decision API returns an error", async () => {
    vi.spyOn(confirmationClient, "decide").mockRejectedValue(
      new ConfirmationApiError("Insufficient authorization to commit university funds", "POLICY_DENIAL", 403)
    );

    render(<ConfirmationCard payload={baseT2Payload} />);

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Execute/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Insufficient authorization to commit university funds/i)).toBeDefined();
    });
  });

  it("transitions to EXPIRED when backend responds with 410 CONFIRMATION_EXPIRED", async () => {
    vi.spyOn(confirmationClient, "decide").mockRejectedValue(
      new ConfirmationApiError("Agent confirmation has expired", "CONFIRMATION_EXPIRED", 410)
    );

    render(<ConfirmationCard payload={baseT2Payload} />);

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Execute/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText("EXPIRED")).toBeDefined();
    });
  });
});

