/**
 * EventFlow Composer Attachment Validation Helpers
 * Client-side sanity checks for file attachments before staging.
 */

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const MAX_ATTACHMENTS_COUNT = 5;

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "text/csv",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  "application/vnd.ms-excel", // .xls
];

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateAttachment(file: File): ValidationResult {
  if (!file) {
    return { valid: false, error: "No file provided." };
  }

  if (file.size === 0) {
    return { valid: false, error: `File "${file.name}" is empty (0 bytes).` };
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `File "${file.name}" exceeds the maximum allowed size of 10 MB (${formatBytes(file.size)}).`,
    };
  }

  // If MIME type is present, check against allowed list (or standard file extensions)
  const ext = file.name.split(".").pop()?.toLowerCase();
  const allowedExtensions = ["pdf", "png", "jpg", "jpeg", "webp", "gif", "svg", "csv", "txt", "xlsx", "xls"];

  const hasAllowedMime = file.type ? ALLOWED_MIME_TYPES.includes(file.type) : false;
  const hasAllowedExt = ext ? allowedExtensions.includes(ext) : false;

  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: `Unsupported format for "${file.name}". Please upload PDF, images, CSV, or spreadsheets.`,
    };
  }

  return { valid: true };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

