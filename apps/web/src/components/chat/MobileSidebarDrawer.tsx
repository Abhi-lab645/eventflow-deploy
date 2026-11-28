"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { ConversationSidebar } from "./ConversationSidebar";

interface MobileSidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileSidebarDrawer({ isOpen, onClose }: MobileSidebarDrawerProps) {
  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation drawer">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in-0"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <div className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-card duration-base ease-out-expo animate-in slide-in-from-left">
        {/* Close Button Top Right of Drawer */}
        <div className="absolute right-2 top-3 z-10">
          <button
            onClick={onClose}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg text-foreground-muted hover:text-foreground hover:bg-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Full Sidebar Content Inside Drawer */}
        <ConversationSidebar
          className="w-full border-r-0"
          onSelectConversation={onClose}
          hideCollapseButton={true}
        />
      </div>
    </div>
  );
}

