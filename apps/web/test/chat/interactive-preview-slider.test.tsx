import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { InteractivePreviewSlider } from "../../src/components/chat/InteractivePreviewSlider";
import { PREVIEW_SCENARIOS } from "../../src/lib/interactive-preview";
import { createSimulatedTurn } from "../../src/lib/agent-plan/mock-simulation";

describe("InteractivePreviewSlider Component", () => {
  it("renders the interactive preview ribbon header and controls", () => {
    const onSelectScenario = vi.fn();
    render(<InteractivePreviewSlider onSelectScenario={onSelectScenario} />);

    expect(screen.getByText(/Interactive Preview:/i)).toBeDefined();
    expect(screen.getByRole("region", { name: /Interactive component preview slider/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Slide previews left/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Slide previews right/i })).toBeDefined();
  });

  it("renders every registered preview scenario pill", () => {
    const onSelectScenario = vi.fn();
    render(<InteractivePreviewSlider onSelectScenario={onSelectScenario} />);

    for (const scenario of PREVIEW_SCENARIOS) {
      expect(screen.getByText(scenario.label)).toBeDefined();
    }
  });

  it("calls onSelectScenario with the corresponding scenario ID when a pill is clicked", () => {
    const onSelectScenario = vi.fn();
    render(<InteractivePreviewSlider onSelectScenario={onSelectScenario} />);

    const budgetPill = screen.getByRole("button", { name: /Simulate Budget Table/i });
    fireEvent.click(budgetPill);

    expect(onSelectScenario).toHaveBeenCalledWith("budget");

    const comparisonPill = screen.getByRole("button", { name: /Simulate Option Comparison/i });
    fireEvent.click(comparisonPill);

    expect(onSelectScenario).toHaveBeenCalledWith("comparison");
  });
});

describe("Interactive Simulation Scenarios", () => {
  it("creates valid OptionComparisonCard payload on 'comparison' scenario", () => {
    const turn = createSimulatedTurn("comparison");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("OPTION_COMPARISON_CARD");
    expect(turn.agentMessage.content).toContain("venue comparison matrix");
  });

  it("creates valid BudgetTableCard payload on 'budget' scenario", () => {
    const turn = createSimulatedTurn("budget");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("BUDGET_TABLE_CARD");
    expect(turn.agentMessage.content).toContain("sanctioned budget allocation");
  });

  it("creates valid TicketQrCard payload on 'ticket' scenario", () => {
    const turn = createSimulatedTurn("ticket");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("TICKET_QR_CARD");
    expect(turn.agentMessage.content).toContain("VIP Admission Pass");
  });

  it("creates valid ApprovalDecisionCard payload on 'approval' scenario", () => {
    const turn = createSimulatedTurn("approval");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("APPROVAL_DECISION_CARD");
    expect(turn.agentMessage.content).toContain("governance approval request");
  });

  it("creates valid ConfirmationCard payload on 'confirmation' scenario", () => {
    const turn = createSimulatedTurn("confirmation");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("CONFIRMATION_CARD");
    expect(turn.agentMessage.content).toContain("Tier 2 Commitment Gate");
  });

  it("creates valid LeaderboardCard payload on 'leaderboard' scenario", () => {
    const turn = createSimulatedTurn("leaderboard");
    expect(turn.agentMessage.uiPayload?.cardType).toBe("LEADERBOARD_CARD");
    expect(turn.agentMessage.content).toContain("final standings");
  });

  it("creates valid AgentPlanTracker on 'plan' scenario", () => {
    const turn = createSimulatedTurn("plan");
    expect(turn.plan).toBeDefined();
    expect(turn.plan?.steps.length).toBe(5);
  });

  it("creates valid ThoughtTraceAccordion on 'trace' scenario", () => {
    const turn = createSimulatedTurn("trace");
    expect(turn.agentMessage.messageMetadata?.thoughtTrace).toBeDefined();
    expect(turn.agentMessage.messageMetadata?.thoughtTrace?.steps.length).toBe(4);
  });
});

