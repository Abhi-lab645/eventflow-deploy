"use client";

import React, { useState } from "react";
import {
  FileText,
  FileImage,
  FileSpreadsheet,
  FileCode,
  File,
  Download,
  Loader2,
  AlertCircle,
  Check,
} from "lucide-react";
import { type MessageAttachmentItem } from "../../lib/messages/client";
import { fileClient } from "../../lib/files/client";
import { cn } from "../../lib/utils";

interface MessageAttachmentPreviewProps {
  attachment: MessageAttachmentItem;
  className?: string;
  onDownloadError?: (err: Error) => void;
}

function formatBytes(bytes: number | string | bigint | undefined): string {
  if (bytes === undefined || bytes === null) return "";
  const num = typeof bytes === "bigint" ? Number(bytes) : Number(bytes);
  if (isNaN(num) || num <= 0) return "";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(fileName = "", mimeType = "") {
  const lowerName = fileName.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (lowerMime.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/.test(lowerName)) {
    return <FileImage className="h-5 w-5 text-status-info" />;
  }
  if (lowerMime === "application/pdf" || lowerName.endsWith(".pdf")) {
    return <FileText className="h-5 w-5 text-status-danger" />;
  }
  if (
    lowerMime.includes("spreadsheet") ||
    lowerMime.includes("excel") ||
    /\.(xlsx?|csv)$/.test(lowerName)
  ) {
    return <FileSpreadsheet className="h-5 w-5 text-status-success" />;
  }
  if (
    lowerMime.includes("json") ||
    lowerMime.includes("javascript") ||
    /\.(json|ts|tsx|js|jsx|py|html|css)$/.test(lowerName)
  ) {
    return <FileCode className="h-5 w-5 text-brand" />;
  }
  return <File className="h-5 w-5 text-foreground-muted" />;
}

export function MessageAttachmentPreview({
  attachment,
  className,
  onDownloadError,
}: MessageAttachmentPreviewProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileName = attachment.file?.fileName || `Attachment-${attachment.fileId.slice(0, 8)}`;
  const mimeType = attachment.file?.mimeType || "";
  const sizeFormatted = formatBytes(attachment.file?.fileSizeBytes);
  const caption = attachment.caption;

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;

    setIsDownloading(true);
    setErrorMessage(null);
    setDownloadSuccess(false);

    try {
      await fileClient.downloadFile(attachment.fileId, {
        fileName,
      });
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2500);
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      setErrorMessage(error.message || "Download failed");
      onDownloadError?.(error);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className={cn(
        "my-2 flex flex-col gap-1.5 p-3 rounded-xl border border-border-subtle bg-elevated/50 text-foreground max-w-sm select-none transition-colors hover:border-border",
        errorMessage && "border-status-danger/40 bg-status-danger/5",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-canvas border border-border-subtle">
            {getFileIcon(fileName, mimeType)}
          </div>

          <div className="flex flex-col min-w-0 text-left">
            <span
              className="font-sans font-medium text-xs text-foreground truncate max-w-[180px] sm:max-w-[210px]"
              title={fileName}
            >
              {fileName}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] text-foreground-muted font-mono mt-0.5">
              {sizeFormatted && <span>{sizeFormatted}</span>}
              {sizeFormatted && mimeType && <span>•</span>}
              <span className="truncate max-w-[110px]">
                {mimeType.split("/")[1]?.toUpperCase() || "FILE"}
              </span>
            </div>
            {caption && (
              <span className="text-[11px] text-foreground-secondary mt-1 italic line-clamp-1">
                {caption}
              </span>
            )}
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-canvas text-foreground-secondary hover:text-foreground hover:bg-elevated hover:border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
              downloadSuccess && "text-status-success border-status-success/30 bg-status-success/10",
              errorMessage && "text-status-danger border-status-danger/30 hover:bg-status-danger/10"
            )}
            title={
              errorMessage
                ? `Error: ${errorMessage}. Click to retry.`
                : downloadSuccess
                ? "Downloaded successfully"
                : `Download ${fileName}`
            }
            aria-label={
              errorMessage
                ? `Retry download: ${errorMessage}`
                : `Download ${fileName}`
            }
          >
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
            ) : downloadSuccess ? (
              <Check className="h-4 w-4" />
            ) : errorMessage ? (
              <AlertCircle className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Error detail banner if download failed */}
      {errorMessage && (
        <div className="flex items-center gap-1.5 text-[11px] text-status-danger pt-1 border-t border-status-danger/20">
          <AlertCircle className="h-3 w-3 shrink-0" />
          <span className="truncate" title={errorMessage}>
            {errorMessage}
          </span>
        </div>
      )}
    </div>
  );
}

