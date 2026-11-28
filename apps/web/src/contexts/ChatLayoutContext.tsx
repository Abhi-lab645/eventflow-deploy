"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

interface ChatLayoutContextValue {
  isSidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  isMobileDrawerOpen: boolean;
  openMobileDrawer: () => void;
  closeMobileDrawer: () => void;
}

const ChatLayoutContext = createContext<ChatLayoutContextValue | undefined>(undefined);

export const SIDEBAR_COLLAPSED_STORAGE_KEY = "eventflow_sidebar_collapsed";

export function ChatLayoutProvider({ children }: { children: React.ReactNode }) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Restore collapsed preference
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
      if (stored === "true") {
        setIsSidebarCollapsed(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openMobileDrawer = useCallback(() => setIsMobileDrawerOpen(true), []);
  const closeMobileDrawer = useCallback(() => setIsMobileDrawerOpen(false), []);

  return (
    <ChatLayoutContext.Provider
      value={{
        isSidebarCollapsed,
        toggleSidebarCollapsed,
        isMobileDrawerOpen,
        openMobileDrawer,
        closeMobileDrawer,
      }}
    >
      {children}
    </ChatLayoutContext.Provider>
  );
}

export function useChatLayout() {
  const context = useContext(ChatLayoutContext);
  if (!context) {
    // Graceful fallback for isolated component testing
    return {
      isSidebarCollapsed: false,
      toggleSidebarCollapsed: () => {},
      isMobileDrawerOpen: false,
      openMobileDrawer: () => {},
      closeMobileDrawer: () => {},
    };
  }
  return context;
}
