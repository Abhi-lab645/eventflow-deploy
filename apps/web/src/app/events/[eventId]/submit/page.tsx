"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  Github,
  Globe,
  Video,
  Paperclip,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowLeft,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { CreateSubmissionInput } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function SubmitProjectPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState("");
  const [abstract, setAbstract] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [liveDemoUrl, setLiveDemoUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [files, setFiles] = useState<
    Array<{ fileName: string; fileUrl: string; fileType?: string }>
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const eventData = await eventsClient.getEvent(eventId);
        setEvent(eventData);
      } catch (err: any) {
        setError(err.message || "Failed to load event");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId]);

  const handleAddFile = () => {
    setFiles([
      ...files,
      { fileName: "", fileUrl: "", fileType: "application/pdf" },
    ]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleFileChange = (index: number, field: string, val: string) => {
    const updated = [...files];
    updated[index] = { ...updated[index]!, [field]: val };
    setFiles(updated);
  };

  const handleSubmit = async (isDraft: boolean) => {
    if (!title.trim() || title.trim().length < 3) {
      setFormError("Project title must be at least 3 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);

      const payload: CreateSubmissionInput = {
        title: title.trim(),
        abstract: abstract.trim() || undefined,
        repositoryUrl: repositoryUrl.trim() || undefined,
        liveDemoUrl: liveDemoUrl.trim() || undefined,
        videoUrl: videoUrl.trim() || undefined,
        files: files.filter((f) => f.fileName && f.fileUrl),
        isDraft,
      };

      const submission = await judgingClient.createSubmission(eventId, payload);
      router.push(`/events/${eventId}/submissions/${submission.id}`);
    } catch (err: any) {
      setFormError(err.message || "Failed to submit project");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Submission Portal...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="competition" />}

        {/* Top Navigation */}
        <div className="space-y-1">
          <Link
            href={`/events/${eventId}/competition`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Competition Hub</span>
          </Link>
          <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-ef-teal" />
            <span>Submit Your Project</span>
          </h1>
          <p className="text-xs sm:text-sm text-ef-textMuted">
            Enter project details, source code repository, video demonstration, and architectural documents.
          </p>
        </div>

        {formError && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Main Submission Form Card */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 sm:p-8 shadow-xs space-y-6">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ef-text uppercase tracking-wider">
                Project Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Autonomous Drone Obstacle Avoidance via Depth SLAM"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-canvas text-sm font-semibold text-ef-text focus:outline-hidden focus:border-ef-teal"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ef-text uppercase tracking-wider">
                Abstract & Technical Summary
              </label>
              <textarea
                value={abstract}
                onChange={(e) => setAbstract(e.target.value)}
                rows={5}
                placeholder="Describe your system architecture, problem solved, algorithms used, and experimental results..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal leading-relaxed"
              />
            </div>

            {/* Links Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                  <Github className="w-4 h-4 text-ef-textMuted" />
                  <span>Repository URL</span>
                </label>
                <input
                  type="url"
                  value={repositoryUrl}
                  onChange={(e) => setRepositoryUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-ef-textMuted" />
                  <span>Live Demo URL</span>
                </label>
                <input
                  type="url"
                  value={liveDemoUrl}
                  onChange={(e) => setLiveDemoUrl(e.target.value)}
                  placeholder="https://demo.app.com"
                  className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-ef-textMuted" />
                  <span>Video Demo URL</span>
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal"
                />
              </div>
            </div>

            {/* Attachments Section */}
            <div className="space-y-3 pt-4 border-t border-ef-border">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-ef-text flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-ef-teal" />
                    <span>Project Attachments & Slides</span>
                  </h4>
                  <p className="text-[11px] text-ef-textMuted">
                    Link architectural whitepapers, poster PDFs, or presentation slide decks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-ef-teal" />
                  <span>Add Attachment</span>
                </button>
              </div>

              {files.length > 0 && (
                <div className="space-y-2.5">
                  {files.map((file, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-ef-border bg-ef-canvas flex flex-col sm:flex-row items-center gap-2.5"
                    >
                      <input
                        type="text"
                        value={file.fileName}
                        onChange={(e) => handleFileChange(idx, "fileName", e.target.value)}
                        placeholder="Document Name (e.g. Architecture_Poster.pdf)"
                        className="w-full sm:w-1/2 px-3 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal"
                        required
                      />
                      <input
                        type="url"
                        value={file.fileUrl}
                        onChange={(e) => handleFileChange(idx, "fileUrl", e.target.value)}
                        placeholder="https://files.university.edu/..."
                        className="w-full sm:w-1/2 px-3 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal font-mono"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(idx)}
                        className="p-2 text-ef-textMuted hover:text-red-500 rounded-lg hover:bg-red-50"
                        title="Remove Attachment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 border-t border-ef-border">
            <Link
              href={`/events/${eventId}/competition`}
              className="text-xs font-semibold text-ef-textMuted hover:text-ef-text order-2 sm:order-1"
            >
              Cancel & Go Back
            </Link>

            <div className="flex items-center gap-3 w-full sm:w-auto order-1 sm:order-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(true)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text transition-colors disabled:opacity-50"
              >
                Save as Draft
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-bold shadow-xs hover:bg-ef-tealHover transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? "Submitting..." : "Submit Project"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
