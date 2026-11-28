import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { StorageProvider } from "@eventflow/db";
import type { FileStorageAdapter, StoragePutResult } from "./storage.adapter";

export class StoragePathTraversalError extends Error {
  constructor(attemptedPath: string) {
    super(`Storage path traversal detected: '${attemptedPath}'.`);
    this.name = "StoragePathTraversalError";
  }
}

export class StorageFileNotFoundError extends Error {
  constructor(filePath: string) {
    super(`Stored object not found at path: '${filePath}'.`);
    this.name = "StorageFileNotFoundError";
  }
}

export class LocalStorageAdapter implements FileStorageAdapter {
  private readonly rootDir: string;
  private readonly signingSecret: string;

  constructor(options?: { rootDir?: string; signingSecret?: string }) {
    this.rootDir = path.resolve(
      options?.rootDir ||
        process.env.EVENTFLOW_STORAGE_PATH ||
        process.env.STORAGE_PATH ||
        path.join(process.cwd(), ".storage"),
    );
    this.signingSecret =
      options?.signingSecret ||
      process.env.FILE_SIGNING_SECRET ||
      process.env.SESSION_SECRET ||
      "eventflow-default-file-signing-secret-do-not-use-in-production";

    // Ensure root directory exists
    if (!fs.existsSync(this.rootDir)) {
      fs.mkdirSync(this.rootDir, { recursive: true, mode: 0o700 });
    }
  }

  /**
   * Safely resolves a local storage path and ensures it does not escape the storage root.
   */
  private resolveSafePath(relativePath: string): string {
    const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
    const absolute = path.resolve(this.rootDir, normalized);

    if (!absolute.startsWith(this.rootDir)) {
      throw new StoragePathTraversalError(relativePath);
    }

    return absolute;
  }

  async put(
    key: string,
    buffer: Buffer,
    _mimeType: string,
    universityId: string,
  ): Promise<StoragePutResult> {
    const universityDir = path.join(this.rootDir, universityId);
    if (!fs.existsSync(universityDir)) {
      await fs.promises.mkdir(universityDir, { recursive: true, mode: 0o700 });
    }

    const relativePath = path.join(universityId, key);
    const targetPath = this.resolveSafePath(relativePath);

    // Compute SHA-256 checksum
    const checksum = crypto.createHash("sha256").update(buffer).digest("hex");

    // Write file to disk with restricted permissions
    await fs.promises.writeFile(targetPath, buffer, { mode: 0o600 });

    return {
      storagePath: relativePath,
      checksum,
      storageProvider: StorageProvider.LOCAL,
    };
  }

  async getStream(storagePath: string): Promise<NodeJS.ReadableStream> {
    const targetPath = this.resolveSafePath(storagePath);

    if (!fs.existsSync(targetPath)) {
      throw new StorageFileNotFoundError(storagePath);
    }

    return fs.createReadStream(targetPath);
  }

  async delete(storagePath: string): Promise<void> {
    try {
      const targetPath = this.resolveSafePath(storagePath);
      if (fs.existsSync(targetPath)) {
        await fs.promises.unlink(targetPath);
      }
    } catch (err: any) {
      if (err.code !== "ENOENT") {
        throw err;
      }
    }
  }

  async createSignedDownload(params: {
    fileId: string;
    fileName: string;
    storagePath: string;
    expiresInSeconds: number;
  }): Promise<{ downloadUrl: string; expiresAt: Date; token: string }> {
    const expiresAt = new Date(Date.now() + params.expiresInSeconds * 1000);
    const expiresAtMs = expiresAt.getTime().toString();

    // Payload: fileId:expiresAtMs
    const payload = `${params.fileId}:${expiresAtMs}`;
    const hmac = crypto.createHmac("sha256", this.signingSecret).update(payload).digest("hex");
    const token = Buffer.from(`${payload}:${hmac}`).toString("base64url");

    const downloadUrl = `/api/files/${encodeURIComponent(params.fileId)}/download?token=${token}`;

    return {
      downloadUrl,
      expiresAt,
      token,
    };
  }

  /**
   * Verifies an HMAC-signed download token for the given file ID.
   */
  verifySignedToken(fileId: string, token: string): boolean {
    try {
      const decoded = Buffer.from(token, "base64url").toString("utf8");
      const parts = decoded.split(":");
      if (parts.length !== 3) {
        return false;
      }

      const [tokenFileId, expiresAtMsStr, signature] = parts;
      if (tokenFileId !== fileId) {
        return false;
      }

      const expiresAtMs = Number(expiresAtMsStr);
      if (isNaN(expiresAtMs) || Date.now() > expiresAtMs) {
        return false;
      }

      const expectedHmac = crypto
        .createHmac("sha256", this.signingSecret)
        .update(`${tokenFileId}:${expiresAtMsStr}`)
        .digest("hex");

      const signatureBuf = Buffer.from(signature || "", "utf8");
      const expectedBuf = Buffer.from(expectedHmac, "utf8");

      if (signatureBuf.length !== expectedBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(signatureBuf, expectedBuf);
    } catch {
      return false;
    }
  }
}

