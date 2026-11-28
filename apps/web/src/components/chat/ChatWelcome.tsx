"use client";

import React from "react";
import { Sparkles, Calendar, ShieldCheck, ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useConversations } from "../../hooks/useConversations";
import { useRouter } from "next/navigation";

interface ChatWelcomeProps {
  onPromptSelect?: (prompt: string) => void;
  _onSimulate?: (scenario: "symposium" | "venue") => void;
}

export function ChatWelcome({ onPromptSelect, _onSimulate }: ChatWelcomeProps = {}) {
  const router = useRouter();
  const { createConversation, isCreating } = useConversations();

  const handleStart = async (title?: string) => {
    if (onPromptSelect && title) {
      onPromptSelect(title);
      return;
    }
    try {
      const conv = await createConversation(title);
      router.push(`/chat/${conv.id}`);
    } catch {
      // Error in hook
    }
  };

  const starterPrompts = [
    {
      icon: <Calendar className="h-4 w-4 text-brand" />,
      label: "Plan Annual Symposium",
      prompt: "Draft proposal for Annual Tech Symposium in October",
    },
    {
      icon: <ShieldCheck className="h-4 w-4 text-brand-accent" />,
      label: "Review Department Approvals",
      prompt: "Check pending venue requests awaiting HOD approval",
    },
    {
      icon: <Sparkles className="h-4 w-4 text-status-success" />,
      label: "Schedule Campus Hackathon",
      prompt: "Find available auditoriums with 400+ capacity next month",
    },
  ];

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center max-w-2xl mx-auto space-y-8 select-none">
      {/* Brand Emblem */}
      <div className="space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-brand-fg font-display font-bold text-2xl shadow-card">
          EF
        </div>
        <div className="space-y-2">
          <Badge variant="accent" size="sm">
            EventFlow Autonomous Agent
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
            What are we making happen?
          </h1>
          <p className="font-sans text-sm sm:text-base text-foreground-secondary max-w-md mx-auto leading-relaxed">
            Plan events, review approvals, and coordinate campus activities through one conversation.
          </p>
        </div>
      </div>

      {/* Starter Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
        {starterPrompts.map((item, idx) => (
          <button
            key={idx}
            type="button"
            disabled={isCreating}
            onClick={() => onPromptSelect ? onPromptSelect(item.prompt) : handleStart(item.label)}
            className="flex flex-col items-start p-3.5 rounded-xl border border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/80 transition-all text-left space-y-1.5 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-elevated border border-border-subtle">
              {item.icon}
            </div>
            <span className="font-sans font-semibold text-xs text-foreground">
              {item.label}
            </span>
            <p className="text-[11px] text-foreground-muted line-clamp-2 leading-snug">
              {item.prompt}
            </p>
          </button>
        ))}
      </div>

      {/* Start Button */}
      <div className="pt-2">
        <Button
          variant="primary"
          size="lg"
          isLoading={isCreating}
          onClick={() => handleStart()}
          rightIcon={!isCreating ? <ArrowRight className="h-4 w-4" /> : undefined}
          className="shadow-sm"
        >
          Start New Event Conversation
        </Button>
      </div>
    </div>
  );
}

