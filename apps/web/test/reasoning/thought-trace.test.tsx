import { describe, it, expect } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  extractThoughtTrace,
  formatDurationMs,
} from "../../src/lib/reasoning/activity-transformer";
import { ThoughtTraceAccordion } from "../../src/components/reasoning/ThoughtTraceAccordion";
import { MessageBubble } from "../../src/components/chat/MessageBubble";
import { type MessageItem } from "../../src/lib/messages/client";

describe("Prompt 33: Safe Activity Transformer & Rule 14 Invariants", () => {
  it("formats millisecond durations cleanly", () => {
    expect(formatDurationMs(450)).toBe("450ms");
    expect(formatDurationMs(1800)).toBe("1.8s");
    expect(formatDurationMs(2000)).toBe("2.0s");
    expect(formatDurationMs(undefined)).toBeUndefined();
  });

  it("returns null for non-AGENT messages even if metadata contains trace data", () => {
    const userMsg: MessageItem = {
      id: "msg-user-1",
      conversationId: "conv-1",
      senderType: "USER",
      content: "Can you find a room?",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Planning steps",
          steps: [{ label: "Checking room", status: "completed" }],
        },
      },
    };

    expect(extractThoughtTrace(userMsg)).toBeNull();
  });

  it("transforms recognized tool names into safe human-readable activity labels", () => {
    const agentMsg: MessageItem = {
      id: "msg-agent-1",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "I found 2 available venues for your symposium.",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        thoughtTrace: {
          status: "completed",
          durationMs: 1840,
          steps: [
            { toolName: "check_availability", status: "completed", durationMs: 120 },
            { toolName: "academic_calendar", status: "completed", durationMs: 95 },
            { toolName: "get_venue_capacity", status: "completed", durationMs: 45 },
          ],
        },
      },
    };

    const trace = extractThoughtTrace(agentMsg);
    expect(trace).not.toBeNull();
    expect(trace?.status).toBe("completed");
    expect(trace?.durationMs).toBe(1840);
    expect(trace?.steps).toHaveLength(3);
    expect(trace?.steps[0]?.label).toBe("Checked venue availability");
    expect(trace?.steps[1]?.label).toBe("Checked academic calendar");
    expect(trace?.steps[2]?.label).toBe("Retrieved venue capacity");
  });

  it("strictly censors sensitive keys, raw arguments, and hidden prompts", () => {
    const agentMsgWithSecrets: MessageItem = {
      id: "msg-agent-2",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "Venues verified.",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "System prompt and execution details", // should be rejected by sanitizeText
          steps: [
            {
              toolName: "check_availability",
              status: "completed",
              description: '{"args":{"apiKey":"sk_secret_123","query":"SELECT * FROM users"}}', // raw json code block rejected
            },
            {
              toolName: "raw_thought", // sensitive keyword rejected
              status: "completed",
              description: "This is a private chain of thought with bearer token",
            },
            {
              toolName: "search_policies",
              status: "completed",
              description: "Checked compliance guidelines and risk requirements",
            },
          ],
        },
      },
    };

    const trace = extractThoughtTrace(agentMsgWithSecrets);
    expect(trace).not.toBeNull();
    // Raw JSON description should be replaced by safe default or stripped
    expect(trace?.steps[0]?.description).toBe("Cross-referenced campus room schedules");
    // "raw_thought" step is sensitive and skipped
    const labels = trace?.steps.map((s) => s.label);
    expect(labels).not.toContain("raw_thought");
    expect(labels).toContain("Verified university event policy");
  });
});

describe("Prompt 33: ThoughtTraceAccordion Component", () => {
  const mockTrace = {
    id: "trace-test-1",
    title: "Checked 3 planning constraints",
    status: "completed" as const,
    durationMs: 1800,
    steps: [
      {
        id: "step-1",
        label: "Checked venue availability",
        status: "completed" as const,
        description: "Cross-referenced campus room schedules",
        durationMs: 120,
      },
      {
        id: "step-2",
        label: "Checked academic calendar",
        status: "completed" as const,
        description: "Verified term dates, exams, and holidays",
        durationMs: 95,
      },
      {
        id: "step-3",
        label: "Retrieved venue capacity",
        status: "completed" as const,
        description: "Assessed fire code limits and seat counts",
        durationMs: 45,
      },
    ],
  };

  it("renders collapsed by default with trigger summary and duration", () => {
    render(<ThoughtTraceAccordion trace={mockTrace} />);

    // Accordion root has closed state
    const container = screen.getByTestId("thought-trace-accordion");
    expect(container.getAttribute("data-state")).toBe("closed");

    // Trigger button is visible
    const trigger = screen.getByRole("button", { name: /checked 3 planning constraints/i });
    expect(trigger).toBeDefined();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("· 1.8s")).toBeDefined();

    // Steps should NOT be rendered in the DOM when collapsed
    expect(screen.queryByText("Cross-referenced campus room schedules")).toBeNull();
  });

  it("expands to show activity steps when clicked, and collapses on second click", () => {
    render(<ThoughtTraceAccordion trace={mockTrace} />);

    const trigger = screen.getByRole("button", { name: /checked 3 planning constraints/i });

    // Expand
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: /agent activity trace details/i })).toBeDefined();

    expect(screen.getByText("Checked venue availability")).toBeDefined();
    expect(screen.getByText("Cross-referenced campus room schedules")).toBeDefined();
    expect(screen.getByText("120ms")).toBeDefined();

    expect(screen.getByText("Checked academic calendar")).toBeDefined();
    expect(screen.getByText("Retrieved venue capacity")).toBeDefined();

    // Collapse again
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Cross-referenced campus room schedules")).toBeNull();
  });

  it("integrates seamlessly into MessageBubble for AGENT turns", () => {
    const agentMessage: MessageItem = {
      id: "agent-msg-123",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "Here are the confirmed reservation details.",
      createdAt: new Date().toISOString(),
      messageMetadata: {
        thoughtTrace: mockTrace,
      },
    };

    render(<MessageBubble message={agentMessage} allMessages={[agentMessage]} />);

    // Accordion trigger is present above message markdown
    expect(screen.getByRole("button", { name: /checked 3 planning constraints/i })).toBeDefined();
    expect(screen.getByText("Here are the confirmed reservation details.")).toBeDefined();
  });
});
