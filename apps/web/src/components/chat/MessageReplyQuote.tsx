"use client";

import React from "react";
import { CornerDownRight } from "lucide-react";
import { type MessageItem } from "../../lib/messages/client";
import { cn } from "../../lib/utils";

interface MessageReplyQuoteProps {
  replyToMessageId: string;
  allMessages: MessageItem[];
  onScrollToMessage?: (messageId: string) => void;
  className?: string;
}

export function MessageReplyQuote({
  replyToMessageId,
  allMessages,
  onScrollToMessage,
  className,
}: MessageReplyQuoteProps) {
  const targetMessage = allMessages.find((m) => m.id === replyToMessageId);

  const getSenderName = (m: MessageItem) => {
    if (m.senderType === "USER") {
      return m.user?.fullName || "User";
    }
    if (m.senderType === "AGENT") {
      return "EventFlow Assistant";
    }
    if (m.senderType === "SYSTEM") {
      return "System Notice";
    }
    return "Prior Message";
  };

  if (!targetMessage) {
    return (
      <div
        className={cn(
          "mb-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-l-2 border-border-strong bg-elevated/40 text-[11px] text-foreground-muted select-none",
          className
        )}
      >
        <CornerDownRight className="h-3 w-3 shrink-0" />
        <span className="italic">Original message unavailable</span>
      </div>
    );
  }

  const senderName = getSenderName(targetMessage);
  const snippet =
    targetMessage.content.length > 90
      ? `${targetMessage.content.slice(0, 90)}...`
      : targetMessage.content;

  return (
    <div
      onClick={() => onScrollToMessage?.(replyToMessageId)}
      role={onScrollToMessage ? "button" : undefined}
      tabIndex={onScrollToMessage ? 0 : undefined}
      onKeyDown={(e) => {
        if (onScrollToMessage && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onScrollToMessage(replyToMessageId);
        }
      }}
      aria-label={`In reply to ${senderName}: ${snippet}`}
      className={cn(
        "mb-2 flex items-start gap-2 px-3 py-1.5 rounded-lg border-l-2 border-border-strong bg-elevated/50 text-[11px] text-foreground-secondary",
        "transition-colors text-left select-none",
        onScrollToMessage && "cursor-pointer hover:bg-elevated/80 hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
        className
      )}
    >
      <CornerDownRight className="h-3.5 w-3.5 shrink-0 mt-0.5 text-foreground-muted" />
      <div className="flex flex-col min-w-0">
        <span className="font-semibold text-foreground text-[11px]">
          {senderName}
        </span>
        <span className="truncate text-foreground-muted max-w-[280px] sm:max-w-md">
          {snippet}
        </span>
      </div>
    </div>
  );
}

