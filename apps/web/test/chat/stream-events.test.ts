import { describe, it, expect } from "vitest";
import {
  safeJsonParse,
  sanitizePublicText,
  processThoughtEvent,
  processToolCallEvent,
  processPlanUpdateEvent,
  processUiCardEvent,
} from "../../src/lib/chat-stream/stream-events";

describe("Stream Events Processor (Prompt 38 & Rule 14)", () => {
  describe("safeJsonParse", () => {
    it("parses valid JSON string", () => {
      expect(safeJsonParse<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
    });

    it("returns null on malformed JSON without throwing", () => {
      expect(safeJsonParse('{"a":')).toBeNull();
      expect(safeJsonParse("not json")).toBeNull();
    });
  });

  describe("sanitizePublicText (Rule 14)", () => {
    it("preserves safe event management prose", () => {
      const text = "Checking Hall A booking schedule for Dec 15.";
      expect(sanitizePublicText(text)).toBe(text);
    });

    it("scrubs sensitive keywords like system_prompt, password, api_key", () => {
      expect(sanitizePublicText("Here is the system_prompt for Claude")).toBe("Processing activity safely…");
      expect(sanitizePublicText("Using api_key sk-12345")).toBe("Processing activity safely…");
      expect(sanitizePublicText("Token Bearer eyJhbGciOi...")).toBe("Processing activity safely…");
      expect(sanitizePublicText("Database_URL postgres://admin:secret@host")).toBe("Processing activity safely…");
    });

    it("rejects raw JSON or code blocks", () => {
      expect(sanitizePublicText('{"sql": "SELECT * FROM users"}', "Fallback")).toBe("Fallback");
      expect(sanitizePublicText("```python\nprint(secret)\n```", "Fallback")).toBe("Fallback");
    });
  });

  describe("processThoughtEvent", () => {
    it("maps thought payload into safe PublicActivity item", () => {
      const activity = processThoughtEvent({
        thought: "Verified capacity against fire code standards.",
        stepNumber: 1,
      });

      expect(activity.title).toBe("Verified capacity against fire code standards.");
      expect(activity.status).toBe("completed");
      expect(activity.id).toBeDefined();
    });

    it("sanitizes thoughts containing sensitive keywords", () => {
      const activity = processThoughtEvent({
        thought: "Exposed private_key during calculation",
      });

      expect(activity.title).toBe("Processing activity safely…");
    });
  });

  describe("processToolCallEvent", () => {
    it("maps known tools to friendly labels", () => {
      const activity = processToolCallEvent({
        toolName: "check_availability",
        status: "EXECUTED",
        durationMs: 120,
      });

      expect(activity.title).toBe("Checked venue availability");
      expect(activity.status).toBe("completed");
      expect(activity.toolName).toBe("check_availability");
    });

    it("maps unknown tools safely without leaking inputs", () => {
      const activity = processToolCallEvent({
        toolName: "custom_room_scanner",
        status: "CALLING",
      });

      expect(activity.title).toBe("Used custom room scanner");
      expect(activity.status).toBe("running");
    });

    it("handles failed tool executions", () => {
      const activity = processToolCallEvent({
        toolName: "search_policies",
        status: "FAILED",
      });

      expect(activity.status).toBe("failed");
    });
  });

  describe("processPlanUpdateEvent", () => {
    it("normalizes plan steps and statuses into PublicAgentPlan", () => {
      const plan = processPlanUpdateEvent({
        planId: "plan-1",
        goal: "Coordinate Annual Tech Symposium",
        steps: [
          { stepNumber: 1, actionType: "CHECK", description: "Verify venue", status: "COMPLETED" },
          { stepNumber: 2, actionType: "CONFIRM", description: "Lock booking", status: "RUNNING" },
          { stepNumber: 3, actionType: "NOTIFY", description: "Email team", status: "PENDING" },
        ],
      });

      expect(plan.id).toBe("plan-1");
      expect(plan.goal).toBe("Coordinate Annual Tech Symposium");
      expect(plan.status).toBe("IN_PROGRESS");
      expect(plan.steps).toHaveLength(3);
      expect(plan.steps[0]?.status).toBe("COMPLETED");
      expect(plan.steps[1]?.status).toBe("RUNNING");
      expect(plan.steps[2]?.status).toBe("PENDING");
    });

    it("uses the final server plan status after a failed attempt is recovered", () => {
      const plan = processPlanUpdateEvent({
        planId: "plan-recovered",
        goal: "Look up the academic calendar",
        status: "COMPLETED",
        steps: [
          { stepNumber: 1, actionType: "LOOKUP", description: "Retry invalid date query", status: "FAILED" },
          { stepNumber: 2, actionType: "LOOKUP", description: "Read calendar results", status: "COMPLETED" },
        ],
      });

      expect(plan.status).toBe("COMPLETED");
      expect(plan.steps[0]?.status).toBe("FAILED");
      expect(plan.steps[1]?.status).toBe("COMPLETED");
    });
  });

  describe("processUiCardEvent", () => {
    it("validates and parses valid ConfirmationCard payload", () => {
      const card = processUiCardEvent({
        cardType: "CONFIRMATION_CARD",
        riskTier: "T2",
        cardData: {
          confirmationToken: "tok-abc-123",
          actionName: "Book Main Auditorium",
          summary: { venue: "Auditorium", date: "2026-12-15" },
        },
      });

      expect(card).not.toBeNull();
      expect(card?.cardType).toBe("CONFIRMATION_CARD");
      if (card && card.cardType === "CONFIRMATION_CARD") {
        expect(card.confirmationToken).toBe("tok-abc-123");
        expect(card.actionName).toBe("Book Main Auditorium");
      }
    });

    it("returns null for malformed or missing card payload", () => {
      const card = processUiCardEvent({
        cardType: "CONFIRMATION_CARD",
        cardData: {}, // missing confirmationToken & actionName
      });

      expect(card).toBeNull();
    });
  });
});
