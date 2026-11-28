import type { StorageProvider } from "@eventflow/db";

export interface StoragePutResult {
  storagePath: string;
  checksum: string;
  storageProvider: StorageProvider;
  bucketName?: string;
}

export interface FileStorageAdapter {
  /**
   * Writes file buffer to storage under a secure, server-generated key.
   */
  put(
    key: string,
    buffer: Buffer,
    mimeType: string,
    universityId: string,
  ): Promise<StoragePutResult>;

  /**
   * Retrieves a readable stream for the specified storage path.
   */
  getStream(storagePath: string): Promise<NodeJS.ReadableStream>;

  /**
   * Deletes the stored object from storage.
   */
  delete(storagePath: string): Promise<void>;

  /**
   * Generates a signed, expiring download capability for the file.
   */
  createSignedDownload(params: {
    fileId: string;
    fileName: string;
    storagePath: string;
    expiresInSeconds: number;
  }): Promise<{ downloadUrl: string; expiresAt: Date; token: string }>;
}

