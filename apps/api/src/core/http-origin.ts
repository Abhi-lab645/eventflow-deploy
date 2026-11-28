import type { NextFunction, Request, Response } from "express";

const localBrowserOrigins = [
  "http://localhost:3000", "http://localhost:3001",
  "http://127.0.0.1:3000", "http://127.0.0.1:3001",
];

/** Cookie-authenticated mutations need an approved browser Origin. */
export function requireTrustedMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  const cookie = cookies?.session_token || cookies?.ef_google_link;
  if (!cookie || req.headers.authorization || req.headers["x-session-token"]) {
    next();
    return;
  }
  const configured = process.env.CORS_ORIGIN?.split(",").map((value) => value.trim()).filter(Boolean);
  const allowed = configured?.length ? configured : localBrowserOrigins;
  const origin = req.header("Origin");
  const host = req.header("Host");
  const sameHost = Boolean(origin && host && (() => {
    try { return new URL(origin).host === host; } catch { return false; }
  })());
  if (!origin || (!allowed.includes(origin) && !sameHost)) {
    res.status(403).json({ error: { code: "ORIGIN_DENIED", message: "Request origin is not approved." } });
    return;
  }
  next();
}
