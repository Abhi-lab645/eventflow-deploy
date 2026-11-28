"use client";

import React from "react";
import { Skeleton } from "../ui/skeleton";
import { cn } from "../../lib/utils";

interface ChatThreadSkeletonProps {
  className?: string;
}

export function ChatThreadSkeleton({ className }: ChatThreadSkeletonProps) {
  return (
    <div
      className={cn("w-full max-w-[850px] mx-auto px-4 py-6 space-y-6 select-none", className)}
      aria-label="Loading conversation messages"
      aria-busy="true"
    >
      {/* Turn 1: User message skeleton on the right */}
      <div className="flex justify-end">
        <div className="w-64 sm:w-80 p-3.5 rounded-2xl rounded-tr-sm bg-elevated/40 border border-border-subtle/50 space-y-2">
          <Skeleton className="h-3.5 w-3/4 rounded" />
          <Skeleton className="h-3.5 w-1/2 rounded" />
        </div>
      </div>

      {/* Turn 2: Assistant response skeleton on the left */}
      <div className="flex items-start gap-3 w-full">
        <Skeleton className="h-6 w-6 rounded-md shrink-0 mt-1" />
        <div className="flex-1 space-y-2.5 pt-1">
          <Skeleton className="h-4 w-40 rounded" />
          <Skeleton className="h-3.5 w-full rounded" />
          <Skeleton className="h-3.5 w-5/6 rounded" />
          <Skeleton className="h-3.5 w-3/4 rounded" />

          {/* Skeleton Table Block */}
          <div className="my-3 p-3 rounded-xl border border-border-subtle/50 bg-surface/30 space-y-2">
            <Skeleton className="h-4 w-full rounded" />
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-full rounded" />
          </div>
        </div>
      </div>

      {/* Turn 3: User message skeleton on the right */}
      <div className="flex justify-end">
        <div className="w-56 sm:w-72 p-3.5 rounded-2xl rounded-tr-sm bg-elevated/40 border border-border-subtle/50 space-y-2">
          <Skeleton className="h-3.5 w-full rounded" />
          <Skeleton className="h-3.5 w-2/3 rounded" />
        </div>
      </div>
    </div>
  );
}

