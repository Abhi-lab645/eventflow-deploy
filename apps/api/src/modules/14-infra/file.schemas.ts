import { z } from "zod";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_UPLOAD_FILES_COUNT = 5;

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
] as const;

export const ALLOWED_FILE_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".xlsx",
  ".csv",
] as const;

export const PROHIBITED_EXTENSIONS = [
  ".exe",
  ".sh",
  ".bat",
  ".cmd",
  ".js",
  ".mjs",
  ".cjs",
  ".py",
  ".php",
  ".vbs",
  ".bin",
  ".msi",
  ".jar",
  ".html",
  ".htm",
  ".svg",
  ".dll",
  ".so",
] as const;

export const UploadFileQuerySchema = z.object({
  isPublic: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const DownloadFileQuerySchema = z.object({
  token: z.string().optional(),
});

export const SignedUrlQuerySchema = z.object({
  expiresInSeconds: z.coerce
    .number()
    .min(30)
    .max(3600)
    .optional()
    .default(300), // default 5 minutes
});

/**
 * Validates file signature (magic numbers) to prevent MIME spoofing.
 */
export function validateFileSignature(
  buffer: Buffer,
  mimeType: string,
): { valid: boolean; reason?: string } {
  if (buffer.length === 0) {
    return { valid: false, reason: "File is empty (0 bytes)." };
  }

  // 1. PDF: %PDF- (0x25 0x50 0x44 0x46 0x2D)
  if (mimeType === "application/pdf") {
    if (
      buffer.length < 5 ||
      buffer[0] !== 0x25 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x44 ||
      buffer[3] !== 0x46 ||
      buffer[4] !== 0x2d
    ) {
      return { valid: false, reason: "File content signature does not match PDF specification." };
    }
  }

  // 2. PNG: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
  if (mimeType === "image/png") {
    if (
      buffer.length < 8 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47 ||
      buffer[4] !== 0x0d ||
      buffer[5] !== 0x0a ||
      buffer[6] !== 0x1a ||
      buffer[7] !== 0x0a
    ) {
      return { valid: false, reason: "File content signature does not match PNG specification." };
    }
  }

  // 3. JPEG: 0xFF 0xD8 0xFF
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    if (
      buffer.length < 3 ||
      buffer[0] !== 0xff ||
      buffer[1] !== 0xd8 ||
      buffer[2] !== 0xff
    ) {
      return { valid: false, reason: "File content signature does not match JPEG specification." };
    }
  }

  // 4. WebP: RIFF .... WEBP
  if (mimeType === "image/webp") {
    if (
      buffer.length < 12 ||
      buffer[0] !== 0x52 || // R
      buffer[1] !== 0x49 || // I
      buffer[2] !== 0x46 || // F
      buffer[3] !== 0x46 || // F
      buffer[8] !== 0x57 || // W
      buffer[9] !== 0x45 || // E
      buffer[10] !== 0x42 || // B
      buffer[11] !== 0x50 // P
    ) {
      return { valid: false, reason: "File content signature does not match WebP specification." };
    }
  }

  // 5. Check for script injection in text/csv/spreadsheets
  const sample = buffer.slice(0, 1024).toString("utf8").toLowerCase();
  if (
    sample.includes("<script") ||
    sample.includes("javascript:") ||
    sample.includes("<?php") ||
    sample.includes("<html")
  ) {
    return { valid: false, reason: "Executable script or HTML content detected in upload." };
  }

  return { valid: true };
}

/**
 * Sanitizes a client-provided filename to strip directory traversal and unsafe characters.
 */
export function sanitizeFileName(rawName: string): string {
  if (!rawName || typeof rawName !== "string") {
    return "unnamed-file";
  }

  // Strip path separators, null bytes, and traversal tokens
  let cleaned = rawName
    .replace(/\0/g, "")
    .replace(/[/\\]+/g, "-")
    .replace(/\.\.+/g, ".")
    .trim();

  // Strip unsafe control characters
  // eslint-disable-next-line no-control-regex
  cleaned = cleaned.replace(/[\x00-\x1F\x7F<>:"|?*]/g, "_");

  if (!cleaned || cleaned === ".") {
    cleaned = "file";
  }

  return cleaned.slice(0, 200);
}
