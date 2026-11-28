"use client";

import React from "react";
import { FileText, Image as ImageIcon, FileSpreadsheet, File, X, AlertCircle, Loader2 } from "lucide-react";
import { type StagedAttachment } from "../../lib/composer/types";
import { formatBytes } from "../../lib/composer/validation";
import { cn } from "../../lib/utils";

interface ComposerAttachmentChipProps {
  attachment: StagedAttachment;
  onRemove: (id: string) => void;
  disabled?: boolean;
  className?: string;
}

export function ComposerAttachmentChip({
  attachment,
  onRemove,
  disabled = false,
  className,
}: ComposerAttachmentChipProps) {
  const getFileIcon = () => {
    if (attachment.isImage) {
      return <ImageIcon className="h-3.5 w-3.5 text-brand shrink-0" />;
    }
    const lowerName = attachment.name.toLowerCase();
    if (lowerName.endsWith(".pdf")) {
      return <FileText className="h-3.5 w-3.5 text-status-danger shrink-0" />;
    }
    if (lowerName.endsWith(".csv") || lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
      return <FileSpreadsheet className="h-3.5 w-3.5 text-status-success shrink-0" />;
    }
    return <File className="h-3.5 w-3.5 text-foreground-muted shrink-0" />;
  };

  const isError = attachment.status === "error";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-xl text-xs font-medium border transition-all max-w-full select-none shadow-2xs",
        isError
          ? "bg-status-danger-subtle border-status-danger/30 text-status-danger"
          : "bg-surface/90 border-border-subtle hover:border-border-strong text-foreground",
        className
      )}
      title={isError ? attachment.errorMessage : `${attachment.name} (${formatBytes(attachment.sizeBytes)})`}
      role="group"
      aria-label={`Attachment ${attachment.name}`}
    >
      {/* Thumbnail or File Icon */}
      {attachment.isImage && attachment.previewUrl && !isError ? (
        <div className="relative h-6 w-6 rounded-md overflow-hidden shrink-0 border border-border-subtle bg-canvas">
          <img
            src={attachment.previewUrl}
            alt={attachment.name}
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        getFileIcon()
      )}

      {/* File Info */}
      <div className="flex items-baseline gap-1.5 min-w-0">
        <span className="font-sans font-medium truncate max-w-[140px] sm:max-w-[200px]">
          {attachment.name}
        </span>
        <span className="text-[10px] font-mono text-foreground-muted shrink-0">
          {formatBytes(attachment.sizeBytes)}
        </span>
      </div>

      {/* Status Tag */}
      {isError ? (
        <AlertCircle className="h-3.5 w-3.5 text-status-danger shrink-0 ml-0.5" />
      ) : attachment.status === "uploading" ? (
        <span className="flex items-center gap-1 text-[9px] font-mono text-brand uppercase tracking-wider shrink-0">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span className="hidden sm:inline">Uploading</span>
        </span>
      ) : attachment.status === "uploaded" ? (
        <span className="text-[9px] font-mono text-status-success uppercase tracking-wider shrink-0 hidden sm:inline">
          Uploaded
        </span>
      ) : (
        <span className="text-[9px] font-mono text-foreground-muted/60 uppercase tracking-wider shrink-0 hidden sm:inline">
          Ready
        </span>
      )}

      {/* Remove Button */}
      <button
        type="button"
        onClick={() => onRemove(attachment.id)}
        disabled={disabled}
        aria-label={`Remove ${attachment.name}`}
        className="p-1 rounded-lg text-foreground-muted hover:text-foreground hover:bg-elevated/80 transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
