import "./env";
import crypto from "node:crypto";
import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pino, { type Logger } from "pino";
import { pinoHttp } from "pino-http";
import { ZodError } from "zod";
import { prisma } from "@eventflow/db";
import { formatPaise } from "@eventflow/shared";

// Core Non-AI Domain Errors & Routers
import { PolicyDenialError, PolicyDenialCode } from "./core/policy-engine";
import { InvalidStateTransitionError } from "./core/state-machines";
import {
  ConfirmationError,
  ConfirmationExpiredError,
  ConfirmationNotFoundError,
  ConfirmationAlreadyDecidedError,
  ConfirmationPayloadTamperedError,
} from "./core/confirmation.service";
import { IdempotencyConflictError, ConcurrentExecutionError } from "./core/idempotency.service";
import { TenantQuotaExceededError } from "./core/quota.service";
import {
  InvalidCredentialsError,
  UserAccountLockedOrInactiveError,
  VerificationTokenInvalidError,
  VerificationTokenExpiredError,
  UserNotFoundError,
  NoActiveMembershipError,
  AccountAlreadyExistsError,
  PublicRegistrationDisabledError,
  InvitationNotFoundOrUnauthorizedError,
  ReauthenticationFailedError,
  AuthError,
} from "./modules/01-identity/auth.service";
import {
  GoogleOAuthNotConfiguredError,
  GoogleOAuthProviderError,
  GoogleOAuthStateInvalidError,
  GoogleOAuthStateExpiredError,
  GoogleOAuthReplayError,
  GoogleIdTokenVerificationError,
  GoogleIdentityConflictError,
  GoogleUnlinkSafetyError,
  GoogleLinkChallengeInvalidError,
} from "./modules/01-identity/google-oauth.service";
import { authRoutes } from "./modules/01-identity/auth.routes";
import { institutionSetupRouter } from "./modules/01-identity/institution-setup.routes";
import { roleAccessRouter } from "./modules/01-identity/role-access.routes";
import {
  institutionApplicationRouter,
  platformInstitutionRouter as platformApplicationReviewRouter,
} from "./modules/01-identity/institution-application.routes";
import { institutionPublicProfileRouter } from "./modules/01-identity/institution-public-profile.routes";
import { platformInstitutionRouter } from "./modules/01-identity/platform-institution.routes";
import { eventRouter } from "./modules/03-events/event.routes";
import { registrationRouter } from "./modules/08-registration/registration.routes";
import { ticketRouter } from "./modules/08-registration/ticket.routes";
import { waitlistRouter } from "./modules/08-registration/waitlist.routes";
import { attendanceRouter } from "./modules/08-registration/attendance.routes";
import { teamRouter } from "./modules/05-teams/team.routes";
import { taskRouter } from "./modules/05-teams/task.routes";
import { budgetRouter } from "./modules/06-finance/budget.routes";
import { expenseRouter } from "./modules/06-finance/expense.routes";
import { announcementRouter } from "./modules/09-comms/announcement.routes";
import { CommunicationError } from "./modules/09-comms/communication.errors";
import { liveOpsRouter } from "./modules/10-liveops/live-ops.routes";
import { LiveOpsError } from "./modules/10-liveops/live-ops.errors";
import { judgingRouter } from "./modules/11-judging/judging.routes";
import { JudgingError } from "./modules/11-judging/judging.errors";
import { postEventRouter } from "./modules/12-post-event/post-event.routes";
import { PostEventError } from "./modules/12-post-event/post-event.errors";
import {
  EventServiceError,
  EventNotFoundError,
  EventAuthorizationError,
  EventValidationError,
  EventAmbiguousError,
  EventConfirmationRequiredError,
} from "./modules/03-events/event.service";
import {
  ScheduleServiceError,
  ScheduleValidationError,
  ScheduleItemNotFoundError,
  SessionNotFoundError,
  DocumentNotFoundError,
  TagNotFoundError,
  ScheduleLifecycleError,
  DependencyCycleError,
  DependencyValidationError,
  DocumentSecurityError,
} from "./modules/03-events/schedule.service";
import { notificationStreamRouter } from "./modules/09-comms/notification-stream.routes";
import { fileRouter } from "./modules/14-infra/file.routes";
import {
  FileServiceError,
  FileNotFoundError,
  FileAccessDeniedError,
  FileGrantExpiredError,
  FileValidationFailedError,
  StorageUnavailableError,
} from "./modules/14-infra/file.service";
import { publicRouter } from "./modules/00-public/public.routes";
import {
  PublicServiceError,
  PublicNotFoundError,
  PublicValidationError,
} from "./modules/00-public/public.service";
import { dashboardRouter } from "./modules/04-dashboard/dashboard.routes";
import { calendarRouter, academicCalendarRouter } from "./modules/03-events/calendar.routes";
import { proposalRouter } from "./modules/03-events/proposal.routes";
import { governanceRouter } from "./modules/04-governance/governance.routes";
import { venueRouter, venueBookingRouter } from "./modules/07-logistics/venue.routes";
import {
  resourceRouter,
  resourceCategoryRouter,
  resourceBookingRouter,
  resourceMovementRouter,
} from "./modules/07-logistics/resource.routes";
import {
  ProposalError,
  ProposalNotFoundError,
  ProposalVersionNotFoundError,
  ProposalValidationError,
  ProposalLifecycleError,
  ProposalConcurrencyError,
  ProposalCommentPrivacyError,
} from "./modules/03-events/proposal.service";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id?: string;
      correlationId?: string;
      rawBody?: Buffer;
    }
  }
}

