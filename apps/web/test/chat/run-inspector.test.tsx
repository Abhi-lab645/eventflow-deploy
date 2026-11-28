import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { runInspectorClient, RunInspectorApiError } from "../../src/lib/run-inspector/client";
import { RunInspectorDrawer } from "../../src/components/chat/RunInspectorDrawer";
import { MessageBubble } from "../../src/components/chat/MessageBubble";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { authClient } from "../../src/lib/auth/client";
import { type MessageItem } from "../../src/lib/messages/client";

const mockAdminAuth = {
  status: "ok" as const,
  user: {
    id: "usr-admin",
    email: "admin@iitb.ac.in",
    fullName: "Admin User",
    accountStatus: "ACTIVE",
    isSuperadmin: false,
  },
  principal: {
    userId: "usr-admin",
    activeUniversityId: "univ-1",
    activeMembershipId: "mem-admin",
    isSuperadmin: false,
    roles: ["UNIVERSITY_ADMIN"],
    permissions: ["agent.inspect", "audit.read"],
  },
  memberships: [],
};

const mockStudentAuth = {
  status: "ok" as const,
  user: {
    id: "usr-student",
    email: "student@iitb.ac.in",
    fullName: "Student User",
    accountStatus: "ACTIVE",
    isSuperadmin: false,
  },
  principal: {
    userId: "usr-student",
    activeUniversityId: "univ-1",
    activeMembershipId: "mem-student",
    isSuperadmin: false,
    roles: ["STUDENT"],
    permissions: [],
  },
  memberships: [],
};

const mockInspectionData = {
  status: "ok" as const,
  messageId: "msg-123",
  conversationId: "conv-456",
  inspectedAt: "2026-11-15T12:00:00.000Z",
  runs: [
    {
      id: "run-789",
      status: "COMPLETED",
      provider: "ollama",
      modelName: "qwen3.5:4b",
      fastModelName: null,
      reasoningModelName: "qwen3.5:4b",
      specialists: ["Admin"],
      timing: {
        startedAt: "2026-11-15T11:59:58.000Z",
        completedAt: "2026-11-15T12:00:00.000Z",
        durationMs: 2000,
        activeExecutionMs: 1800,
        confirmationWaitingMs: 200,
      },
      usage: {
        promptTokens: 520,
        completionTokens: 85,
        totalTokens: 605,
        estimatedCost: 0,
      },
      errorMessage: null,
      plan: {
        id: "plan-1",
        goal: "Check calendar and verify venues",
        status: "COMPLETED",
        steps: [
          {
            id: "step-1",
            stepNumber: 1,
            actionType: "tool_execution",
            description: "Check academic calendar",
            status: "SUCCESS",
            executedAt: "2026-11-15T11:59:59.000Z",
          },
        ],
      },
      toolExecutions: [
        {
          id: "tool-1",
          name: "check_academic_calendar",
          status: "SUCCESS" as const,
          riskTier: "T0" as const,
          durationMs: 45,
          executedAt: "2026-11-15T11:59:59.000Z",
          stepId: "step-1",
          confirmationId: null,
          input: { month: 12 },
          output: { events: [{ title: "Exams", date: "2026-12-10" }] },
          errorCode: null,
        },
      ],
      confirmations: [],
    },
  ],
};

function renderWithAdmin(ui: React.ReactNode) {
  vi.spyOn(authClient, "getMe").mockResolvedValue(mockAdminAuth as any);
  return render(
    <TooltipProvider>
      <AuthProvider>{ui}</AuthProvider>
    </TooltipProvider>,
  );
}

function renderWithStudent(ui: React.ReactNode) {
  vi.spyOn(authClient, "getMe").mockResolvedValue(mockStudentAuth as any);
  return render(
    <TooltipProvider>
      <AuthProvider>{ui}</AuthProvider>
    </TooltipProvider>,
  );
}

