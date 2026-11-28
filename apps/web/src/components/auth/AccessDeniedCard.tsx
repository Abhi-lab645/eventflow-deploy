"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

interface AccessDeniedCardProps {
  title?: string;
  description?: string;
  returnHref?: string;
  returnLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function AccessDeniedCard({
  title = "Access Restricted",
  description = "Your current university role and assignments do not grant access to this workspace.",
  returnHref = "/dashboard",
  returnLabel = "Return to Dashboard",
  secondaryHref = "/events",
  secondaryLabel = "Browse Events",
}: AccessDeniedCardProps) {
  return (
    <div
      role="region"
      aria-label={title}
      className="bg-ef-surface border border-ef-border rounded-[20px] p-8 sm:p-10 max-w-lg mx-auto text-center space-y-4 shadow-xs my-8"
    >
      <div className="w-12 h-12 rounded-2xl bg-ef-roseSubtle border border-ef-roseBorder text-ef-rose flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="font-display font-semibold text-lg text-ef-text">{title}</h2>
        <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <Link
          href={returnHref}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{returnLabel}</span>
        </Link>
        {secondaryHref && (
          <Link
            href={secondaryHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-ef-text text-xs font-semibold hover:bg-ef-border/40 transition-colors"
          >
            <span>{secondaryLabel}</span>
          </Link>
        )}
      </div>
    </div>
  );
}
