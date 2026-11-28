"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle,
  AlertTriangle,
  User,
} from "lucide-react";
import { ApprovalStatusBadge } from "./ApprovalStatusBadge";
import type { ApprovalRequestSummaryDto } from "@eventflow/shared";

interface ApprovalInboxTableProps {
  requests: ApprovalRequestSummaryDto[];
  isLoading?: boolean;
  className?: string;
}

export function ApprovalInboxTable({
  requests,
  isLoading = false,
  className = "",
}: ApprovalInboxTableProps) {
  if (isLoading) {
    return (
      <div className={`space-y-3 ${className}`}>
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-20 bg-white rounded-xl border border-[#E2E7EB] p-4 flex items-center justify-between animate-pulse"
          >
            <div className="space-y-2 w-1/3">
              <div className="h-4 bg-[#F0F3F5] rounded w-3/4" />
              <div className="h-3 bg-[#F0F3F5] rounded w-1/2" />
            </div>
            <div className="h-4 bg-[#F0F3F5] rounded w-1/6" />
            <div className="h-6 bg-[#F0F3F5] rounded-full w-24" />
            <div className="h-8 bg-[#F0F3F5] rounded-xl w-24" />
          </div>
        ))}
      </div>
    );
  }

  if (!requests || requests.length === 0) {
    return (
      <div className="py-16 text-center bg-white rounded-2xl border border-[#E2E7EB] p-8">
        <div className="w-12 h-12 rounded-2xl bg-[#FEF5F0] text-[#E05828] mx-auto flex items-center justify-center mb-3">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-[#202A35] mb-1">No Approval Requests</h3>
        <p className="text-xs text-[#627080] max-w-sm mx-auto">
          There are no pending or matching institutional governance requests in this view.
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Desktop & Tablet Table (>= 768px) */}
      <div className="hidden md:block bg-white rounded-2xl border border-[#E2E7EB] overflow-hidden shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E2E7EB] bg-[#F6F8F9] text-[11px] font-bold text-[#627080] uppercase tracking-wider">
              <th className="py-3.5 px-4">Subject & Proposal</th>
              <th className="py-3.5 px-4">Event</th>
              <th className="py-3.5 px-4">Current Stage</th>
              <th className="py-3.5 px-4">Submitted By</th>
              <th className="py-3.5 px-4">Due Date</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E7EB] text-xs">
            {requests.map((req) => {
              const isDueSoon =
                req.dueDate &&
                new Date(req.dueDate).getTime() - Date.now() < 48 * 3600 * 1000 &&
                new Date(req.dueDate).getTime() > Date.now();

              return (
                <tr
                  key={req.id}
                  className="hover:bg-[#F6F8F9]/70 transition-colors group"
                >
                  {/* Subject & Proposal */}
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#202A35] group-hover:text-[#176B63] transition-colors line-clamp-1">
                      {req.subjectTitle}
                    </div>
                    <div className="text-[11px] text-[#627080] flex items-center gap-1.5 mt-0.5">
                      <span>{req.policyName || "Standard Policy"}</span>
                    </div>
                  </td>

                  {/* Event */}
                  <td className="py-3.5 px-4">
                    {req.eventTitle ? (
                      <div>
                        <div className="font-medium text-[#202A35] line-clamp-1">
                          {req.eventTitle}
                        </div>
                        {req.submittedAt && (
                          <div className="text-[11px] text-[#627080] flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 text-[#176B63]" />
                            <span>Submitted {new Date(req.submittedAt).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#8A97A5] italic">Direct Proposal</span>
                    )}
                  </td>

                  {/* Current Stage */}
                  <td className="py-3.5 px-4">
                    {req.currentStepName ? (
                      <div>
                        <div className="font-medium text-[#202A35]">
                          {req.currentStepName}
                        </div>
                        <div className="text-[11px] text-[#627080] mt-0.5">
                          Stage {req.currentStepOrder} of {req.totalSteps}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[#1B6E4A] font-medium flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>All Stages Complete</span>
                      </div>
                    )}
                  </td>

                  {/* Submitted By */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-full bg-[#DCEEE5] text-[#245C4B] font-bold text-[10px] flex items-center justify-center">
                        {(req.requestedByName || "U")[0]}
                      </div>
                      <span className="text-[#202A35] font-medium truncate max-w-[120px]">
                        {req.requestedByName || "Organizer"}
                      </span>
                    </div>
                  </td>

                  {/* Due Date */}
                  <td className="py-3.5 px-4">
                    {req.dueDate ? (
                      <div className="flex items-center gap-1.5">
                        {isDueSoon && <AlertTriangle className="w-3.5 h-3.5 text-[#E05828]" />}
                        <span className={isDueSoon ? "text-[#E05828] font-bold" : "text-[#627080]"}>
                          {new Date(req.dueDate).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#8A97A5]">—</span>
                    )}
                  </td>

                  {/* Status Badge */}
                  <td className="py-3.5 px-4">
                    <ApprovalStatusBadge status={req.status} size="sm" />
                  </td>

                  {/* Action */}
                  <td className="py-3.5 px-4 text-right">
                    <Link
                      href={`/approvals/${req.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white font-semibold text-xs transition-colors shadow-sm"
                    >
                      <span>Review</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View (< 768px) */}
      <div className="md:hidden space-y-3">
        {requests.map((req) => {
          return (
            <div
              key={req.id}
              className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#627080] uppercase tracking-wide">
                    {req.policyName || "Approval Request"}
                  </div>
                  <h4 className="text-sm font-bold text-[#202A35] line-clamp-1">
                    {req.subjectTitle}
                  </h4>
                </div>
                <ApprovalStatusBadge status={req.status} size="sm" />
              </div>

              {req.eventTitle && (
                <div className="p-2.5 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] text-xs">
                  <div className="font-semibold text-[#202A35]">{req.eventTitle}</div>
                  {req.submittedAt && (
                    <div className="text-[11px] text-[#627080] flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3 text-[#176B63]" />
                      <span>Submitted {new Date(req.submittedAt).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-[#627080] pt-1">
                <div>
                  <span className="font-semibold text-[#202A35]">
                    {req.currentStepName || "Completed"}
                  </span>
                  {req.currentStepName && (
                    <div className="text-[11px]">
                      Step {req.currentStepOrder} of {req.totalSteps}
                    </div>
                  )}
                </div>

                <Link
                  href={`/approvals/${req.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B63] text-white font-bold text-xs shadow-sm hover:bg-[#12574F] transition-colors"
                >
                  <span>Review</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
