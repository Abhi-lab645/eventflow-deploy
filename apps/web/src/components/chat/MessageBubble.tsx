"use client";

import React from "react";
import { Info, Terminal } from "lucide-react";
import { type MessageItem } from "../../lib/messages/client";
import { useOptionalAuth } from "../../contexts/AuthContext";
import { MessageMarkdown } from "./MessageMarkdown";
import { MessageReplyQuote } from "./MessageReplyQuote";
import { MessageAttachmentPreview } from "./MessageAttachmentPreview";
import { extractThoughtTrace } from "../../lib/reasoning/activity-transformer";
import { ThoughtTraceAccordion } from "../reasoning/ThoughtTraceAccordion";
import { extractAgentPlan } from "../../lib/agent-plan/presentation";
import { type PublicAgentPlan } from "../../lib/agent-plan/types";
import { AgentPlanTracker } from "../reasoning/AgentPlanTracker";
import { GenerativeUiCardRenderer } from "../cards/GenerativeUiCardRenderer";
import { cn } from "../../lib/utils";

interface MessageBubbleProps {
  message: MessageItem;
  allMessages: MessageItem[];
  activePlan?: PublicAgentPlan | null;
  onScrollToMessage?: (messageId: string) => void;
  onConfirmationDecision?: () => void;
  onInspectRun?: (messageId: string, snippet?: string) => void;
  className?: string;
}

function formatMessageTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function MessageBubble({
  message,
  allMessages,
  activePlan,
  onScrollToMessage,
  onConfirmationDecision,
  onInspectRun,
  className,
}: MessageBubbleProps) {
  const auth = useOptionalAuth();
  const principal = auth?.principal;
  const canInspect = Boolean(
    principal?.isSuperadmin ||
      principal?.roles?.includes("SUPERADMIN") ||
      principal?.roles?.includes("UNIVERSITY_ADMIN") ||
      principal?.permissions?.includes("audit.read") ||
      principal?.permissions?.includes("agent.inspect"),
  );

  const { senderType, content, replyToMessageId, attachments, createdAt, id } = message;
  const timeFormatted = formatMessageTime(createdAt);

  // 1. TOOL messages: Rule 14 & Section 6: Never expose raw tool/debug/internal arguments
  if (senderType === "TOOL") {
    return null;
  }

  // 2. SYSTEM notices: Subdued centered pill notice
  if (senderType === "SYSTEM") {
    return (
      <div
        id={`msg-${id}`}
        data-message-id={id}
        className={cn("flex justify-center my-3 select-none", className)}
      >
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated/40 border border-border-subtle/50 text-xs text-foreground-muted font-sans">
          <Info className="h-3 w-3 shrink-0" />
          <span>{content}</span>
          {timeFormatted && <span className="text-[10px] font-mono ml-1">({timeFormatted})</span>}
        </div>
      </div>
    );
  }

  // 3. USER messages: Right-aligned neutral rounded bubble
  if (senderType === "USER") {
    return (
      <div
        id={`msg-${id}`}
        data-message-id={id}
        className={cn("flex justify-end w-full my-3", className)}
      >
        <div className="flex flex-col items-end max-w-[85%] sm:max-w-[75%] md:max-w-[70%]">
          {/* Reply Quote context if replying to an earlier turn */}
          {replyToMessageId && (
            <MessageReplyQuote
              replyToMessageId={replyToMessageId}
              allMessages={allMessages}
              onScrollToMessage={onScrollToMessage}
              className="self-end"
            />
          )}

          {/* User Bubble Surface */}
          <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-elevated/90 border border-border-subtle text-foreground shadow-xs">
            {/* Attachment previews if present */}
            {attachments && attachments.length > 0 && (
              <div className="space-y-1.5 mb-2">
                {attachments.map((att) => (
                  <MessageAttachmentPreview key={att.id} attachment={att} />
                ))}
              </div>
            )}

            {/* User message body */}
            <div className="text-sm font-sans whitespace-pre-wrap break-words leading-relaxed">
              {content}
            </div>

            {/* Subtle time */}
            {timeFormatted && (
              <div className="mt-1 text-[10px] font-mono text-foreground-muted text-right select-none">
                {timeFormatted}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. AGENT messages: Left-aligned, sits directly on canvas without outer box
  const thoughtTrace = extractThoughtTrace(message);
  const plan = activePlan || extractAgentPlan(message);

  return (
    <div
      id={`msg-${id}`}
      data-message-id={id}
      className={cn("flex justify-start w-full my-4 group", className)}
    >
      <div className="flex items-start gap-3 max-w-full sm:max-w-[880px] w-full">
        {/* Minimal EventFlow brand indicator */}
        <div
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand text-brand-fg font-display font-bold text-[10px] select-none shadow-xs mt-1"
          aria-hidden="true"
        >
          EF
        </div>

        {/* Content Container (sitting directly on canvas) */}
        <div className="flex-1 min-w-0">
          {/* Reply Quote context if replying to a message */}
          {replyToMessageId && (
            <MessageReplyQuote
              replyToMessageId={replyToMessageId}
              allMessages={allMessages}
              onScrollToMessage={onScrollToMessage}
            />
          )}

          {/* Attachments if any */}
          {attachments && attachments.length > 0 && (
            <div className="space-y-2 mb-2">
              {attachments.map((att) => (
                <MessageAttachmentPreview key={att.id} attachment={att} />
              ))}
            </div>
          )}

          {/* Safe Activity Summary & Thought Trace Accordion */}
          {thoughtTrace && (
            <ThoughtTraceAccordion trace={thoughtTrace} className="mb-2" />
          )}

          {/* Live AI Execution Plan & Step-by-Step Progress */}
          {plan && (
            <AgentPlanTracker plan={plan} className="mb-3" />
          )}

          {/* Assistant Rich Markdown Content */}
          <MessageMarkdown content={content} />

          {/* Generative UI Structured Card if present */}
          {message.uiPayload && (
            <GenerativeUiCardRenderer payload={message.uiPayload} className="mt-3" onConfirmationDecision={onConfirmationDecision} />
          )}

          {/* Subtle Timestamp & Run Inspector Trigger */}
          <div className="mt-2 flex items-center justify-between gap-2 select-none">
            {timeFormatted ? (
              <div className="text-[10px] font-mono text-foreground-muted">
                {timeFormatted}
              </div>
            ) : <div />}

            {canInspect && onInspectRun && (
              <button
                type="button"
                onClick={() => onInspectRun(id, content.slice(0, 60))}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-foreground-muted hover:text-brand transition-colors px-1.5 py-0.5 rounded hover:bg-elevated/60 cursor-pointer"
                title="Inspect AI agent execution run and tool logs"
                aria-label="Inspect AI agent run"
              >
                <Terminal className="h-3 w-3" />
                <span>Inspect run</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

