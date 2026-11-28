"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  PanelLeftClose,
  PanelLeft,
  Plus,
  Search,
  X,
  Pin,
  MessageSquare,
  AlertCircle,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { useConversations } from "../../hooks/useConversations";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Skeleton } from "../ui/skeleton";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { SidebarProfile } from "./SidebarProfile";

interface ConversationSidebarProps {
  className?: string;
  onSelectConversation?: () => void;
  hideCollapseButton?: boolean;
  hideHeaderBranding?: boolean;
  isCollapsed?: boolean;
}

export function ConversationSidebar({
  className = "",
  onSelectConversation,
  hideCollapseButton = false,
  hideHeaderBranding = false,
  isCollapsed: propIsCollapsed,
}: ConversationSidebarProps) {
  const router = useRouter();
  const params = useParams();
  const activeConversationId = (params?.conversationId as string) || null;

  const {
    pinnedConversations,
    recentConversations,
    searchQuery,
    setSearchQuery,
    isLoading,
    isCreating,
    error,
    createConversation,
    refreshConversations,
    isCollapsed: hookIsCollapsed,
    toggleCollapsed,
  } = useConversations();

  const isCollapsed = propIsCollapsed !== undefined ? propIsCollapsed : hookIsCollapsed;

  const handleNewChat = async () => {
    try {
      const newConv = await createConversation();
      if (onSelectConversation) {
        onSelectConversation();
      }
      router.push(`/chat/${newConv.id}`);
    } catch {
      // Error handled in hook state
    }
  };

  const hasConversations = pinnedConversations.length > 0 || recentConversations.length > 0;

  return (
    <aside
      aria-label="Conversation navigation"
      className={`relative flex flex-col h-full bg-canvas text-foreground transition-all duration-base ease-out-expo select-none ${
        isCollapsed ? "w-16" : "w-72"
      } ${className}`}
    >
      {/* Region A: Branding & Collapse Control */}
      {!hideHeaderBranding && (
        <div className="flex items-center justify-between p-3.5 shrink-0">
          <Link
            href="/chat"
            className="flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg p-1"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-fg font-display font-bold text-sm shadow-xs shrink-0">
              EF
            </div>
            {!isCollapsed && (
              <span className="font-display font-bold text-base tracking-tight text-foreground">
                EventFlow
              </span>
            )}
          </Link>

          {!hideCollapseButton && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="p-1.5 rounded-lg text-foreground-muted hover:text-foreground hover:bg-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {isCollapsed ? (
                    <PanelLeft className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      )}

      {/* Region B: + New Chat CTA */}
      <div className="p-3 shrink-0">
        {isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="primary"
                size="icon"
                disabled={isCreating}
                onClick={handleNewChat}
                aria-label="New chat"
                className="w-10 h-10 mx-auto"
              >
                {isCreating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">New chat</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="primary"
            size="md"
            disabled={isCreating}
            isLoading={isCreating}
            onClick={handleNewChat}
            leftIcon={!isCreating ? <Plus className="h-4 w-4" /> : undefined}
            className="w-full justify-center shadow-xs"
          >
            New chat
          </Button>
        )}
      </div>

      {/* Region C: Search Input (Expanded mode only) */}
      {!isCollapsed && (
        <div className="px-3 pb-2 shrink-0">
          <div className="relative flex items-center w-full">
            <Search className="absolute left-2.5 h-3.5 w-3.5 text-foreground-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search conversations"
              className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-border-subtle bg-surface px-2 text-foreground placeholder:text-foreground-muted focus:outline-none focus:border-border-focus focus:ring-1 focus:ring-border-focus transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 text-foreground-muted hover:text-foreground p-0.5 rounded"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Region D: Pinned & Recent Conversation Lists */}
      <ScrollArea className="flex-1 px-2">
        <div className="py-2 space-y-4">
          {/* Loading Skeletons */}
          {isLoading ? (
            <div className="space-y-2 px-1">
              <Skeleton variant="text" className="h-3 w-16" />
              <Skeleton variant="rectangular" className="h-8 rounded-lg" />
              <Skeleton variant="rectangular" className="h-8 rounded-lg" />
              <Skeleton variant="rectangular" className="h-8 rounded-lg" />
            </div>
          ) : error ? (
            /* Error State */
            <div className="p-3 text-center space-y-2 rounded-xl bg-status-danger-subtle/40 border border-status-danger/20">
              <AlertCircle className="h-4 w-4 text-status-danger mx-auto" />
              {!isCollapsed && (
                <>
                  <p className="text-xs text-status-danger-text">{error}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={refreshConversations}
                    leftIcon={<RefreshCw className="h-3 w-3" />}
                    className="h-7 text-xs mx-auto"
                  >
                    Retry
                  </Button>
                </>
              )}
            </div>
          ) : !hasConversations ? (
            /* Empty State */
            !isCollapsed && (
              <div className="text-center py-8 px-2 text-foreground-muted space-y-1">
                <MessageSquare className="h-6 w-6 mx-auto opacity-40 mb-2" />
                <p className="text-xs font-medium">
                  {searchQuery ? "No matching conversations" : "No conversations yet"}
                </p>
                <p className="text-[11px] text-foreground-secondary">
                  {searchQuery ? "Try a different search query" : "Start a conversation to plan events"}
                </p>
              </div>
            )
          ) : (
            <>
              {/* Pinned Group */}
              {pinnedConversations.length > 0 && (
                <div className="space-y-1">
                  {!isCollapsed && (
                    <div className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">
                      <Pin className="h-3 w-3" />
                      <span>Pinned</span>
                    </div>
                  )}
                  {pinnedConversations.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      isActive={activeConversationId === conv.id}
                      isCollapsed={isCollapsed}
                      onClick={onSelectConversation}
                    />
                  ))}
                </div>
              )}

              {/* Recent Group */}
              {recentConversations.length > 0 && (
                <div className="space-y-1">
                  {!isCollapsed && (
                    <div className="px-2 py-1 text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">
                      Recent
                    </div>
                  )}
                  {recentConversations.map((conv) => (
                    <ConversationRow
                      key={conv.id}
                      conversation={conv}
                      isActive={activeConversationId === conv.id}
                      isCollapsed={isCollapsed}
                      onClick={onSelectConversation}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      {/* Region E: Anchored Profile */}
      <SidebarProfile isCollapsed={isCollapsed} />
    </aside>
  );
}

interface ConversationRowProps {
  conversation: {
    id: string;
    title: string;
    isPinned: boolean;
  };
  isActive: boolean;
  isCollapsed: boolean;
  onClick?: () => void;
}

function ConversationRow({
  conversation,
  isActive,
  isCollapsed,
  onClick,
}: ConversationRowProps) {
  const displayTitle = conversation.title || "Untitled Conversation";

  if (isCollapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={`/chat/${conversation.id}`}
            onClick={onClick}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center justify-center h-9 w-9 mx-auto rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              isActive
                ? "bg-elevated text-foreground font-semibold"
                : "text-foreground-secondary hover:bg-elevated/50 hover:text-foreground"
            }`}
          >
            {conversation.isPinned ? (
              <Pin className="h-3.5 w-3.5" />
            ) : (
              <MessageSquare className="h-3.5 w-3.5" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">
          <span className="font-medium text-xs">{displayTitle}</span>
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Link
      href={`/chat/${conversation.id}`}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
        isActive
          ? "bg-elevated text-foreground font-medium"
          : "text-foreground-secondary hover:bg-elevated/50 hover:text-foreground"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <MessageSquare
          className={`h-3.5 w-3.5 shrink-0 ${
            isActive ? "text-foreground" : "text-foreground-muted group-hover:text-foreground"
          }`}
        />
        <span className="truncate">{displayTitle}</span>
      </div>

      {conversation.isPinned && (
        <Pin className="h-3 w-3 shrink-0 text-brand-accent ml-1" />
      )}
    </Link>
  );
}
