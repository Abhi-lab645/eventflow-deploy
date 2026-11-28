import path from "node:path";
import crypto from "node:crypto";
import {
  withTenantContext,
  withFileCapabilityContext,
  FilePermission,
  type File,
  type FileAccessGrant,
  type StorageProvider,
} from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";
import type { FileStorageAdapter } from "./storage/storage.adapter";
import { LocalStorageAdapter } from "./storage/local-storage.adapter";
import {
  MAX_FILE_SIZE_BYTES,
  ALLOWED_FILE_EXTENSIONS,
  PROHIBITED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  validateFileSignature,
  sanitizeFileName,
} from "./file.schemas";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class FileServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileServiceError";
  }
}

export class FileNotFoundError extends FileServiceError {
  public readonly fileId: string;

  constructor(fileId: string) {
    super(`File '${fileId}' not found.`);
    this.name = "FileNotFoundError";
    this.fileId = fileId;
  }
}

export class FileAccessDeniedError extends FileServiceError {
  public readonly fileId?: string;

  constructor(message = "You do not have permission to access this file.", fileId?: string) {
    super(message);
    this.name = "FileAccessDeniedError";
    this.fileId = fileId;
  }
}

export class FileGrantExpiredError extends FileServiceError {
  public readonly fileId: string;

  constructor(fileId: string) {
    super(`Access grant for file '${fileId}' has expired.`);
    this.name = "FileGrantExpiredError";
    this.fileId = fileId;
  }
}

export class FileValidationFailedError extends FileServiceError {
  public readonly reason: string;

  constructor(reason: string) {
    super(`File validation failed: ${reason}`);
    this.name = "FileValidationFailedError";
    this.reason = reason;
  }
}

