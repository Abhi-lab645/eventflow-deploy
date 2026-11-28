import { describe, it, expect, vi, beforeEach } from "vitest";
import { fileClient, FileApiError } from "../../src/lib/files/client";

describe("Secure File Client (Prompt 39)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("uploadFile", () => {
    it("successfully uploads a file with FormData and bearer token", async () => {
      const mockFileDto = {
        id: "file-uuid-1234",
        universityId: "univ-iitb-1",
        fileName: "hall_reservation.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: "524288",
        storageProvider: "LOCAL",
        isPublic: false,
        uploadedByUserId: "user-1",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ file: mockFileDto }),
      } as Response);

      const file = new File(["test pdf content"], "hall_reservation.pdf", {
        type: "application/pdf",
      });

      const result = await fileClient.uploadFile(file, {
        bearerToken: "jwt-token-abc",
        isPublic: false,
      });

      expect(fetchSpy).toHaveBeenCalledWith("/api/files/upload", {
        method: "POST",
        body: expect.any(FormData),
        headers: {
          Authorization: "Bearer jwt-token-abc",
        },
        credentials: "include",
      });
      expect(result).toEqual(mockFileDto);
    });

    it("appends isPublic query parameter when isPublic is true", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({
          file: { id: "file-pub-1", isPublic: true },
        }),
      } as Response);

      const file = new File(["img data"], "badge.png", { type: "image/png" });
      await fileClient.uploadFile(file, { isPublic: true });

      expect(fetchSpy).toHaveBeenCalledWith("/api/files/upload?isPublic=true", expect.anything());
    });

    it("throws FileApiError with parsed server error details on failure", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: async () => ({
          error: {
            code: "UNSUPPORTED_MIME_TYPE",
            message: "File type application/x-msdownload is not allowed.",
          },
        }),
      } as Response);

      const file = new File(["bad data"], "program.exe", { type: "application/x-msdownload" });

      await expect(fileClient.uploadFile(file)).rejects.toThrow(FileApiError);
      await expect(fileClient.uploadFile(file)).rejects.toMatchObject({
        status: 400,
        code: "UNSUPPORTED_MIME_TYPE",
        message: "File type application/x-msdownload is not allowed.",
      });
    });
  });

  describe("getSignedDownloadUrl", () => {
    it("requests temporary signed capability URL with expiration parameter", async () => {
      const mockSignedResponse = {
        downloadUrl: "https://eventflow.internal/api/files/file-1/download?token=hmac-signature",
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      };

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => mockSignedResponse,
      } as Response);

      const result = await fileClient.getSignedDownloadUrl("file-1", {
        expiresInSeconds: 300,
        bearerToken: "jwt-token-xyz",
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/files/file-1/signed-url?expiresInSeconds=300",
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: "Bearer jwt-token-xyz",
          },
          credentials: "include",
        }
      );
      expect(result).toEqual(mockSignedResponse);
    });

    it("throws FileApiError when access is denied (403)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: async () => ({
          error: {
            code: "FILE_ACCESS_DENIED",
            message: "Caller possesses no active FileAccessGrant for this file.",
          },
        }),
      } as Response);

      await expect(fileClient.getSignedDownloadUrl("file-forbidden")).rejects.toMatchObject({
        status: 403,
        code: "FILE_ACCESS_DENIED",
      });
    });
  });

  describe("getDownloadUrl", () => {
    it("formats relative URL with capability token query string", () => {
      const url = fileClient.getDownloadUrl("file-99", "sig-token-abc");
      expect(url).toBe("/api/files/file-99/download?token=sig-token-abc");
    });

    it("formats relative URL without token when none provided", () => {
      const url = fileClient.getDownloadUrl("file-99");
      expect(url).toBe("/api/files/file-99/download");
    });
  });

  describe("downloadFile", () => {
    it("obtains signed capability URL, fetches blob and triggers browser download anchor", async () => {
      const mockSignedResponse = {
        downloadUrl: "/api/files/file-xyz/download?token=valid-hmac",
        expiresAt: new Date().toISOString(),
      };

      const signedSpy = vi.spyOn(fileClient, "getSignedDownloadUrl").mockResolvedValue(mockSignedResponse);

      const mockBlob = new Blob(["file-content"], { type: "application/pdf" });
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        blob: async () => mockBlob,
      } as Response);

      // Mock URL.createObjectURL and URL.revokeObjectURL
      const mockObjectUrl = "blob:http://localhost/test-uuid";
      const createObjectURLMock = vi.fn().mockReturnValue(mockObjectUrl);
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      // Mock anchor click
      const clickMock = vi.fn();
      const originalCreateElement = document.createElement.bind(document);
      vi.spyOn(document, "createElement").mockImplementation((tagName: string) => {
        const el = originalCreateElement(tagName);
        if (tagName === "a") {
          el.click = clickMock;
        }
        return el;
      });

      await fileClient.downloadFile("file-xyz", {
        fileName: "approved_budget.pdf",
        bearerToken: "jwt-token-123",
      });

      expect(signedSpy).toHaveBeenCalledWith("file-xyz", {
        bearerToken: "jwt-token-123",
        expiresInSeconds: 300,
      });
      expect(fetchSpy).toHaveBeenCalledWith("/api/files/file-xyz/download?token=valid-hmac");
      expect(createObjectURLMock).toHaveBeenCalledWith(mockBlob);
      expect(clickMock).toHaveBeenCalled();
    });
  });
});

