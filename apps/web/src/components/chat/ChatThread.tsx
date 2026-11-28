"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { AlertCircle, RefreshCw, Sparkles } from "lucide-react";
import { useEventFlowChat } from "../../hooks/useEventFlowChat";
import { MessageBubble } from "./MessageBubble";
import { NewMessagesIndicator } from "./NewMessagesIndicator";
import { ChatThreadSkeleton } from "./ChatThreadSkeleton";
import { ChatComposer } from "./ChatComposer";
import { RunInspectorDrawer } from "./RunInspectorDrawer";
import { Button } from "../ui/button";
import { createSimulatedTurn } from "../../lib/agent-plan/mock-simulation";
import { type SimulationScenario } from "../../lib/interactive-preview";
import { type MessageItem } from "../../lib/messages/client";
import { type PublicAgentPlan } from "../../lib/agent-plan/types";
import { type ComposerSubmission } from "../../lib/composer/types";
import { cn } from "../../lib/utils";

interface ChatThreadProps {
  conversationId: string | null;
  activePlan?: PublicAgentPlan | null;
  initialMessages?: MessageItem[];
  className?: string;
}

const BOTTOM_THRESHOLD_PX = 140;

export function ChatThread({
  conversationId,
  activePlan: propActivePlan,
  initialMessages,
  className,
}: ChatThreadProps) {
  const {
    messages,
    isLoading,
    isStreaming,
    isSubmitting,
    activePlan: streamPlan,
    error,
    sendMessage,
    stopGeneration,
    refreshMessages,
  } = useEventFlowChat(conversationId);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  const [simulatedMessages, setSimulatedMessages] = useState<MessageItem[]>(initialMessages || []);
  const [localActivePlan, setLocalActivePlan] = useState<PublicAgentPlan | null>(propActivePlan || null);

  const [isNearBottom, setIsNearBottom] = useState(true);
  const [hasNewMessagesBehind, setHasNewMessagesBehind] = useState(false);
  const [inspectingMessageId, setInspectingMessageId] = useState<string | null>(null);
  const [inspectingSnippet, setInspectingSnippet] = useState<string | undefined>(undefined);

  // Send a starter prompt only after its new conversation has loaded.
  useEffect(() => {
    if (!conversationId || isLoading || conversationId === "simulated-preview") return;
    const key = `eventflow:pending-prompt:${conversationId}`;
    const pending = sessionStorage.getItem(key);
    if (!pending) return;
    sessionStorage.removeItem(key);
    void sendMessage(pending);
  }, [conversationId, isLoading, sendMessage]);

  // Sync activePlan prop if changed
  useEffect(() => {
    if (propActivePlan !== undefined) {
      setLocalActivePlan(propActivePlan);
    }
  }, [propActivePlan]);

  // Reset simulated messages on conversationId switch
  useEffect(() => {
    if (conversationId && conversationId !== "simulated-preview") {
      setSimulatedMessages([]);
    }
  }, [conversationId]);

  const effectiveActivePlan = streamPlan || localActivePlan;

  const allMessages = conversationId === "simulated-preview"
    ? [...messages, ...simulatedMessages]
    : messages;
  const displayableMessages = allMessages.filter((m) => m.senderType !== "TOOL");
  const prevMessagesLengthRef = useRef(displayableMessages.length);

  // Check scroll position relative to bottom
  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < BOTTOM_THRESHOLD_PX;
    setIsNearBottom(near);

    if (near) {
      setHasNewMessagesBehind(false);
    }
  }, []);

  // Smooth scroll to bottom
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    if (typeof bottomAnchorRef.current?.scrollIntoView === "function") {
      bottomAnchorRef.current.scrollIntoView({ behavior });
    }
    setHasNewMessagesBehind(false);
  }, []);

  // Initial load auto-scroll
  useEffect(() => {
    if (!isLoading && displayableMessages.length > 0) {
      scrollToBottom("auto");
    }
    prevMessagesLengthRef.current = displayableMessages.length;
  }, [conversationId, isLoading, scrollToBottom]);

  // Handle new messages appended
  useEffect(() => {
    const prevLen = prevMessagesLengthRef.current;
    const currentLen = displayableMessages.length;

    if (currentLen > prevLen) {
      if (isNearBottom) {
        scrollToBottom("smooth");
      } else {
        setHasNewMessagesBehind(true);
      }
    }

    prevMessagesLengthRef.current = currentLen;
  }, [displayableMessages.length, isNearBottom, scrollToBottom]);

  // Scroll to a specific message from a reply quote
  const handleScrollToMessage = useCallback((messageId: string) => {
    const targetEl = document.getElementById(`msg-${messageId}`);
    if (targetEl) {
      if (typeof targetEl.scrollIntoView === "function") {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }

      // Subtle temporary highlight
      targetEl.classList.add("ring-2", "ring-brand/40", "rounded-xl");
      setTimeout(() => {
        targetEl.classList.remove("ring-2", "ring-brand/40", "rounded-xl");
      }, 2000);
    }
  }, []);

  // 1. Loading State
  if (isLoading && !simulatedMessages.length && !messages.length) {
    return (
      <div className={cn("flex-1 overflow-y-auto bg-canvas", className)}>
        <ChatThreadSkeleton />
      </div>
    );
  }

  // 2. Error State
  if (error && !simulatedMessages.length && !messages.length) {
    return (
      <div className={cn("flex-1 flex flex-col items-center justify-center p-6 text-center bg-canvas select-none", className)}>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-status-danger-subtle border border-status-danger/20 text-status-danger mb-3">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="font-display font-semibold text-sm text-foreground">
          Unable to load messages
        </h3>
        <p className="text-xs text-foreground-muted mt-1 max-w-sm leading-relaxed mb-4">
          {error}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={refreshMessages}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Retry
        </Button>
      </div>
    );
  }

  const handleSimulate = (scenario: SimulationScenario) => {
    const turn = createSimulatedTurn(scenario);
    setLocalActivePlan(turn.plan || null);
    setSimulatedMessages((prev) => [...prev, turn.userMessage, turn.agentMessage]);
    setTimeout(() => scrollToBottom("smooth"), 50);
  };

  const handleSend = async (content: ComposerSubmission | string) => {
    await sendMessage(content);
    setTimeout(() => scrollToBottom("smooth"), 50);
  };

  // Identify the latest AGENT message to associate with effectiveActivePlan
  const latestAgentMsgId = effectiveActivePlan
    ? [...displayableMessages].reverse().find((m) => m.senderType === "AGENT")?.id
    : undefined;

  return (
    <div className={cn("relative flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-canvas", className)}>
      {/* Scrollable messages container */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 scrollbar-thin"
        role="feed"
        aria-label="Conversation messages"
      >
        <div className="max-w-[850px] mx-auto w-full space-y-4 min-h-full flex flex-col justify-end">
          {displayableMessages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center select-none my-auto">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated border border-border-subtle text-foreground-muted mb-3">
                <Sparkles className="h-5 w-5 text-brand" />
              </div>
              <h3 className="font-display font-semibold text-sm text-foreground">
                Ready for discussion
              </h3>
              <p className="text-xs text-foreground-muted mt-1 max-w-sm leading-relaxed">
                This conversation is ready. Type a message to begin.
              </p>
            </div>
          ) : (
            <>
              {/* Messages list */}
              {displayableMessages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  allMessages={displayableMessages}
                  activePlan={msg.id === latestAgentMsgId ? effectiveActivePlan : undefined}
                  onScrollToMessage={handleScrollToMessage}
                  onConfirmationDecision={() => { void refreshMessages(); }}
                  onInspectRun={(msgId, snippet) => {
                    setInspectingMessageId(msgId);
                    setInspectingSnippet(snippet);
                  }}
                />
              ))}
            </>
          )}

          {/* Scroll bottom anchor */}
          <div ref={bottomAnchorRef} className="h-4" aria-hidden="true" />
        </div>
      </div>

      {/* Floating "↓ New messages" indicator */}
      {hasNewMessagesBehind && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30">
          <NewMessagesIndicator onClick={() => scrollToBottom("smooth")} />
        </div>
      )}

      {/* Persistent Bottom Chat Composer */}
      <ChatComposer
        onSend={handleSend}
        onSimulate={conversationId === "simulated-preview" ? handleSimulate : undefined}
        isSending={isSubmitting}
        isGenerating={isStreaming}
        onStopGeneration={stopGeneration}
      />

      {/* Admin Audit & AI Run Inspector Drawer (Prompt 55) */}
      <RunInspectorDrawer
        conversationId={conversationId}
        messageId={inspectingMessageId}
        messageSnippet={inspectingSnippet}
        isOpen={Boolean(inspectingMessageId)}
        onClose={() => setInspectingMessageId(null)}
      />
    </div>
  );
}
