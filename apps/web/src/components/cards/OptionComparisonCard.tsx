"use client";

import React, { useState } from "react";
import { Columns3, Check, Star, Users, MapPin, IndianRupee } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { type OptionComparisonCardPayload, type ComparisonOption } from "../../lib/cards/types";
import { formatCardPaise } from "../../lib/cards/formatters";
import { cn } from "../../lib/utils";

interface OptionComparisonCardProps {
  payload: OptionComparisonCardPayload;
  onSelectOption?: (optionId: string) => void;
  className?: string;
}

export function OptionComparisonCard({
  payload,
  onSelectOption,
  className,
}: OptionComparisonCardProps) {
  const { title, description, options, selectedOptionId: initialSelectedId } = payload;
  const [selectedId, setSelectedId] = useState<string | undefined>(
    initialSelectedId || options.find((o) => o.isRecommended)?.id || options[0]?.id
  );

  const handleSelect = (option: ComparisonOption) => {
    setSelectedId(option.id);
    onSelectOption?.(option.id);
  };

  return (
    <BaseGenerativeCard
      aria-label={`Option comparison: ${title}`}
      className={cn("border-border-subtle", className)}
      data-testid="option-comparison-card"
    >
      <GenerativeCardHeader
        icon={<Columns3 className="h-4 w-4 text-brand" />}
        title={title}
        description={description || "Compare verified available alternatives below"}
      />

      {/* Comparison Grid (Side-by-side desktop, stacked mobile) */}
      <div className="p-4">
        <div
          className={cn(
            "grid gap-3",
            options.length === 2 && "grid-cols-1 md:grid-cols-2",
            options.length === 3 && "grid-cols-1 md:grid-cols-3",
            options.length >= 4 && "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          )}
        >
          {options.map((opt) => {
            const isSelected = selectedId === opt.id;
            const costFormatted = opt.costLabel || (opt.costPaise ? formatCardPaise(opt.costPaise) : undefined);

            return (
              <div
                key={opt.id}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => handleSelect(opt)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelect(opt);
                  }
                }}
                className={cn(
                  "relative flex flex-col justify-between p-3.5 rounded-xl border text-left cursor-pointer transition-all duration-fast select-none",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                  isSelected
                    ? "bg-elevated border-brand shadow-xs ring-1 ring-brand/30"
                    : "bg-surface hover:border-border-strong hover:bg-elevated/60 border-border-subtle"
                )}
              >
                <div>
                  {/* Recommended badge */}
                  {opt.isRecommended && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold font-sans bg-brand/15 text-brand border border-brand/30 mb-2">
                      <Star className="h-2.5 w-2.5 fill-current" /> Recommended
                    </span>
                  )}

                  {/* Option Name & Check radio */}
                  <div className="flex items-start justify-between gap-2">
                    <h5 className="text-xs font-semibold font-sans text-foreground">
                      {opt.name}
                    </h5>
                    <div
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                        isSelected
                          ? "bg-brand border-brand text-brand-fg"
                          : "border-border-subtle bg-elevated/50"
                      )}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </div>
                  </div>

                  {opt.description && (
                    <p className="text-[11px] text-foreground-muted font-sans mt-1 leading-snug">
                      {opt.description}
                    </p>
                  )}

                  {/* Quantitative Metrics */}
                  <div className="mt-3 pt-2.5 border-t border-border-subtle/50 space-y-1.5 text-[11px]">
                    {opt.capacity !== undefined && (
                      <div className="flex items-center justify-between text-foreground-muted">
                        <span className="flex items-center gap-1"><Users className="h-3 w-3" /> Capacity</span>
                        <span className="text-foreground font-medium font-mono">{opt.capacity} seats</span>
                      </div>
                    )}
                    {costFormatted && (
                      <div className="flex items-center justify-between text-foreground-muted">
                        <span className="flex items-center gap-1"><IndianRupee className="h-3 w-3" /> Cost</span>
                        <span className="text-foreground font-medium font-mono">{costFormatted}</span>
                      </div>
                    )}
                    {opt.location && (
                      <div className="flex items-center justify-between text-foreground-muted">
                        <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> Location</span>
                        <span className="text-foreground font-medium truncate max-w-[120px]">{opt.location}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Highlights tags */}
                {opt.highlights && opt.highlights.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {opt.highlights.map((h, i) => (
                      <span key={i} className="text-[9px] font-sans px-1.5 py-0.5 rounded bg-surface border border-border-subtle/70 text-foreground-muted">
                        {h}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Informational selection notice */}
        <div className="mt-3 text-[11px] text-foreground-muted flex items-center justify-between">
          <span>Selecting an option guides assistant planning; does not commit funds.</span>
          {selectedId && (
            <span className="text-brand font-medium">
              Option selected
            </span>
          )}
        </div>
      </div>
    </BaseGenerativeCard>
  );
}

