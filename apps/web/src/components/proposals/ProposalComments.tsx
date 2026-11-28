"use client";

import React, { useState } from "react";
import type { ProposalCommentDto } from "@eventflow/shared";
import { MessageSquare, Lock, Send, User } from "lucide-react";

interface ProposalCommentsProps {
  comments: ProposalCommentDto[];
  onAddComment: (body: string, isInternal: boolean) => Promise<void>;
  disabled?: boolean;
}

export const ProposalComments: React.FC<ProposalCommentsProps> = ({
  comments,
  onAddComment,
  disabled = false,
}) => {
  const [commentText, setCommentText] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      await onAddComment(commentText.trim(), isInternal);
      setCommentText("");
    } catch (err: any) {
      setError(err?.message || "Failed to post comment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 sm:p-6 shadow-xs">
      <div className="flex items-center justify-between pb-4 border-b border-[#E2E7EB] mb-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#F5EDF6] text-[#71357B] flex items-center justify-center font-bold">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#202A35]">Proposal Discussion & Feedback</h3>
            <p className="text-xs text-[#627080]">
              Collaborate with faculty advisers and student leadership prior to final submission.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-[#F0F3F5] text-[#627080] rounded-full">
          {comments.length} Comment{comments.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Comments List */}
      <div className="space-y-4 mb-6">
        {comments.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#627080]">
            <MessageSquare className="w-7 h-7 mx-auto text-[#8E9CA8] mb-1.5" />
            <p className="font-medium text-[#202A35]">No comments yet</p>
            <p className="mt-0.5">Start the conversation by posting an inquiry or note below.</p>
          </div>
        ) : (
          comments.map((c) => {
            const dateStr = new Date(c.createdAt).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={c.id}
                className={`p-4 rounded-xl border text-xs transition-colors ${
                  c.isInternal
                    ? "bg-[#FFFDF7] border-[#FBE4B5]"
                    : "bg-[#F8FAF9] border-[#E2EBE5]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-[#E2E7EB] text-[#202A35] flex items-center justify-center font-bold text-[10px]">
                      <User className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-semibold text-[#202A35]">
                      {c.authorName || "Campus Member"}
                    </span>
                    {c.isInternal && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 bg-[#FEF8EC] text-[#9A680C] border border-[#FBE4B5] rounded text-[10px] font-semibold">
                        <Lock className="w-2.5 h-2.5" />
                        Internal Note
                      </span>
                    )}
                  </div>
                  <time className="text-[11px] text-[#8E9CA8]">{dateStr}</time>
                </div>
                <p className="text-[#202A35] whitespace-pre-line leading-relaxed pl-8">
                  {c.comment}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Add Comment Form */}
      <form onSubmit={handleSubmit} className="border-t border-[#E2E7EB] pt-4">
        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-[#FEF1EC] border border-[#FBCDC0] text-xs text-[#E05828]">
            {error}
          </div>
        )}
        <div className="space-y-3">
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            disabled={disabled || submitting}
            placeholder="Write a message, request clarification, or provide revision feedback..."
            rows={3}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#8E9CA8] focus:outline-none focus:ring-2 focus:ring-[#71357B] focus:border-transparent resize-y min-h-[75px]"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#627080] cursor-pointer">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(e) => setIsInternal(e.target.checked)}
                disabled={disabled || submitting}
                className="rounded border-[#E2E7EB] text-[#71357B] focus:ring-[#71357B] w-3.5 h-3.5"
              />
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#9A680C]" />
                Internal note (visible only to organizers and review staff)
              </span>
            </label>

            <button
              type="submit"
              disabled={disabled || submitting || !commentText.trim()}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                commentText.trim() && !submitting && !disabled
                  ? "bg-[#71357B] hover:bg-[#5C2B64] text-white cursor-pointer active:scale-[0.99]"
                  : "bg-[#E2E7EB] text-[#8E9CA8] cursor-not-allowed"
              }`}
            >
              {submitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Posting...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Post Comment</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
