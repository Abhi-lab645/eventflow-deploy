import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export interface AuthRateLimitOptions {
  bucket: string;
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  skipInTest?: boolean;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const stores = new Map<string, Map<string, RateLimitEntry>>();

function getBucketStore(bucket: string): Map<string, RateLimitEntry> {
  let store = stores.get(bucket);
  if (!store) {
    store = new Map<string, RateLimitEntry>();
    stores.set(bucket, store);
  }
  return store;
}

/** Reset rate limit buckets (primarily for deterministic automated tests). */
export function resetAuthRateLimiters(bucket?: string): void {
  if (bucket) {
    stores.get(bucket)?.clear();
    return;
  }
  for (const store of stores.values()) {
    store.clear();
  }
}

/**
 * Lightweight sliding/fixed window rate limiter for sensitive authentication endpoints
 * (OAuth start, OAuth callback, account linking/unlinking, login, registration, OTP).
 */
export function createAuthRateLimiter(options: AuthRateLimitOptions) {
  const {
    bucket,
    windowMs,
    maxRequests,
    keyGenerator = (req: Request) => {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 24);
    },
    skipInTest = true,
  } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    const forceEnabled = req.headers["x-test-rate-limit"] === "enforce";
    if (skipInTest && process.env.NODE_ENV === "test" && !forceEnabled) {
      next();
      return;
    }

    const store = getBucketStore(bucket);
    const key = keyGenerator(req);
    const now = Date.now();

    // Opportunistic bounded cleanup to prevent unbounded memory growth
    if (store.size > 5000) {
      for (const [k, entry] of store.entries()) {
        if (entry.resetAt <= now) {
          store.delete(k);
        }
      }
    }

    const existing = store.get(key);
    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - 1)));
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.status(429).json({
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many authentication attempts. Please wait a moment and try again.",
          retryAfterSeconds: retryAfterSec,
          correlationId: req.correlationId,
        },
      });
      return;
    }

    existing.count += 1;
    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - existing.count)));
    next();
  };
}
