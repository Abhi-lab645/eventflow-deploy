/**
 * EventFlow Secure File Client
 * Connects frontend PromptComposer and MessageAttachmentPreview to authenticated backend FileService.
 *
 * Implements Prompt 39 specifications:
 * - POST /api/files/upload (multipart/form-data)
 * - GET /api/files/:id/download (authorized download streaming)
 * - GET /api/files/:id/signed-url (short-lived capability URL)
 * - GET /api/files/:id (file metadata)
 */

export interface FileDto {
  id: string;
  universityId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: string;
  storageProvider: string;
  isPublic: boolean;
  uploadedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadFileResponse {
  file: FileDto;
}

export interface SignedUrlResponse {
  downloadUrl: string;
  expiresAt: string;
}

export class FileApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "FileApiError";
    this.status = status;
    this.code = code;
  }
}

export const fileClient = {
  /**
   * Uploads a file using multipart/form-data.
   * POST /api/files/upload
   */
  async uploadFile(
    file: File,
    options: {
      isPublic?: boolean;
      bearerToken?: string;
    } = {},
  ): Promise<FileDto> {
    const formData = new FormData();
    formData.append("file", file);

    const query = options.isPublic ? "?isPublic=true" : "";
    const headers: Record<string, string> = {};
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`;
    }

    const res = await fetch(`/api/files/upload${query}`, {
      method: "POST",
      body: formData,
      headers,
      credentials: "include",
    });

    if (!res.ok) {
      let errorMsg = `Upload failed: ${res.statusText}`;
      let errorCode: string | undefined;
      try {
        const body = await res.json();
        if (body.error) {
          errorMsg = body.error.message || errorMsg;
          errorCode = body.error.code;
        } else if (body.message) {
          errorMsg = body.message;
        }
      } catch {
        // fallback
      }
      throw new FileApiError(errorMsg, res.status, errorCode);
    }

    const data: UploadFileResponse = await res.json();
    return data.file;
  },

  /**
   * Requests a temporary signed download capability URL.
   * GET /api/files/:id/signed-url
   */
  async getSignedDownloadUrl(
    fileId: string,
    options: {
      expiresInSeconds?: number;
      bearerToken?: string;
    } = {},
  ): Promise<SignedUrlResponse> {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`;
    }

    const qs = options.expiresInSeconds
      ? `?expiresInSeconds=${options.expiresInSeconds}`
      : "";

    const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/signed-url${qs}`, {
      method: "GET",
      headers,
      credentials: "include",
    });

    if (!res.ok) {
      let errorMsg = `Failed to obtain signed URL: ${res.statusText}`;
      let errorCode: string | undefined;
      try {
        const body = await res.json();
        if (body.error) {
          errorMsg = body.error.message || errorMsg;
          errorCode = body.error.code;
        }
      } catch {
        // fallback
      }
      throw new FileApiError(errorMsg, res.status, errorCode);
    }

    return await res.json();
  },

  /**
   * Constructs direct download URL (for signed capability tokens).
   */
  getDownloadUrl(fileId: string, token?: string): string {
    const qs = token ? `?token=${encodeURIComponent(token)}` : "";
    return `/api/files/${encodeURIComponent(fileId)}/download${qs}`;
  },

  /**
   * Initiates browser download by obtaining a signed URL or streaming directly.
   */
  async downloadFile(
    fileId: string,
    options: {
      fileName?: string;
      bearerToken?: string;
    } = {},
  ): Promise<void> {
    // 1. Obtain temporary signed download capability URL
    const signed = await this.getSignedDownloadUrl(fileId, {
      bearerToken: options.bearerToken,
      expiresInSeconds: 300,
    });

    // 2. Fetch the file blob using the capability URL
    const res = await fetch(signed.downloadUrl);
    if (!res.ok) {
      throw new FileApiError("Failed to download file content", res.status);
    }

    const blob = await res.blob();
    const downloadBlobUrl = window.URL.createObjectURL(blob);

    // 3. Trigger standard browser file save dialog
    const anchor = document.createElement("a");
    anchor.href = downloadBlobUrl;
    anchor.download = options.fileName || `file-${fileId.slice(0, 8)}`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    // Revoke object URL after short delay
    setTimeout(() => {
      window.URL.revokeObjectURL(downloadBlobUrl);
    }, 1000);
  },
};

