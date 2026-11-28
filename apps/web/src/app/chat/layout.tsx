"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ConversationSidebar } from "../../components/chat/ConversationSidebar";
import { MobileSidebarDrawer } from "../../components/chat/MobileSidebarDrawer";
import { ContextHeaderBar } from "../../components/chat/ContextHeaderBar";
import { useAuth } from "../../hooks/useAuth";
import { ToastProvider } from "../../components/ui/toast";
import { TooltipProvider } from "../../components/ui/tooltip";
import { ChatLayoutProvider, useChatLayout } from "../../contexts/ChatLayoutContext";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <ToastProvider>
        <ChatLayoutProvider>
          <ChatLayoutContent>{children}</ChatLayoutContent>
        </ChatLayoutProvider>
      </ToastProvider>
    </TooltipProvider>
  );
}

function ChatLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status } = useAuth();
  const { isSidebarCollapsed, isMobileDrawerOpen, closeMobileDrawer } = useChatLayout();

  // Authenticated protection guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "initializing") {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-canvas text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-brand-fg font-display font-bold text-xl animate-pulse">
            EF
          </div>
          <div className="flex items-center gap-2 text-sm text-foreground-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Establishing secure university session...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-canvas text-foreground">
      {/* 1. Shared Unified Top Horizontal Header (64px) across the entire screen */}
      <ContextHeaderBar />

      {/* 2. Mobile Sidebar Slide-Over Drawer */}
      <MobileSidebarDrawer
        isOpen={isMobileDrawerOpen}
        onClose={closeMobileDrawer}
      />

      {/* 3. Main Workspace Body below the shared 64px header */}
      <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas">
        {/* Desktop Left Sidebar (hidden on mobile, visible lg+) */}
        <div className="hidden lg:flex shrink-0 h-full">
          <ConversationSidebar isCollapsed={isSidebarCollapsed} hideHeaderBranding />
        </div>

        {/* Content Container */}
        <main className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-canvas">
          {children}
        </main>
      </div>
    </div>
  );
}
