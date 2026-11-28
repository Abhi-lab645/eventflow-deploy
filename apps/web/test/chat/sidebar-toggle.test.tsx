import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ChatLayoutProvider,
  useChatLayout,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from "../../src/contexts/ChatLayoutContext";
import { SidebarToggleButton } from "../../src/components/chat/SidebarToggleButton";
import { TooltipProvider } from "../../src/components/ui/tooltip";

function TestConsumer() {
  const { isSidebarCollapsed, isMobileDrawerOpen } = useChatLayout();
  return (
    <div>
      <div data-testid="sidebar-state">{isSidebarCollapsed ? "collapsed" : "expanded"}</div>
      <div data-testid="drawer-state">{isMobileDrawerOpen ? "open" : "closed"}</div>
      <SidebarToggleButton />
    </div>
  );
}

describe("Prompt 33: SidebarToggleButton & ChatLayoutContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders with default expanded sidebar state and expands/collapses on click", () => {
    render(
      <TooltipProvider>
        <ChatLayoutProvider>
          <TestConsumer />
        </ChatLayoutProvider>
      </TooltipProvider>
    );

    expect(screen.getByTestId("sidebar-state").textContent).toBe("expanded");

    const desktopBtn = screen.getByRole("button", { name: /collapse sidebar/i });
    expect(desktopBtn).toBeDefined();
    expect(desktopBtn.getAttribute("aria-expanded")).toBe("true");

    // Click to collapse
    fireEvent.click(desktopBtn);
    expect(screen.getByTestId("sidebar-state").textContent).toBe("collapsed");
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe("true");

    // Button label switches to expand
    const expandBtn = screen.getByRole("button", { name: /expand sidebar/i });
    expect(expandBtn.getAttribute("aria-expanded")).toBe("false");

    // Click to expand again
    fireEvent.click(expandBtn);
    expect(screen.getByTestId("sidebar-state").textContent).toBe("expanded");
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe("false");
  });

  it("handles mobile drawer open trigger", () => {
    render(
      <TooltipProvider>
        <ChatLayoutProvider>
          <TestConsumer />
        </ChatLayoutProvider>
      </TooltipProvider>
    );

    expect(screen.getByTestId("drawer-state").textContent).toBe("closed");

    const mobileBtn = screen.getByRole("button", { name: /open conversation navigation sidebar/i });
    fireEvent.click(mobileBtn);

    expect(screen.getByTestId("drawer-state").textContent).toBe("open");
  });

  it("supports controlled overrides via props", () => {
    const onToggle = vi.fn();
    const onOpenMobile = vi.fn();

    render(
      <TooltipProvider>
        <SidebarToggleButton
          isCollapsed={true}
          onToggle={onToggle}
          onOpenMobile={onOpenMobile}
        />
      </TooltipProvider>
    );

    const desktopBtn = screen.getByRole("button", { name: /expand sidebar/i });
    fireEvent.click(desktopBtn);
    expect(onToggle).toHaveBeenCalledTimes(1);

    const mobileBtn = screen.getByRole("button", { name: /open conversation navigation sidebar/i });
    fireEvent.click(mobileBtn);
    expect(onOpenMobile).toHaveBeenCalledTimes(1);
  });
});