describe("Prompt 55: Run Inspector Frontend Component & Client Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("runInspectorClient", () => {
    it("validates required parameters before fetch", async () => {
      await expect(runInspectorClient.getRunInspection("", "msg-1")).rejects.toThrow(
        RunInspectorApiError,
      );
      await expect(runInspectorClient.getRunInspection("conv-1", "")).rejects.toThrow(
        RunInspectorApiError,
      );
    });

    it("fetches run inspection DTO successfully", async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockInspectionData,
      } as any);

      const result = await runInspectorClient.getRunInspection("conv-456", "msg-123", {
        bearerToken: "test-token",
      });

      expect(result.status).toBe("ok");
      expect(result.runs).toHaveLength(1);
      expect(result.runs[0]?.modelName).toBe("qwen3.5:4b");
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/conversations/conv-456/messages/msg-123/run-inspector",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer test-token",
          }),
        }),
      );
    });

    it("handles 403 Forbidden properly with error envelope", async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({
          error: { code: "FORBIDDEN", message: "User lacks permission to inspect agent runs." },
        }),
      } as any);

      await expect(
        runInspectorClient.getRunInspection("conv-456", "msg-123"),
      ).rejects.toThrow("User lacks permission to inspect agent runs.");
    });
  });

  describe("RunInspectorDrawer Component", () => {
    it("does not render when isOpen is false", () => {
      const { container } = renderWithAdmin(
        <RunInspectorDrawer
          conversationId="conv-456"
          messageId="msg-123"
          isOpen={false}
          onClose={() => {}}
        />,
      );
      expect(container.firstChild).toBeNull();
    });

    it("renders drawer and displays run metrics and tools when open", async () => {
      vi.spyOn(runInspectorClient, "getRunInspection").mockResolvedValue(mockInspectionData as any);

      renderWithAdmin(
        <RunInspectorDrawer
          conversationId="conv-456"
          messageId="msg-123"
          messageSnippet="Check calendar"
          isOpen={true}
          onClose={() => {}}
        />,
      );

      // Verify drawer header and snippet
      expect(screen.getByRole("dialog")).toBeDefined();
      expect(screen.getByText("Run Inspector")).toBeDefined();
      expect(screen.getByText('"Check calendar"')).toBeDefined();

      // Wait for inspection data to load
      await waitFor(() => {
        expect(screen.getByText("Execution Overview")).toBeDefined();
      });

      // Verify metrics
      expect(screen.getByText("2.00 s")).toBeDefined();
      expect(screen.getByText("qwen3.5:4b")).toBeDefined();
      expect(screen.getByText("check_academic_calendar")).toBeDefined();
      expect(screen.getByText("T0 Read")).toBeDefined();
    });

    it("toggles expandable JSON accordion and supports copying", async () => {
      vi.spyOn(runInspectorClient, "getRunInspection").mockResolvedValue(mockInspectionData as any);

      // Mock navigator.clipboard
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: { writeText: writeTextMock },
      });

      renderWithAdmin(
        <RunInspectorDrawer
          conversationId="conv-456"
          messageId="msg-123"
          isOpen={true}
          onClose={() => {}}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("check_academic_calendar")).toBeDefined();
      });

      // Initially expanded (first tool is auto-expanded)
      expect(screen.getByText("Sanitized Parameters (Input)")).toBeDefined();

      // Find copy button and click
      const copyButtons = screen.getAllByRole("button", { name: /copy/i });
      expect(copyButtons[0]).toBeDefined();
      fireEvent.click(copyButtons[0]!);

      expect(writeTextMock).toHaveBeenCalledWith(JSON.stringify({ month: 12 }, null, 2));
    });

    it("displays empty state when message has no associated run", async () => {
      vi.spyOn(runInspectorClient, "getRunInspection").mockResolvedValue({
        status: "ok",
        messageId: "msg-empty",
        conversationId: "conv-456",
        inspectedAt: new Date().toISOString(),
        runs: [],
      } as any);

      renderWithAdmin(
        <RunInspectorDrawer
          conversationId="conv-456"
          messageId="msg-empty"
          isOpen={true}
          onClose={() => {}}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("No autonomous run recorded")).toBeDefined();
      });
    });

    it("calls onClose when close button is clicked", async () => {
      const handleClose = vi.fn();
      vi.spyOn(runInspectorClient, "getRunInspection").mockResolvedValue(mockInspectionData as any);

      renderWithAdmin(
        <RunInspectorDrawer
          conversationId="conv-456"
          messageId="msg-123"
          isOpen={true}
          onClose={handleClose}
        />,
      );

      const closeBtn = screen.getByLabelText("Close run inspector");
      fireEvent.click(closeBtn);

      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("MessageBubble 'Inspect run' Action Visibility", () => {
    const mockAgentMessage: MessageItem = {
      id: "msg-agent-1",
      conversationId: "conv-456",
      senderType: "AGENT",
      content: "Here are the calendar events.",
      createdAt: "2026-11-15T12:00:00Z",
      messageMetadata: { agentRunId: "run-789" },
    };

    it("renders 'Inspect run' button for authorized administrator", async () => {
      const handleInspect = vi.fn();

      renderWithAdmin(
        <MessageBubble
          message={mockAgentMessage}
          allMessages={[mockAgentMessage]}
          onInspectRun={handleInspect}
        />,
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Inspect AI agent run")).toBeDefined();
      });

      const inspectBtn = screen.getByLabelText("Inspect AI agent run");
      fireEvent.click(inspectBtn);

      expect(handleInspect).toHaveBeenCalledWith("msg-agent-1", "Here are the calendar events.");
    });

    it("hides 'Inspect run' button from ordinary student", async () => {
      const handleInspect = vi.fn();

      renderWithStudent(
        <MessageBubble
          message={mockAgentMessage}
          allMessages={[mockAgentMessage]}
          onInspectRun={handleInspect}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("Here are the calendar events.")).toBeDefined();
      });

      expect(screen.queryByLabelText("Inspect AI agent run")).toBeNull();
    });
  });
});
