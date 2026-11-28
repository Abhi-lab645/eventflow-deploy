"use client";

import React from "react";
import { Trophy, EyeOff, CheckCheck } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { type LeaderboardCardPayload } from "../../lib/cards/types";
import { cn } from "../../lib/utils";

interface LeaderboardCardProps {
  payload: LeaderboardCardPayload;
  className?: string;
}

export function LeaderboardCard({ payload, className }: LeaderboardCardProps) {
  const { eventTitle, roundName, isPublished, entries = [] } = payload;

  return (
    <BaseGenerativeCard
      aria-label={`Leaderboard: ${eventTitle}`}
      className={cn("border-border-subtle", className)}
      data-testid="leaderboard-card"
    >
      <GenerativeCardHeader
        icon={<Trophy className="h-4 w-4 text-brand" />}
        title={eventTitle}
        description={roundName ? `Round: ${roundName}` : "Competition Standings & Results"}
        statusBadge={
          isPublished ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium font-sans bg-elevated border border-border-subtle text-foreground">
              <CheckCheck className="h-3 w-3 text-brand" /> Official Results
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium font-sans bg-accent-orange/10 border border-accent-orange/25 text-accent-orange">
              <EyeOff className="h-3 w-3" /> Draft · Unofficial
            </span>
          )
        }
      />

      <div className="p-4 space-y-3">
        {/* Ranked Standings Table / List */}
        {entries.length === 0 ? (
          <p className="text-xs text-foreground-muted py-3 text-center italic">
            No ranking entries recorded yet.
          </p>
        ) : (
          <div className="w-full overflow-x-auto rounded-lg border border-border-subtle/60 bg-surface/40">
            <table className="w-full text-left text-xs font-sans">
              <thead className="bg-surface/80 border-b border-border-subtle/60 text-[10px] font-mono text-foreground-muted uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium w-12 text-center">Rank</th>
                  <th scope="col" className="px-3 py-2 font-medium">Team / Participant</th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/40">
                {entries.map((item) => {
                  const isTop1 = item.rank === 1;
                  const isTop3 = item.rank <= 3;

                  return (
                    <tr
                      key={item.rank}
                      className={cn(
                        "hover:bg-elevated/40 transition-colors",
                        isTop1 && "bg-brand/5"
                      )}
                    >
                      <td className="px-3 py-2.5 text-center font-mono font-bold">
                        <span
                          className={cn(
                            "inline-flex h-5 w-5 items-center justify-center rounded-full text-xs",
                            isTop1
                              ? "bg-accent-orange/20 text-accent-orange border border-accent-orange/40"
                              : isTop3
                              ? "bg-elevated text-foreground border border-border-subtle"
                              : "text-foreground-muted"
                          )}
                        >
                          {item.rank}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-foreground truncate">
                            {item.teamName}
                          </span>
                          {item.track && (
                            <span className="text-[10px] text-foreground-muted font-mono truncate">
                              Track: {item.track}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-foreground text-right text-xs">
                        {item.score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] font-mono text-foreground-muted pt-1">
          <span>{isPublished ? "Verified by event evaluation committee" : "Preliminary results · Subject to final review"}</span>
          <span>{entries.length} {entries.length === 1 ? "entry" : "entries"}</span>
        </div>
      </div>
    </BaseGenerativeCard>
  );
}
