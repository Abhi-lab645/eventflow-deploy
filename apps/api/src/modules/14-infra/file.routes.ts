import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import {
  fileService,
  FileNotFoundError,
  FileAccessDeniedError,
  FileGrantExpiredError,
  FileValidationFailedError,
} from "./file.service";
import {
  MAX_FILE_SIZE_BYTES,
  MAX_UPLOAD_FILES_COUNT,
  UploadFileQuerySchema,
  SignedUrlQuerySchema,
} from "./file.schemas";

export const fileRouter: Router = Router();

const getParam = (param: string | string[] | undefined): string =>
  Array.isArray(param) ? (param[0] ?? "") : (param ?? "");

// Configure Multer for bounded in-memory buffering
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_UPLOAD_FILES_COUNT,
  },
});

/**
 * POST /api/files/upload
 * Authenticated multipart file upload.
 * Resolves active university tenant and creates initial uploader access grant.
 */
fileRouter.post(
  "/upload",
  IdentityResolver.authMiddleware(),
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      if (!req.file) {
        throw new FileValidationFailedError("No file attached in multipart form field 'file'.");
      }

      const queryParams = UploadFileQuerySchema.parse(req.query);

      const fileDto = await fileService.uploadFile({
        file: req.file,
        principal,
        isPublic: queryParams.isPublic,
      });

      res.status(201).json({
        file: fileDto,
      });
    } catch (err: any) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          res.status(400).json({
            error: {
              code: "FILE_TOO_LARGE",
              message: `File exceeds maximum allowed size of ${MAX_FILE_SIZE_BYTES} bytes (10 MB).`,
            },
          });
          return;
        }
        res.status(400).json({
          error: {
            code: "INVALID_UPLOAD",
            message: err.message,
          },
        });
        return;
      }

      if (err instanceof FileValidationFailedError) {
        res.status(400).json({
          error: {
            code: "FILE_VALIDATION_FAILED",
            message: err.message,
          },
        });
        return;
      }

      next(err);
    }
  },
);

/**
 * GET /api/files/:id/download
 * Secure, authorized file download.
 * Requires either an active authenticated session or a valid signed download token.
 */
fileRouter.get(
  "/:id/download",
  IdentityResolver.authMiddleware({ optional: true }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const fileId = getParam(req.params.id);
      const principal = (req as any).principal as SessionPrincipal | undefined;
      const token = req.query.token as string | undefined;

      const { stream, file } = await fileService.authorizeDownload({
        fileId,
        principal: principal || null,
        token,
      });

      // Safe download headers to prevent inline script execution and MIME sniffing
      res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
      res.setHeader("Content-Length", file.fileSizeBytes.toString());
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(file.fileName)}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      );
      res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");

      stream.on("error", (streamErr) => {
        if (!res.headersSent) {
          res.status(500).json({
            error: {
              code: "STREAM_READ_FAILED",
              message: "Failed reading stored file stream.",
            },
          });
        }
      });

      stream.pipe(res);
    } catch (err: any) {
      if (err instanceof FileNotFoundError) {
        res.status(404).json({
          error: {
            code: "FILE_NOT_FOUND",
            message: err.message,
          },
        });
        return;
      }

      if (err instanceof FileGrantExpiredError) {
        res.status(403).json({
          error: {
            code: "FILE_GRANT_EXPIRED",
            message: err.message,
          },
        });
        return;
      }

      if (err instanceof FileAccessDeniedError) {
        res.status(403).json({
          error: {
            code: "FILE_ACCESS_DENIED",
            message: err.message,
          },
        });
        return;
      }

      next(err);
    }
  },
);

/**
 * GET /api/files/:id/signed-url
 * Issues a temporary, expiring capability URL for downloading the file.
 */
fileRouter.get(
  "/:id/signed-url",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const fileId = getParam(req.params.id);
      const query = SignedUrlQuerySchema.parse(req.query);

      const result = await fileService.createSignedDownloadUrl({
        fileId,
        principal,
        expiresInSeconds: query.expiresInSeconds,
      });

      res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof FileNotFoundError) {
        res.status(404).json({
          error: {
            code: "FILE_NOT_FOUND",
            message: err.message,
          },
        });
        return;
      }

      if (err instanceof FileGrantExpiredError) {
        res.status(403).json({
          error: {
            code: "FILE_GRANT_EXPIRED",
            message: err.message,
          },
        });
        return;
      }

      if (err instanceof FileAccessDeniedError) {
        res.status(403).json({
          error: {
            code: "FILE_ACCESS_DENIED",
            message: err.message,
          },
        });
        return;
      }

      next(err);
    }
  },
);

/**
 * GET /api/files/:id
 * Retrieves file metadata within the caller's tenant scope.
 */
fileRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const fileId = getParam(req.params.id);
      const fileDto = await fileService.getFile(fileId, principal);
      res.status(200).json({ file: fileDto });
    } catch (err: any) {
      if (err instanceof FileNotFoundError) {
        res.status(404).json({
          error: {
            code: "FILE_NOT_FOUND",
            message: err.message,
          },
        });
        return;
      }

      next(err);
    }
  },
);

export const fileRoutes = fileRouter;