export interface ErrorResponseEnvelope {
  error: {
    code: string;
    message: string;
    correlationId?: string;
    details?: Record<string, unknown> | unknown[];
    step?: number;
    stepName?: string;
    denialCode?: string;
    machineName?: string;
    from?: string;
    to?: string;
    allowedTransitions?: readonly string[];
    idempotencyKey?: string;
    issues?: unknown[];
  };
}

export const logger: Logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info"),
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["set-cookie"]',
      "password",
      "token",
      "confirmationToken",
      "sessionToken",
      "clientSecret",
      "codeVerifier",
      "idToken",
      "linkChallengeToken",
    ],
    censor: "[REDACTED]",
  },
});

export function redactConfirmationUrl(url: string | undefined): string {
  return (url ?? "")
    .replace(/(\/api\/confirmations\/)[^/]+(\/decide)/g, "$1[redacted]$2")
    .replace(/([?&]code=)[^&]+/gi, "$1[redacted]")
    .replace(/([?&]state=)[^&]+/gi, "$1[redacted]");
}

export const correlationIdMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const incomingId =
    (req.headers["x-correlation-id"] as string) || (req.headers["x-request-id"] as string);

  const correlationId =
    incomingId && incomingId.trim().length > 0 ? incomingId.trim() : crypto.randomUUID();

  req.correlationId = correlationId;
  req.id = correlationId;

  res.setHeader("x-correlation-id", correlationId);
  res.setHeader("x-request-id", correlationId);

  next();
};

export const httpLoggingMiddleware: RequestHandler = pinoHttp({
  logger,
  serializers: {
    req: (req) => ({
      method: req.method,
      url: redactConfirmationUrl(req.url),
    }),
  },
  genReqId: (req) => (req as Request).correlationId || crypto.randomUUID(),
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  autoLogging: {
    ignore: (req) => req.url === "/health" || req.url === "/favicon.ico",
  },
}) as unknown as RequestHandler;

function resolveAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const rawCors = env.CORS_ORIGIN || env.CORS_ORIGINS;
  const configured = rawCors
    ? rawCors
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (configured.length > 0) {
    return configured;
  }

  const webAppUrl = env.WEB_APP_URL?.trim().replace(/\/$/, "");
  if (env.NODE_ENV === "production") {
    return webAppUrl ? [webAppUrl] : [];
  }

  return [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
  ];
}

