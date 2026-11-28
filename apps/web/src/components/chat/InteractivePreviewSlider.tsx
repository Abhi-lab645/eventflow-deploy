"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Scale,
  Coins,
  QrCode,
  ShieldCheck,
  AlertTriangle,
  Trophy,
  Target,
  Activity,
  Building2,
  Paperclip,
} from "lucide-react";
import { PREVIEW_SCENARIOS, type SimulationScenario } from "../../lib/interactive-preview";
import { cn } from "../../lib/utils";

interface InteractivePreviewSliderProps {
  onSelectScenario: (scenario: SimulationScenario) => void;
  className?: string;
}

export function InteractivePreviewSlider({
  onSelectScenario,
  className,
}: InteractivePreviewSliderProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Check scroll bounds to enable/disable arrow controls
  const updateScrollBounds = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    updateScrollBounds();
    el.addEventListener("scroll", updateScrollBounds, { passive: true });
    window.addEventListener("resize", updateScrollBounds);

    return () => {
      el.removeEventListener("scroll", updateScrollBounds);
      window.removeEventListener("resize", updateScrollBounds);
    };
  }, [updateScrollBounds]);

  const handleScroll = (direction: "left" | "right") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const delta = direction === "left" ? -260 : 260;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const getScenarioIcon = (id: SimulationScenario) => {
    switch (id) {
      case "files":
        return <Paperclip className="h-3.5 w-3.5 text-status-info shrink-0" />;
      case "composer":
        return <Paperclip className="h-3.5 w-3.5 text-brand shrink-0" />;
      case "comparison":
        return <Scale className="h-3.5 w-3.5 text-foreground shrink-0" />;
      case "budget":
        return <Coins className="h-3.5 w-3.5 text-foreground shrink-0" />;
      case "ticket":
        return <QrCode className="h-3.5 w-3.5 text-foreground shrink-0" />;
      case "approval":
        return <ShieldCheck className="h-3.5 w-3.5 text-foreground shrink-0" />;
      case "confirmation":
        return <AlertTriangle className="h-3.5 w-3.5 text-status-warning shrink-0" />;
      case "leaderboard":
        return <Trophy className="h-3.5 w-3.5 text-foreground shrink-0" />;
      case "plan":
        return <Target className="h-3.5 w-3.5 text-brand shrink-0" />;
      case "trace":
        return <Activity className="h-3.5 w-3.5 text-foreground-muted shrink-0" />;
      case "venue":
        return <Building2 className="h-3.5 w-3.5 text-foreground-muted shrink-0" />;
      case "symposium":
      default:
        return <Sparkles className="h-3.5 w-3.5 text-brand shrink-0" />;
    }
  };

  return (
    <div
      className={cn("w-full select-none mb-2", className)}
      role="region"
      aria-label="Interactive component preview slider"
    >
      {/* Top Header & Slider Controls */}
      <div className="flex items-center justify-between pb-1 text-xs">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-foreground-muted">
          <Sparkles className="h-3 w-3 text-brand" />
          <span className="font-semibold text-foreground">Interactive Preview:</span>
          <span className="text-foreground-muted/70 lowercase font-sans">
            slide &amp; click to simulate
          </span>
        </div>

        {/* Arrow Navigation */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleScroll("left")}
            disabled={!canScrollLeft}
            aria-label="Slide previews left"
            className={cn(
              "p-1 rounded-md border border-border-subtle bg-elevated/70 transition-all cursor-pointer",
              canScrollLeft
                ? "text-foreground hover:bg-elevated hover:border-foreground/30 active:scale-95"
                : "text-foreground-muted/30 border-transparent cursor-not-allowed"
            )}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll("right")}
            disabled={!canScrollRight}
            aria-label="Slide previews right"
            className={cn(
              "p-1 rounded-md border border-border-subtle bg-elevated/70 transition-all cursor-pointer",
              canScrollRight
                ? "text-foreground hover:bg-elevated hover:border-foreground/30 active:scale-95"
                : "text-foreground-muted/30 border-transparent cursor-not-allowed"
            )}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Slider Track */}
      <div className="relative group">
        <div
          ref={scrollContainerRef}
          className="flex items-center gap-2 overflow-x-auto py-1 scroll-smooth scrollbar-none"
        >
          {PREVIEW_SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectScenario(item.id)}
              title={`${item.label} (${item.promptNumber}): ${item.shortDesc}`}
              aria-label={`Simulate ${item.label}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-elevated/90 border border-border-subtle hover:border-foreground/40 hover:bg-elevated text-foreground transition-all shrink-0 cursor-pointer shadow-2xs group/btn active:scale-98"
            >
              {getScenarioIcon(item.id)}
              <span className="font-mono text-[9px] text-foreground-muted bg-canvas/80 px-1.5 py-0.5 rounded border border-border-subtle">
                {item.promptNumber}
              </span>
              <span className="font-sans font-medium text-foreground whitespace-nowrap">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

