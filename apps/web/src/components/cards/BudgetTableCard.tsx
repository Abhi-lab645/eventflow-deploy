"use client";

import React from "react";
import { Calculator } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { GenerativeCardStatus } from "./GenerativeCardStatus";
import { type BudgetTableCardPayload } from "../../lib/cards/types";
import { formatCardPaise } from "../../lib/cards/formatters";
import { cn } from "../../lib/utils";

interface BudgetTableCardProps {
  payload: BudgetTableCardPayload;
  className?: string;
}

export function BudgetTableCard({ payload, className }: BudgetTableCardProps) {
  const {
    eventTitle,
    currency = "INR",
    allocatedPaise,
    spentPaise,
    remainingPaise,
    status = "APPROVED",
    categories = [],
  } = payload;

  const totalAllocated = formatCardPaise(allocatedPaise, { currency });
  const totalSpent = formatCardPaise(spentPaise, { currency });
  const totalRemaining = formatCardPaise(remainingPaise, { currency });

  return (
    <BaseGenerativeCard
      aria-label={`Budget summary: ${eventTitle}`}
      className={cn("border-border-subtle", className)}
      data-testid="budget-table-card"
    >
      <GenerativeCardHeader
        icon={<Calculator className="h-4 w-4 text-brand" />}
        title="Event Budget & Allocation Summary"
        description={`Event: ${eventTitle}`}
        statusBadge={<GenerativeCardStatus status={status} />}
      />

      <div className="p-4 space-y-4">
        {/* Top-Level Financial KPI Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-lg bg-surface/70 border border-border-subtle/60">
            <span className="text-[10px] uppercase font-mono tracking-wider text-foreground-muted">
              Total Allocated
            </span>
            <p className="text-base sm:text-lg font-bold font-mono text-foreground mt-0.5">
              {totalAllocated}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-surface/70 border border-border-subtle/60">
            <span className="text-[10px] uppercase font-mono tracking-wider text-foreground-muted">
              Total Committed
            </span>
            <p className="text-base sm:text-lg font-bold font-mono text-foreground mt-0.5">
              {totalSpent}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-surface/70 border border-border-subtle/60">
            <span className="text-[10px] uppercase font-mono tracking-wider text-foreground-muted">
              Remaining Balance
            </span>
            <p className="text-base sm:text-lg font-bold font-mono text-foreground mt-0.5">
              {totalRemaining}
            </p>
          </div>
        </div>

        {/* Detailed Category Table (horizontal scroll on mobile) */}
        {categories.length > 0 && (
          <div className="w-full overflow-x-auto rounded-lg border border-border-subtle/60 bg-surface/40">
            <table className="w-full text-left text-xs font-sans min-w-[420px]">
              <thead className="bg-surface/80 border-b border-border-subtle/60 text-[10px] font-mono text-foreground-muted uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Category</th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">Allocated</th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">Spent</th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/40">
                {categories.map((cat, idx) => (
                  <tr key={idx} className="hover:bg-elevated/40 transition-colors">
                    <td className="px-3 py-2 text-foreground font-medium truncate max-w-[150px]">
                      {cat.name}
                    </td>
                    <td className="px-3 py-2 font-mono text-foreground-secondary text-right">
                      {formatCardPaise(cat.allocatedPaise, { currency })}
                    </td>
                    <td className="px-3 py-2 font-mono text-foreground-secondary text-right">
                      {formatCardPaise(cat.spentPaise, { currency })}
                    </td>
                    <td className="px-3 py-2 font-mono text-foreground font-medium text-right">
                      {formatCardPaise(cat.remainingPaise, { currency })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] font-mono text-foreground-muted pt-1">
          <span>Authoritative ledger data · Integer paise precision</span>
          <span>{currency}</span>
        </div>
      </div>
    </BaseGenerativeCard>
  );
}
