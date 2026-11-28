"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ArrowUp,
  Paperclip,
  Square,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { InteractivePreviewSlider } from "./InteractivePreviewSlider";
import { ComposerAttachmentChip } from "./ComposerAttachmentChip";
import { RoleAwareStarterChips } from "./RoleAwareStarterChips";
import { useAutoResizeTextarea } from "../../hooks/useAutoResizeTextarea";
import { useAuth } from "../../contexts/AuthContext";
import { fileClient } from "../../lib/files/client";
import {
  type StagedAttachment,
  type ComposerSubmission,
  type PromptComposerProps,
} from "../../lib/composer/types";
import {
  validateAttachment,
  MAX_ATTACHMENTS_COUNT,
} from "../../lib/composer/validation";
import { cn } from "../../lib/utils";

export function PromptComposer({
  onSend,
  onSimulate,
  isSending = false,
  isGenerating = false,
  onStopGeneration,
  placeholder = "Ask EventFlow to plan an event, check venues, draft a proposal…",
  activeEventTitle,
  replyToMessageId,
  disabled = false,
  className,
}: PromptComposerProps) {
  const { principal, token } = useAuth();
  const [content, setContent] = useState("");
  const [attachments, setAttachments] = useState<StagedAttachment[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);

  // Auto-resize textarea height (min 44px, max 200px)
  useAutoResizeTextarea(textareaRef, content, { minHeight: 44, maxHeight: 200 });

  // Clean up any generated image object URLs on unmount
  useEffect(() => {
    return () => {
      attachments.forEach((att) => {
        if (att.previewUrl) {
          URL.revokeObjectURL(att.previewUrl);
        }
      });
    };
  }, [attachments]);

  // Contextual placeholder
  const dynamicPlaceholder = activeEventTitle
    ? `Ask about ${activeEventTitle}…`
    : placeholder;

  // Handle file picker selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setValidationError(null);

    if (attachments.length + files.length > MAX_ATTACHMENTS_COUNT) {
      setValidationError(`You can attach a maximum of ${MAX_ATTACHMENTS_COUNT} files.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const newStaged: StagedAttachment[] = [];

    Array.from(files).forEach((file) => {
      const validation = validateAttachment(file);
      const isImg = file.type.startsWith("image/");
      const previewUrl = isImg && validation.valid ? URL.createObjectURL(file) : undefined;
      const stagingId = `att-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

      newStaged.push({
        id: stagingId,
        file,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type || "application/octet-stream",
        isImage: isImg,
        previewUrl,
        status: validation.valid ? "uploading" : "error",
        errorMessage: validation.error,
      });

      if (!validation.valid && !validationError) {
        setValidationError(validation.error || "One or more files could not be attached.");
      } else if (validation.valid) {
        // Authenticated backend upload (Prompt 39)
        fileClient
          .uploadFile(file, { bearerToken: token || undefined })
          .then((dto) => {
            setAttachments((prev) =>
              prev.map((att) =>
                att.id === stagingId
                  ? {
                      ...att,
                      id: dto.id, // Replace temporary staging ID with server UUID
                      status: "uploaded",
                    }
                  : att,
              ),
            );
          })
          .catch((err: any) => {
            setAttachments((prev) =>
              prev.map((att) =>
                att.id === stagingId
                  ? {
                      ...att,
                      status: "error",
                      errorMessage: err.message || "Upload failed",
                    }
                  : att,
              ),
            );
            setValidationError(err.message || "Failed to upload file.");
          });
      }
    });

    setAttachments((prev) => [...prev, ...newStaged]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((a) => a.id !== id);
    });
    setValidationError(null);
  };

  // Trigger system file dialog
  const handleAttachClick = () => {
    if (disabled || isSending || isGenerating) return;
    fileInputRef.current?.click();
  };

  // Keyboard navigation & IME composition safety
  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = () => {
    isComposingRef.current = false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      // Safely ignore Enter during IME composition (Hindi, Japanese, Chinese, etc.)
      if (isComposingRef.current || (e.nativeEvent as any).isComposing) {
        return;
      }
      e.preventDefault();
      handleSubmit();
    }
  };

  // Submission handler
  const handleSubmit = async () => {
    const trimmed = content.trim();

    // Check in-flight uploads
    if (attachments.some((a) => a.status === "uploading")) {
      setValidationError("Please wait for files to finish uploading before sending.");
      return;
    }

    // Check failed attachments
    if (attachments.some((a) => a.status === "error")) {
      setValidationError("Please remove failed attachments before sending.");
      return;
    }

    const validAttachments = attachments.filter(
      (a) => a.status === "uploaded" || a.status === "staged",
    );

    // Do not submit empty content unless there are valid attachments
    if ((!trimmed && validAttachments.length === 0) || isSending || isGenerating || disabled) {
      return;
    }

    const previousContent = content;
    const previousAttachments = attachments;

    // Optimistically clear local composer draft
    setContent("");
    setAttachments([]);
    setValidationError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      const submission: ComposerSubmission = {
        text: trimmed,
        attachments: validAttachments,
        replyToMessageId,
      };

      // Support string or full ComposerSubmission object
      await onSend(submission as any);
    } catch (err: any) {
      // Preserve draft on submission failure so user does not lose work
      setContent(previousContent);
      setAttachments(previousAttachments);
      setValidationError(err?.message || "Failed to send message. Your draft has been restored.");
    }
  };

  // Suggestion click inserts into textarea
  const handleSelectSuggestion = (promptText: string) => {
    setContent((prev) => {
      if (!prev.trim()) return promptText;
      return `${prev}\n${promptText}`;
    });
    setValidationError(null);
    textareaRef.current?.focus();
  };

  const isUploading = attachments.some((a) => a.status === "uploading");
  const hasValidAttachments = attachments.some((a) => a.status === "uploaded" || a.status === "staged");
  const hasSendableContent = (content.trim().length > 0 || hasValidAttachments) && !isUploading;

  return (
    <div className={cn("w-full max-w-[850px] mx-auto px-4 sm:px-6 lg:px-8 pb-4 pt-1 shrink-0 select-none", className)}>
      {/* 1. Interactive Component Preview Slider Ribbon */}
      {onSimulate && (
        <InteractivePreviewSlider onSelectScenario={onSimulate} />
      )}

      {/* 2. Role-Aware Starter Prompt Chips */}
      {!content.trim() && attachments.length === 0 && !isGenerating && (
        <div className="mb-2">
          <RoleAwareStarterChips
            roles={principal?.roles || []}
            activeEventTitle={activeEventTitle}
            onSelectSuggestion={handleSelectSuggestion}
            disabled={disabled || isSending}
          />
        </div>
      )}

      {/* 3. Main Composer Container */}
      <div className="relative flex flex-col rounded-2xl border border-border-subtle bg-elevated/90 focus-within:border-brand/50 focus-within:ring-2 focus-within:ring-brand/20 transition-all shadow-sm">
        {/* Attachment Chips Staging Area */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 p-3 pb-0 select-none">
            {attachments.map((att) => (
              <ComposerAttachmentChip
                key={att.id}
                attachment={att}
                onRemove={handleRemoveAttachment}
                disabled={isSending || isGenerating || disabled}
              />
            ))}
          </div>
        )}

        {/* Textarea Input */}
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          placeholder={dynamicPlaceholder}
          rows={1}
          disabled={disabled || isSending}
          className="w-full bg-transparent px-4 pt-3 pb-2 text-sm font-sans text-foreground placeholder:text-foreground-muted outline-none resize-none max-h-48 leading-relaxed scrollbar-thin"
          aria-label="Message prompt composer"
        />

        {/* Inline Validation Warning */}
        {validationError && (
          <div className="flex items-center gap-1.5 px-4 pb-2 text-[11px] text-status-danger font-sans">
            <AlertCircle className="h-3 w-3 shrink-0" />
            <span className="truncate">{validationError}</span>
          </div>
        )}

        {/* Bottom Action Toolbar */}
        <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
          {/* Left: Attachment Trigger & Hidden File Input */}
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.svg,.csv,.xlsx,.xls,.txt"
              onChange={handleFileChange}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />

            <button
              type="button"
              onClick={handleAttachClick}
              disabled={disabled || isSending || isGenerating}
              aria-label="Attach documents or receipts"
              title="Attach PDF, images, receipts or spreadsheets"
              className={cn(
                "flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface/80 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                attachments.length > 0 && "text-brand font-semibold"
              )}
            >
              <Paperclip className="h-4 w-4" />
              {attachments.length > 0 && (
                <span className="text-[10px] font-mono font-bold bg-brand/10 text-brand px-1.5 py-0.2 rounded">
                  {attachments.length}
                </span>
              )}
            </button>

            <span className="text-[11px] font-sans text-foreground-muted/60 select-none hidden sm:inline">
              Press <kbd className="font-mono text-[10px] bg-canvas/60 px-1 py-0.5 rounded border border-border-subtle">Enter ↵</kbd> to send, <kbd className="font-mono text-[10px] bg-canvas/60 px-1 py-0.5 rounded border border-border-subtle">Shift+Enter</kbd> for new line
            </span>
          </div>

          {/* Right: Generation Stop vs Send Action */}
          <div className="flex items-center gap-2">
            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop AI response generation"
                title="Stop AI generation"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-status-danger-subtle border border-status-danger/30 text-status-danger text-xs font-semibold hover:bg-status-danger/20 transition-all cursor-pointer shadow-xs active:scale-95"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="text-[11px] font-mono">Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!hasSendableContent || isSending || disabled}
                aria-label={isUploading ? "Uploading attachments…" : "Send message"}
                title={isUploading ? "Uploading attachments…" : "Send message"}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-xl transition-all cursor-pointer shrink-0 ml-auto",
                  hasSendableContent && !isSending && !disabled
                    ? "bg-foreground text-canvas hover:opacity-90 active:scale-95 shadow-xs"
                    : "bg-elevated border border-border-subtle text-foreground-muted/40 cursor-not-allowed"
                )}
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin text-foreground-muted" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subtext info */}
      <div className="text-center mt-2">
        <p className="text-[11px] text-foreground-muted/70 font-sans tracking-wide">
          EventFlow AI may produce mistakes. Sensitive actions require verified human confirmation.
        </p>
      </div>
    </div>
  );
}
