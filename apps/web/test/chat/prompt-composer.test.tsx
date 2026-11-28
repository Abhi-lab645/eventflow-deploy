import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PromptComposer } from "../../src/components/chat/PromptComposer";
import { validateAttachment, formatBytes } from "../../src/lib/composer/validation";
import { getRoleStarterSuggestions } from "../../src/lib/composer/suggestions";
import { fileClient } from "../../src/lib/files/client";

// Mock AuthContext
vi.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    token: "mock-jwt",
    principal: {
      userId: "user-organizer",
      activeUniversityId: "univ-1",
      activeMembershipId: "mem-1",
      roles: ["ORGANIZER"],
      permissions: ["event:write"],
    },
    user: { id: "user-organizer", fullName: "Aarav Sharma" },
  }),
}));

// Mock fileClient (Prompt 39)
vi.mock("../../src/lib/files/client", () => ({
  fileClient: {
    uploadFile: vi.fn(),
    downloadFile: vi.fn(),
    getSignedDownloadUrl: vi.fn(),
  },
}));

describe("PromptComposer Component (Prompt 37)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fileClient.uploadFile).mockImplementation((file: File) =>
      Promise.resolve({
        id: `file-srv-${file.name.replace(/[^a-zA-Z0-9]/g, "")}`,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSizeBytes: String(file.size),
        isPublic: false,
        universityId: "univ-1",
        storageProvider: "LOCAL",
        uploadedByUserId: "user-organizer",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
    vi.mocked(fileClient.downloadFile).mockResolvedValue(undefined);
    vi.mocked(fileClient.getSignedDownloadUrl).mockResolvedValue({
      downloadUrl: "https://api.eventflow.edu/api/files/signed/test",
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    });
  });

  it("renders composer with placeholder and disabled send button when empty", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    expect(textarea).toBeDefined();

    const sendBtn = screen.getByLabelText("Send message");
    expect(sendBtn).toBeDefined();
    expect(sendBtn.hasAttribute("disabled")).toBe(true);
  });

  it("contextualizes placeholder with activeEventTitle when provided", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} activeEventTitle="Spring Tech Symposium 2025" />);

    const textarea = screen.getByLabelText("Message prompt composer");
    expect(textarea.getAttribute("placeholder")).toBe("Ask about Spring Tech Symposium 2025…");
  });

  it("enables send button when text is typed and submits on click", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    fireEvent.change(textarea, { target: { value: "Please reserve Grand Hall B" } });

    const sendBtn = screen.getByLabelText("Send message");
    expect(sendBtn.hasAttribute("disabled")).toBe(false);

    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Please reserve Grand Hall B",
          attachments: [],
        })
      );
    });

    // Content is cleared after successful send
    expect((textarea as HTMLTextAreaElement).value).toBe("");
  });

  it("submits on Enter key when not shiftKey", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    fireEvent.change(textarea, { target: { value: "Draft event proposal" } });

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Draft event proposal",
        })
      );
    });
  });

  it("does not submit on Shift+Enter (allows multiline typing)", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    fireEvent.change(textarea, { target: { value: "Paragraph 1" } });

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it("does not submit during IME composition", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    fireEvent.change(textarea, { target: { value: "Namaste" } });

    // Simulate IME composition start (e.g. Hindi or Japanese input)
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    expect(onSend).not.toHaveBeenCalled();

    // End IME composition
    fireEvent.compositionEnd(textarea);
  });

  it("preserves draft text on submission failure", async () => {
    const onSend = vi.fn().mockRejectedValue(new Error("Network timeout"));
    render(<PromptComposer onSend={onSend} />);

    const textarea = screen.getByLabelText("Message prompt composer");
    fireEvent.change(textarea, { target: { value: "Important drafted text" } });

    const sendBtn = screen.getByLabelText("Send message");
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(screen.getByText(/Network timeout/i)).toBeDefined();
      // Draft text is preserved
      expect((textarea as HTMLTextAreaElement).value).toBe("Important drafted text");
    });
  });

  it("renders role-aware starter chips for the authenticated Organizer role", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    expect(screen.getByText("Plan New Event")).toBeDefined();
    expect(screen.getByText("Check Venue Availability")).toBeDefined();
    expect(screen.getByText("Review Budget Allocation")).toBeDefined();
  });

  it("populates textarea when clicking a starter chip without auto-sending", () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    const chip = screen.getByText("Check Venue Availability");
    fireEvent.click(chip);

    const textarea = screen.getByLabelText("Message prompt composer") as HTMLTextAreaElement;
    expect(textarea.value).toContain("Grand Hall B");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("renders stop generation button when isGenerating is true", () => {
    const onSend = vi.fn();
    const onStop = vi.fn();
    render(<PromptComposer onSend={onSend} isGenerating={true} onStopGeneration={onStop} />);

    const stopBtn = screen.getByLabelText("Stop AI response generation");
    expect(stopBtn).toBeDefined();

    fireEvent.click(stopBtn);
    expect(onStop).toHaveBeenCalled();
  });

  it("stages file attachments and allows removing them", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<PromptComposer onSend={onSend} />);

    const file = new File(["dummy pdf content"], "hall_booking_receipt.pdf", {
      type: "application/pdf",
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeDefined();

    // Mock file input change
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText("hall_booking_receipt.pdf")).toBeDefined();
      expect(screen.getByText("Uploaded")).toBeDefined();
    });

    // Remove attachment
    const removeBtn = screen.getByLabelText("Remove hall_booking_receipt.pdf");
    fireEvent.click(removeBtn);

    await waitFor(() => {
      expect(screen.queryByText("hall_booking_receipt.pdf")).toBeNull();
    });
  });

  it("rejects files exceeding 10MB or 0 bytes with validation error", async () => {
    const onSend = vi.fn();
    render(<PromptComposer onSend={onSend} />);

    // Empty file (0 bytes)
    const emptyFile = new File([], "empty.txt", { type: "text/plain" });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [emptyFile] } });

    await waitFor(() => {
      expect(screen.getByText(/is empty/i)).toBeDefined();
    });
  });
});

describe("Composer Helper Utilities", () => {
  it("formats byte sizes correctly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1024 * 1024 * 2.5)).toBe("2.5 MB");
  });

  it("validates file attachments against size and mime constraints", () => {
    const validFile = new File(["sample"], "valid.pdf", { type: "application/pdf" });
    expect(validateAttachment(validFile).valid).toBe(true);

    const emptyFile = new File([], "empty.pdf", { type: "application/pdf" });
    expect(validateAttachment(emptyFile).valid).toBe(false);

    // Oversized > 10MB
    const oversizedFile = new File([""], "huge.pdf", { type: "application/pdf" });
    Object.defineProperty(oversizedFile, "size", { value: 11 * 1024 * 1024 });
    expect(validateAttachment(oversizedFile).valid).toBe(false);
  });

  it("generates role-appropriate suggestions for various roles", () => {
    const studentSuggestions = getRoleStarterSuggestions(["STUDENT"]);
    expect(studentSuggestions.some((s) => s.label.includes("Registrations"))).toBe(true);

    const approverSuggestions = getRoleStarterSuggestions(["HOD"]);
    expect(approverSuggestions.some((s) => s.label.includes("Approvals"))).toBe(true);

    const financeSuggestions = getRoleStarterSuggestions(["FINANCE"]);
    expect(financeSuggestions.some((s) => s.label.includes("Audit Expense"))).toBe(true);
  });
});

