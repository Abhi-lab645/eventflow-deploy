import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MessageBubble } from "../../src/components/chat/MessageBubble";
import { MessageAttachmentPreview } from "../../src/components/chat/MessageAttachmentPreview";
import { MessageReplyQuote } from "../../src/components/chat/MessageReplyQuote";
import { type MessageItem, type MessageAttachmentItem } from "../../src/lib/messages/client";

describe("MessageBubble & Content Components (Prompt 32)", () => {
  const sampleMessages: MessageItem[] = [
    {
      id: "msg-user-1",
      conversationId: "conv-1",
      senderType: "USER",
      content: "Can we review the budget for catering?",
      createdAt: "2026-11-13T10:00:00.000Z",
      user: {
        id: "usr-1",
        fullName: "Aarav Mehta",
        email: "aarav@iitb.ac.in",
      },
    },
    {
      id: "msg-agent-1",
      conversationId: "conv-1",
      senderType: "AGENT",
      content: "## Catering Estimates\n\nTotal estimate is **₹45,000** for 300 delegates.",
      replyToMessageId: "msg-user-1",
      createdAt: "2026-11-13T10:01:00.000Z",
      attachments: [
        {
          id: "att-1",
          fileId: "file-12345678-abcd",
          caption: "Final catering quotation",
          file: {
            id: "file-12345678-abcd",
            fileName: "Catering_Quote.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 245000,
            isPublic: false,
          },
        },
      ],
    },
    {
      id: "msg-sys-1",
      conversationId: "conv-1",
      senderType: "SYSTEM",
      content: "Venue manager joined the conversation.",
      createdAt: "2026-11-13T10:02:00.000Z",
    },
    {
      id: "msg-tool-1",
      conversationId: "conv-1",
      senderType: "TOOL",
      content: '{"tool":"check_availability","args":{"hallId":"hall-1"}}',
      createdAt: "2026-11-13T10:02:30.000Z",
    },
  ];

  it("renders USER message in right-aligned bubble with user content and time", () => {
    const userMsg = sampleMessages[0]!;
    const { container } = render(
      <MessageBubble message={userMsg} allMessages={sampleMessages} />
    );

    expect(screen.getByText("Can we review the budget for catering?")).toBeDefined();
    const wrapper = container.querySelector("#msg-msg-user-1");
    expect(wrapper).toBeDefined();
    expect(wrapper?.className).toContain("justify-end");
  });

  it("renders AGENT message directly on canvas with EF brand icon and Markdown", () => {
    const agentMsg = sampleMessages[1]!;
    const { container } = render(
      <MessageBubble message={agentMsg} allMessages={sampleMessages} />
    );

    expect(screen.getByText("EF")).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Catering Estimates" })).toBeDefined();
    expect(screen.getByText("₹45,000")).toBeDefined();

    const wrapper = container.querySelector("#msg-msg-agent-1");
    expect(wrapper).toBeDefined();
    expect(wrapper?.className).toContain("justify-start");
  });

  it("renders reply-to quote and triggers scroll targeting on click", () => {
    const agentMsg = sampleMessages[1]!;
    const onScrollToMessage = vi.fn();

    render(
      <MessageBubble
        message={agentMsg}
        allMessages={sampleMessages}
        onScrollToMessage={onScrollToMessage}
      />
    );

    // The reply quote shows author name and excerpt
    expect(screen.getByText("Aarav Mehta")).toBeDefined();
    expect(screen.getByText(/Can we review the budget/i)).toBeDefined();

    const quoteBtn = screen.getByRole("button", { name: /In reply to Aarav Mehta/i });
    fireEvent.click(quoteBtn);
    expect(onScrollToMessage).toHaveBeenCalledWith("msg-user-1");
  });

  it("renders file attachment preview with metadata and authorized download button (Prompt 39)", () => {
    const attachment: MessageAttachmentItem = {
      id: "att-pdf",
      fileId: "file-99",
      caption: "Logistics Map",
      file: {
        id: "file-99",
        fileName: "Campus_Map.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 1048576, // 1.0 MB
        isPublic: false,
      },
    };

    render(<MessageAttachmentPreview attachment={attachment} />);

    expect(screen.getByText("Campus_Map.pdf")).toBeDefined();
    expect(screen.getByText("1.0 MB")).toBeDefined();
    expect(screen.getByText("PDF")).toBeDefined();
    expect(screen.getByText("Logistics Map")).toBeDefined();
    const downloadBtn = screen.getByRole("button", { name: "Download Campus_Map.pdf" });
    expect(downloadBtn).toBeDefined();
  });

  it("renders SYSTEM message as a subdued centered notice", () => {
    const sysMsg = sampleMessages[2]!;
    render(<MessageBubble message={sysMsg} allMessages={sampleMessages} />);

    expect(screen.getByText("Venue manager joined the conversation.")).toBeDefined();
  });

  it("strictly suppresses raw internal TOOL messages (Rule 14 & Section 6)", () => {
    const toolMsg = sampleMessages[3]!;
    const { container } = render(
      <MessageBubble message={toolMsg} allMessages={sampleMessages} />
    );

    // Must be completely null / empty
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText(/check_availability/i)).toBeNull();
  });

  it("shows graceful fallback when reply-to message is not in loaded thread", () => {
    render(
      <MessageReplyQuote
        replyToMessageId="missing-id"
        allMessages={sampleMessages}
      />
    );

    expect(screen.getByText("Original message unavailable")).toBeDefined();
  });
});