export const corsMiddleware: RequestHandler = cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowedOrigins = resolveAllowedOrigins();
    const isProd = process.env.NODE_ENV === "production";
    if (
      allowedOrigins.includes(origin) ||
      (!isProd && allowedOrigins.includes("*")) ||
      !isProd
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin '${origin}' not allowed by CORS`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "x-correlation-id",
    "x-request-id",
    "Idempotency-Key",
    "Accept",
  ],
  exposedHeaders: ["x-correlation-id", "x-request-id", "Idempotency-Key"],
});

export function resolveCookieSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configuredSecret = env.COOKIE_SECRET ?? env.SESSION_SECRET;

  if (env.NODE_ENV === "production") {
    if (!configuredSecret || configuredSecret.length < 32) {
      throw new Error(
        "COOKIE_SECRET (or SESSION_SECRET) must be configured with at least 32 characters in production.",
      );
    }
    return configuredSecret;
  }

  return configuredSecret || "eventflow-development-cookie-secret-only";
}

export const cookieMiddleware: RequestHandler = cookieParser(resolveCookieSecret());

export type ExtraErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  correlationId: string | undefined,
) => boolean;

export function createGlobalErrorHandler(extraHandler?: ExtraErrorHandler) {
  return (err: any, req: Request, res: Response, _next: NextFunction): void => {
    const correlationId = req.correlationId || (req.headers["x-correlation-id"] as string);

    if (err instanceof PolicyDenialError) {
      const isAuth = err.violation.code === PolicyDenialCode.UNAUTHENTICATED;
      const isConfirmation = err.violation.code === PolicyDenialCode.CONFIRMATION_REQUIRED;
      const statusCode = isAuth ? 401 : isConfirmation ? 428 : 403;

      res.status(statusCode).json({
        error: {
          code: "POLICY_DENIAL",
          message: err.message,
          step: err.violation.step,
          stepName: err.violation.stepName,
          denialCode: err.violation.code,
          details: err.violation.details,
          correlationId,
        },
      });
      return;
    }

    if (err instanceof InvalidStateTransitionError) {
      res.status(422).json({
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: err.message,
          entity: err.entity,
          from: err.from,
          to: err.to,
          allowedTransitions: err.allowed,
          correlationId,
        },
      });
      return;
    }

    if (err instanceof ConfirmationExpiredError) {
      res.status(410).json({ error: { code: "CONFIRMATION_EXPIRED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ConfirmationNotFoundError) {
      res.status(404).json({ error: { code: "CONFIRMATION_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ConfirmationAlreadyDecidedError) {
      res.status(409).json({ error: { code: "CONFIRMATION_ALREADY_DECIDED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ConfirmationPayloadTamperedError) {
      res.status(400).json({ error: { code: "CONFIRMATION_PAYLOAD_TAMPERED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ConfirmationError) {
      res.status(400).json({ error: { code: "CONFIRMATION_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof IdempotencyConflictError) {
      res.status(409).json({
        error: {
          code: "IDEMPOTENCY_CONFLICT",
          message: err.message,
          idempotencyKey: err.idempotencyKey,
          correlationId,
        },
      });
      return;
    }

    if (err instanceof ConcurrentExecutionError) {
      res.status(429).json({
        error: {
          code: "CONCURRENT_EXECUTION_CONFLICT",
          message: err.message,
          idempotencyKey: err.idempotencyKey,
          correlationId,
        },
      });
      return;
    }

    if (err instanceof TenantQuotaExceededError) {
      res.status(429).json({
        error: {
          code: "TENANT_QUOTA_EXCEEDED",
          message: err.message,
          quotaType: err.quotaType,
          currentUsage: err.currentUsage.toString(),
          limit: err.limit.toString(),
          resetAt: err.resetAt.toISOString(),
          correlationId,
        },
      });
      return;
    }

    if (extraHandler && extraHandler(err, req, res, correlationId)) {
      return;
    }

    if (err instanceof InvalidCredentialsError) {
      res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: err.message, correlationId } });
      return;
    }
    if (err instanceof UserAccountLockedOrInactiveError) {
      res.status(403).json({
        error: {
          code: "USER_ACCOUNT_INACTIVE",
          message: err.message,
          accountStatus: err.accountStatus,
          correlationId,
        },
      });
      return;
    }
    if (err instanceof VerificationTokenExpiredError) {
      res.status(410).json({ error: { code: "VERIFICATION_TOKEN_EXPIRED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof VerificationTokenInvalidError) {
      res.status(400).json({ error: { code: "VERIFICATION_TOKEN_INVALID", message: err.message, correlationId } });
      return;
    }
    if (err instanceof UserNotFoundError) {
      res.status(404).json({ error: { code: "USER_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof NoActiveMembershipError) {
      res.status(403).json({ error: { code: "NO_ACTIVE_MEMBERSHIP", message: err.message, correlationId } });
      return;
    }
    if (err instanceof AccountAlreadyExistsError) {
      res.status(409).json({ error: { code: "ACCOUNT_ALREADY_EXISTS", message: err.message, correlationId } });
      return;
    }
    if (err instanceof PublicRegistrationDisabledError) {
      res.status(403).json({ error: { code: "REGISTRATION_DISABLED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof InvitationNotFoundOrUnauthorizedError) {
      res.status(404).json({ error: { code: "INVITATION_INVALID", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ReauthenticationFailedError) {
      res.status(401).json({ error: { code: "REAUTHENTICATION_FAILED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof GoogleOAuthNotConfiguredError) {
      res.status(503).json({ error: { code: err.code, message: err.message, correlationId } });
      return;
    }
    if (err instanceof GoogleOAuthStateExpiredError) {
      res.status(410).json({ error: { code: err.code, message: err.message, correlationId } });
      return;
    }
    if (err instanceof GoogleOAuthReplayError || err instanceof GoogleIdentityConflictError) {
      res.status(409).json({ error: { code: err.code, message: err.message, correlationId } });
      return;
    }
    if (err instanceof GoogleIdTokenVerificationError) {
      res.status(401).json({ error: { code: err.code, message: err.message, correlationId } });
      return;
    }
    if (
      err instanceof GoogleOAuthStateInvalidError ||
      err instanceof GoogleUnlinkSafetyError ||
      err instanceof GoogleLinkChallengeInvalidError ||
      err instanceof GoogleOAuthProviderError
    ) {
      res.status(400).json({ error: { code: err.code, message: err.message, correlationId } });
      return;
    }
    if (err instanceof AuthError) {
      res.status(400).json({ error: { code: "AUTHENTICATION_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof FileNotFoundError) {
      res.status(404).json({ error: { code: "FILE_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof FileGrantExpiredError) {
      res.status(403).json({ error: { code: "FILE_GRANT_EXPIRED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof FileAccessDeniedError) {
      res.status(403).json({ error: { code: "FILE_ACCESS_DENIED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof FileValidationFailedError) {
      res.status(400).json({ error: { code: "FILE_VALIDATION_FAILED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof StorageUnavailableError) {
      res.status(500).json({ error: { code: "STORAGE_UNAVAILABLE", message: err.message, correlationId } });
      return;
    }
    if (err instanceof FileServiceError) {
      res.status(400).json({ error: { code: "FILE_SERVICE_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof EventNotFoundError) {
      res.status(404).json({ error: { code: "EVENT_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof EventConfirmationRequiredError) {
      res.status(428).json({ error: { code: "CONFIRMATION_REQUIRED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof EventAuthorizationError) {
      res.status(403).json({ error: { code: "EVENT_AUTHORIZATION_DENIED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof EventAmbiguousError) {
      res.status(409).json({
        error: {
          code: "EVENT_AMBIGUOUS",
          message: err.message,
          candidates: err.candidates,
          correlationId,
        },
      });
      return;
    }
    if (err instanceof EventValidationError) {
      res.status(400).json({ error: { code: "EVENT_VALIDATION_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof EventServiceError) {
      res.status(400).json({ error: { code: "EVENT_SERVICE_ERROR", message: err.message, correlationId } });
      return;
    }

    if (
      err instanceof ScheduleItemNotFoundError ||
      err instanceof SessionNotFoundError ||
      err instanceof DocumentNotFoundError ||
      err instanceof TagNotFoundError
    ) {
      res.status(404).json({ error: { code: "RESOURCE_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof DependencyCycleError) {
      res.status(409).json({
        error: {
          code: "DEPENDENCY_CYCLE_ERROR",
          message: err.message,
          path: err.path,
          correlationId,
        },
      });
      return;
    }
    if (err instanceof ScheduleLifecycleError) {
      res.status(400).json({ error: { code: "SCHEDULE_LIFECYCLE_ERROR", message: err.message, correlationId } });
      return;
    }
    if (
      err instanceof ScheduleValidationError ||
      err instanceof DependencyValidationError ||
      err instanceof DocumentSecurityError
    ) {
      res.status(400).json({ error: { code: "SCHEDULE_VALIDATION_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ScheduleServiceError) {
      res.status(400).json({ error: { code: "SCHEDULE_SERVICE_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof PublicNotFoundError) {
      res.status(404).json({ error: { code: err.code || "PUBLIC_RESOURCE_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof PublicValidationError) {
      res.status(400).json({ error: { code: err.code || "PUBLIC_VALIDATION_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof PublicServiceError) {
      res.status(err.statusCode || 500).json({ error: { code: err.code || "PUBLIC_SERVICE_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof ProposalNotFoundError || err instanceof ProposalVersionNotFoundError) {
      res.status(404).json({ error: { code: "PROPOSAL_NOT_FOUND", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ProposalConcurrencyError || err instanceof ProposalLifecycleError) {
      res.status(409).json({ error: { code: "PROPOSAL_CONFLICT", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ProposalCommentPrivacyError) {
      res.status(403).json({ error: { code: "PROPOSAL_COMMENT_ACCESS_DENIED", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ProposalValidationError) {
      res.status(400).json({ error: { code: "PROPOSAL_VALIDATION_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof ProposalError) {
      res.status(400).json({ error: { code: "PROPOSAL_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof CommunicationError) {
      res.status(err.statusCode || 400).json({ error: { code: err.code || "COMMUNICATION_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof LiveOpsError) {
      res.status(err.status || 400).json({ error: { code: err.code || "LIVEOPS_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof JudgingError) {
      res.status(err.status || 400).json({ error: { code: err.code || "JUDGING_ERROR", message: err.message, correlationId } });
      return;
    }
    if (err instanceof PostEventError) {
      res.status(err.status || 400).json({ error: { code: err.code || "POST_EVENT_ERROR", message: err.message, correlationId } });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid input parameters",
          issues: err.errors,
          correlationId,
        },
      });
      return;
    }

    if (err.type === "entity.parse.failed") {
      res.status(400).json({
        error: {
          code: "INVALID_JSON_BODY",
          message: "Malformed JSON payload in request body",
          correlationId,
        },
      });
      return;
    }

    logger.error(
      { err, correlationId, url: redactConfirmationUrl(req.originalUrl), method: req.method },
      "Unhandled server error encountered",
    );

    res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message:
          process.env.NODE_ENV === "production"
            ? "An unexpected internal server error occurred"
            : err.message || "Internal server error",
        correlationId,
      },
    });
  };
}

export function mountDisabledAiRoutes(application: Express): void {
  const aiDisabledHandler = (req: Request, res: Response): void => {
    res.status(404).json({
      error: {
        code: "AI_SUBSYSTEM_DISABLED",
        message: "The EventFlow AI subsystem is disabled in this deployment.",
        correlationId: req.correlationId,
      },
    });
  };

  application.use("/api/conversations", aiDisabledHandler);
  application.use("/api/v1/conversations", aiDisabledHandler);
  application.use("/api/confirmations", aiDisabledHandler);
  application.use("/api/v1/confirmations", aiDisabledHandler);
}

export interface CreateNonAiServerOptions {
  mountAiRoutes?: (application: Express) => void;
  disableAiRoutes?: boolean;
  extraErrorHandler?: ExtraErrorHandler;
}

export function createNonAiServer(options: CreateNonAiServerOptions = {}): Express {
  const application: Express = express();

  if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY === "true") {
    application.set("trust proxy", 1);
  }

  application.use(correlationIdMiddleware);
  application.use(httpLoggingMiddleware);
  application.use(corsMiddleware);
  application.use(cookieMiddleware);
  application.use(express.json({ limit: "5mb" }));
  application.use(express.urlencoded({ extended: true, limit: "5mb" }));

  application.get("/health", (_req: Request, res: Response) => {
    const uptimeSeconds = process.uptime();
    const memoryUsage = process.memoryUsage();

    res.status(200).json({
      status: "ok",
      service: "@eventflow/api",
      aiEnabled: !options.disableAiRoutes && Boolean(options.mountAiRoutes),
      timestamp: new Date().toISOString(),
      uptime: `${Math.floor(uptimeSeconds)}s`,
      uptimeSeconds,
      memory: {
        rssMb: Math.round(memoryUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      },
      environment: process.env.NODE_ENV || "development",
    });
  });

  application.get("/health/ready", async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: "ready",
        database: "connected",
        aiEnabled: !options.disableAiRoutes && Boolean(options.mountAiRoutes),
        timestamp: new Date().toISOString(),
      });
    } catch (dbErr: any) {
      logger.error({ err: dbErr }, "Readiness check failed: Database unreachable");
      res.status(503).json({
        status: "unready",
        database: "disconnected",
        error: process.env.NODE_ENV === "production" ? "Database unreachable" : dbErr.message,
        timestamp: new Date().toISOString(),
      });
    }
  });

  application.get("/api/v1/info", (_req: Request, res: Response) => {
    res.json({
      name: "EventFlow API",
      version: "0.1.0",
      aiEnabled: !options.disableAiRoutes && Boolean(options.mountAiRoutes),
      exampleBudget: formatPaise(100000n),
    });
  });

  application.use("/api/auth", authRoutes);
  application.use("/api/v1/auth", authRoutes);
  application.use("/api/institution", institutionSetupRouter);
  application.use("/api/v1/institution", institutionSetupRouter);
  application.use("/api/role-access", roleAccessRouter);
  application.use("/api/v1/role-access", roleAccessRouter);
  application.use("/api/institution-applications", institutionApplicationRouter);
  application.use("/api/v1/institution-applications", institutionApplicationRouter);
  application.use("/api/platform-admin/institution-applications", platformApplicationReviewRouter);
  application.use("/api/v1/platform-admin/institution-applications", platformApplicationReviewRouter);
  application.use("/api/institution/public-profile", institutionPublicProfileRouter);
  application.use("/api/v1/institution/public-profile", institutionPublicProfileRouter);
  application.use("/api/platform-admin/institutions", platformInstitutionRouter);
  application.use("/api/v1/platform-admin/institutions", platformInstitutionRouter);

  if (options.disableAiRoutes) {
    mountDisabledAiRoutes(application);
  } else if (options.mountAiRoutes) {
    options.mountAiRoutes(application);
  }

  application.use("/api/notifications", notificationStreamRouter);
  application.use("/api/v1/notifications", notificationStreamRouter);
  application.use("/api/files", fileRouter);
  application.use("/api/v1/files", fileRouter);
  application.use("/api/events", eventRouter);
  application.use("/api/v1/events", eventRouter);
  application.use("/api", registrationRouter);
  application.use("/api/v1", registrationRouter);
  application.use("/api", ticketRouter);
  application.use("/api/v1", ticketRouter);
  application.use("/api", waitlistRouter);
  application.use("/api/v1", waitlistRouter);
  application.use("/api", attendanceRouter);
  application.use("/api/v1", attendanceRouter);
  application.use("/api", teamRouter);
  application.use("/api/v1", teamRouter);
  application.use("/api", taskRouter);
  application.use("/api/v1", taskRouter);
  application.use("/api", budgetRouter);
  application.use("/api/v1", budgetRouter);
  application.use("/api", expenseRouter);
  application.use("/api/v1", expenseRouter);
  application.use("/api", announcementRouter);
  application.use("/api/v1", announcementRouter);
  application.use("/api", liveOpsRouter);
  application.use("/api/v1", liveOpsRouter);
  application.use("/api", judgingRouter);
  application.use("/api/v1", judgingRouter);
  application.use("/api", postEventRouter);
  application.use("/api/v1", postEventRouter);
  application.use("/api/public", publicRouter);
  application.use("/api/v1/public", publicRouter);
  application.use("/api/dashboard", dashboardRouter);
  application.use("/api/v1/dashboard", dashboardRouter);
  application.use("/api/calendar", calendarRouter);
  application.use("/api/v1/calendar", calendarRouter);
  application.use("/api/academic-calendar", academicCalendarRouter);
  application.use("/api/v1/academic-calendar", academicCalendarRouter);
  application.use("/api/proposals", proposalRouter);
  application.use("/api/v1/proposals", proposalRouter);
  application.use("/api/approvals", governanceRouter);
  application.use("/api/v1/approvals", governanceRouter);
  application.use("/api/venues", venueRouter);
  application.use("/api/v1/venues", venueRouter);
  application.use("/api/venue-bookings", venueBookingRouter);
  application.use("/api/v1/venue-bookings", venueBookingRouter);
  application.use("/api/resources", resourceRouter);
  application.use("/api/v1/resources", resourceRouter);
  application.use("/api/resource-categories", resourceCategoryRouter);
  application.use("/api/v1/resource-categories", resourceCategoryRouter);
  application.use("/api/resource-bookings", resourceBookingRouter);
  application.use("/api/v1/resource-bookings", resourceBookingRouter);
  application.use("/api/resource-movements", resourceMovementRouter);
  application.use("/api/v1/resource-movements", resourceMovementRouter);

  application.use((req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: `Route '${req.method} ${redactConfirmationUrl(req.originalUrl)}' not found`,
        correlationId: req.correlationId,
      },
    });
  });

  application.use(createGlobalErrorHandler(options.extraErrorHandler));

  return application;
}

export interface RuntimeDatabaseRoleState {
  roleName: string;
  isSuperuser: boolean;
  canBypassRls: boolean;
}

export type RuntimeDatabaseRoleInspector = () => Promise<RuntimeDatabaseRoleState[]>;

export async function assertRestrictedRuntimeDatabaseRole(
  inspect: RuntimeDatabaseRoleInspector = async () =>
    prisma.$queryRaw<RuntimeDatabaseRoleState[]>`
      SELECT
        current_user AS "roleName",
        rolsuper AS "isSuperuser",
        rolbypassrls AS "canBypassRls"
      FROM pg_roles
      WHERE rolname = current_user
    `,
): Promise<void> {
  const [role] = await inspect();
  if (!role) {
    throw new Error("Unable to verify the runtime PostgreSQL role.");
  }
  if (role.isSuperuser || role.canBypassRls) {
    throw new Error(
      `Unsafe runtime PostgreSQL role '${role.roleName}': superuser or BYPASSRLS privileges are not permitted in production.`,
    );
  }
}

export async function startExpressServer(
  application: Express,
  port = Number(process.env.PORT || 4000),
  host = process.env.HOST || "0.0.0.0",
) {
  if (process.env.NODE_ENV === "production") {
    await assertRestrictedRuntimeDatabaseRole();
  }

  const server = application.listen(port, host, () => {
    logger.info(
      { port, host, env: process.env.NODE_ENV || "development" },
      `EventFlow API server listening on ${host}:${port}`,
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Received shutdown signal, closing server...");
    server.close(async () => {
      logger.info("HTTP server closed, disconnecting Prisma...");
      await prisma.$disconnect();
      logger.info("Prisma disconnected, process exiting cleanly.");
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  return server;
}