export class StorageUnavailableError extends FileServiceError {
  constructor(message = "Underlying storage provider is temporarily unavailable.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

// =============================================================
// DTO & VIEW INTERFACES
// =============================================================

export interface FileDto {
  id: string;
  universityId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: string;
  storageProvider: StorageProvider;
  isPublic: boolean;
  uploadedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FileWithGrants extends File {
  accessGrants?: FileAccessGrant[];
}

export interface AuthorizedDownloadResult {
  stream: NodeJS.ReadableStream;
  file: File;
}

// =============================================================
// FILE SERVICE IMPLEMENTATION
// =============================================================

export class FileService {
  private readonly storage: LocalStorageAdapter;

  constructor(storageAdapter?: LocalStorageAdapter) {
    this.storage = storageAdapter || new LocalStorageAdapter();
  }

  private async withTenant<T>(
    principal: SessionPrincipal,
    callback: (tx: import("@eventflow/db").Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, callback, { userId: principal.userId });
  }

  /**
   * Serializes a Prisma File record into a safe, client-facing FileDto.
   * BigInt fileSizeBytes is safely converted to string.
   */
  static serializeFile(file: File): FileDto {
    return {
      id: file.id,
      universityId: file.universityId,
      fileName: file.fileName,
      mimeType: file.mimeType,
      fileSizeBytes: file.fileSizeBytes.toString(),
      storageProvider: file.storageProvider,
      isPublic: file.isPublic,
      uploadedByUserId: file.uploadedByUserId,
      createdAt: file.createdAt.toISOString(),
      updatedAt: file.updatedAt.toISOString(),
    };
  }

  /**
   * Uploads, validates, stores, and registers a file under the caller's university tenant scope.
   */
  async uploadFile(params: {
    file: Express.Multer.File;
    principal: SessionPrincipal;
    isPublic?: boolean;
  }): Promise<FileDto> {
    const { file, principal, isPublic = false } = params;

    if (!file || !file.buffer) {
      throw new FileValidationFailedError("No file buffer provided in multipart request.");
    }

    // 1. Size Validation
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new FileValidationFailedError(
        `File size (${file.size} bytes) exceeds maximum allowed limit (${MAX_FILE_SIZE_BYTES} bytes).`,
      );
    }

    if (file.size === 0) {
      throw new FileValidationFailedError("Empty files (0 bytes) cannot be uploaded.");
    }

    // 2. Extension & MIME Type Allowlist Validation
    const rawExt = path.extname(file.originalname).toLowerCase();
    if (PROHIBITED_EXTENSIONS.includes(rawExt as any)) {
      throw new FileValidationFailedError(`Prohibited file extension '${rawExt}'.`);
    }

    if (!ALLOWED_FILE_EXTENSIONS.includes(rawExt as any)) {
      throw new FileValidationFailedError(`Unsupported file extension '${rawExt}'.`);
    }

    const normalizedMime = file.mimetype.toLowerCase();
    if (!ALLOWED_MIME_TYPES.includes(normalizedMime as any)) {
      throw new FileValidationFailedError(`Unsupported MIME type '${file.mimetype}'.`);
    }

    // 3. Magic Number / File Signature Validation (Rule 7)
    const signatureCheck = validateFileSignature(file.buffer, normalizedMime);
    if (!signatureCheck.valid) {
      throw new FileValidationFailedError(signatureCheck.reason || "Content signature mismatch.");
    }

    // 4. Safe Filename Normalization
    const safeName = sanitizeFileName(file.originalname);

    // 5. Unpredictable Storage Key Generation
    const storageKey = `${crypto.randomUUID()}${rawExt || ".bin"}`;

    // 6. Write to Storage Adapter
    let storageResult;
    try {
      storageResult = await this.storage.put(
        storageKey,
        file.buffer,
        normalizedMime,
        principal.universityId,
      );
    } catch (err: any) {
      throw new StorageUnavailableError(`Failed to persist file in storage: ${err.message}`);
    }

    // 7. Atomic Database Persistence & Initial Access Grant Creation
    try {
      const persistedFile = await withTenantContext(principal.universityId, async (tx) => {
        const createdFile = await tx.file.create({
          data: {
            universityId: principal.universityId,
            fileName: safeName,
            fileKey: storageKey,
            mimeType: normalizedMime,
            fileSizeBytes: BigInt(file.size),
            storageProvider: storageResult.storageProvider,
            storagePath: storageResult.storagePath,
            bucketName: storageResult.bucketName,
            checksum: storageResult.checksum,
            isPublic,
            uploadedByUserId: principal.userId,
          },
        });

        // Grant uploader initial READ access
        await tx.fileAccessGrant.create({
          data: {
            fileId: createdFile.id,
            userId: principal.userId,
            universityMembershipId: principal.membershipId,
            permission: FilePermission.READ,
          },
        });

        return createdFile;
      }, { userId: principal.userId });

      return FileService.serializeFile(persistedFile);
    } catch (dbErr) {
      // Compensating action: Clean up orphaned object from storage if DB transaction failed
      await this.storage.delete(storageResult.storagePath).catch(() => {});
      throw dbErr;
    }
  }

  /**
   * Retrieves file metadata within the tenant scope.
   */
  async getFile(fileId: string, principal: SessionPrincipal): Promise<FileDto> {
    const file = await this.withTenant(principal, (tx) => tx.file.findFirst({
      where: {
        id: fileId,
        universityId: principal.universityId,
      },
    }));

    if (!file) {
      throw new FileNotFoundError(fileId);
    }

    return FileService.serializeFile(file);
  }

  /**
   * Evaluates authorization and opens a download stream for the requested file.
   */
  async authorizeDownload(params: {
    fileId: string;
    principal?: SessionPrincipal | null;
    token?: string;
  }): Promise<AuthorizedDownloadResult> {
    const { fileId, principal, token } = params;

    // A. Authorized via Signed Download Token
    if (token) {
      const isValidToken = this.storage.verifySignedToken(fileId, token);
      if (!isValidToken) {
        throw new FileAccessDeniedError("Download token is invalid or has expired.", fileId);
      }

      const file = await withFileCapabilityContext(fileId, (tx) =>
        tx.file.findUnique({ where: { id: fileId } }),
      );

      if (!file) {
        throw new FileNotFoundError(fileId);
      }

      const stream = await this.storage.getStream(file.storagePath);
      return { stream, file };
    }

    // B. Authorized via Authenticated Session Principal
    if (!principal) {
      throw new FileAccessDeniedError("Authentication or valid download token required.", fileId);
    }

    const file = await this.withTenant(principal, (tx) => tx.file.findFirst({
      where: {
        id: fileId,
        universityId: principal.universityId,
      },
    }));

    if (!file) {
      throw new FileNotFoundError(fileId);
    }

    // Public files within tenant are accessible
    if (file.isPublic) {
      const stream = await this.storage.getStream(file.storagePath);
      return { stream, file };
    }

    // Uploader always has access to their own uploaded files
    if (file.uploadedByUserId === principal.userId) {
      const stream = await this.storage.getStream(file.storagePath);
      return { stream, file };
    }

    // Check explicit FileAccessGrant
    const grant = await this.withTenant(principal, (tx) => tx.fileAccessGrant.findFirst({
      where: {
        fileId: file.id,
        OR: [
          { userId: principal.userId },
          { universityMembershipId: principal.membershipId },
        ],
      },
    }));

    if (!grant) {
      throw new FileAccessDeniedError("You do not have permission to download this file.", fileId);
    }

    // Verify grant expiration
    if (grant.expiresAt && grant.expiresAt < new Date()) {
      throw new FileGrantExpiredError(fileId);
    }

    const stream = await this.storage.getStream(file.storagePath);
    return { stream, file };
  }

  /**
   * Issues a short-lived signed download capability URL.
   */
  async createSignedDownloadUrl(params: {
    fileId: string;
    principal: SessionPrincipal;
    expiresInSeconds?: number;
  }): Promise<{ downloadUrl: string; expiresAt: string }> {
    const { fileId, principal, expiresInSeconds = 300 } = params;

    const file = await this.withTenant(principal, (tx) => tx.file.findFirst({
      where: {
        id: fileId,
        universityId: principal.universityId,
      },
    }));

    if (!file) {
      throw new FileNotFoundError(fileId);
    }

    // Verify permission before issuing capability
    const isOwner = file.uploadedByUserId === principal.userId;
    if (!file.isPublic && !isOwner) {
      const grant = await this.withTenant(principal, (tx) => tx.fileAccessGrant.findFirst({
        where: {
          fileId: file.id,
          OR: [
            { userId: principal.userId },
            { universityMembershipId: principal.membershipId },
          ],
        },
      }));

      if (!grant) {
        throw new FileAccessDeniedError("You do not have access to this file.", fileId);
      }

      if (grant.expiresAt && grant.expiresAt < new Date()) {
        throw new FileGrantExpiredError(fileId);
      }
    }

    const signed = await this.storage.createSignedDownload({
      fileId: file.id,
      fileName: file.fileName,
      storagePath: file.storagePath,
      expiresInSeconds,
    });

    return {
      downloadUrl: signed.downloadUrl,
      expiresAt: signed.expiresAt.toISOString(),
    };
  }

  /**
   * Verifies that all provided attachment file IDs belong to the caller's university
   * and that the caller possesses valid, unexpired access grants before linking to messages.
   * (Enforces Section 13 Critical Security Invariant)
   */
  async validateAttachmentAccess(
    fileIds: string[],
    principal: SessionPrincipal,
  ): Promise<void> {
    if (!fileIds || fileIds.length === 0) {
      return;
    }

    for (const fileId of fileIds) {
      const file = await this.withTenant(principal, (tx) => tx.file.findFirst({
        where: {
          id: fileId,
          universityId: principal.universityId,
        },
      }));

      if (!file) {
        throw new FileNotFoundError(fileId);
      }

      if (file.isPublic || file.uploadedByUserId === principal.userId) {
        continue;
      }

      const grant = await this.withTenant(principal, (tx) => tx.fileAccessGrant.findFirst({
        where: {
          fileId: file.id,
          OR: [
            { userId: principal.userId },
            { universityMembershipId: principal.membershipId },
          ],
        },
      }));

      if (!grant) {
        throw new FileAccessDeniedError(
          `Cannot attach file '${fileId}': No active access grant found.`,
          fileId,
        );
      }

      if (grant.expiresAt && grant.expiresAt < new Date()) {
        throw new FileGrantExpiredError(fileId);
      }
    }
  }

  /**
   * Explicitly grants a user or university membership permission to access a file.
   */
  async grantAccess(params: {
    fileId: string;
    principal: SessionPrincipal;
    targetUserId?: string;
    targetMembershipId?: string;
    permission?: FilePermission;
    expiresAt?: Date;
  }): Promise<FileAccessGrant> {
    const {
      fileId,
      principal,
      targetUserId,
      targetMembershipId,
      permission = FilePermission.READ,
      expiresAt,
    } = params;

    const file = await this.withTenant(principal, (tx) => tx.file.findFirst({
      where: {
        id: fileId,
        universityId: principal.universityId,
      },
    }));

    if (!file) {
      throw new FileNotFoundError(fileId);
    }

    // Only uploader or university admin can grant access
    const isUploader = file.uploadedByUserId === principal.userId;
    const isAdmin =
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("SUPERADMIN");

    if (!isUploader && !isAdmin) {
      throw new FileAccessDeniedError("Only the file uploader or admin can grant access.", fileId);
    }

    return await this.withTenant(principal, (tx) => tx.fileAccessGrant.create({
      data: {
        fileId: file.id,
        userId: targetUserId,
        universityMembershipId: targetMembershipId,
        permission,
        expiresAt,
      },
    }));
  }
}

export const fileService = new FileService();
