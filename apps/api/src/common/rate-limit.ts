import type { NextFunction, Request, Response } from "express";
import type { Redis } from "ioredis";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import { AppException } from "./app-exception.js";
import { toProblemDetails } from "./problem-details.js";

export interface RateLimitOptions {
  readsPerMinute: number;
  writesPerMinute: number;
  /** Paths never limited (health checks). */
  skip: (path: string) => boolean;
}

/** Fixed one-minute window key for a client and request class. */
export function windowKey(ip: string, kind: "r" | "w", now: number): string {
  return `mds:rl:${kind}:${ip}:${Math.floor(now / 60_000)}`;
}

/**
 * Per-IP request limit for the whole API (anti-automation, ASVS V11; ADR-034). Generous on purpose:
 * many devotees at a temple share one public IP. Counts live in Valkey; if Valkey is unavailable the
 * request is allowed (availability over strictness — sign-in has its own limiter in Postgres).
 */
export function rateLimit(redis: Redis, opts: RateLimitOptions, now: () => number = Date.now) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "OPTIONS" || opts.skip(req.path)) return next();
    const write = !["GET", "HEAD"].includes(req.method);
    const limit = write ? opts.writesPerMinute : opts.readsPerMinute;
    const t = now();
    const key = windowKey(req.ip ?? "unknown", write ? "w" : "r", t);
    let count = 0;
    try {
      if (redis.status === "wait") await redis.connect();
      const [[, n]] = (await redis.multi().incr(key).expire(key, 120).exec()) as [[unknown, number], unknown];
      count = n;
    } catch {
      return next();
    }
    res.setHeader("RateLimit-Limit", String(limit));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, limit - count)));
    if (count <= limit) return next();
    const retry = 60 - Math.floor((t % 60_000) / 1000);
    res.setHeader("Retry-After", String(retry));
    res
      .status(429)
      .type(PROBLEM_CONTENT_TYPE)
      .json(
        toProblemDetails(
          new AppException(
            "RATE_LIMITED",
            429,
            "Too many requests",
            `Please wait ${retry} seconds and try again.`,
          ),
          req.originalUrl,
        ),
      );
  };
}

/** Headers for every API response: JSON is never framed, sniffed or used as a document. */
export function securityHeaders(docsPrefix: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Private by default, including errors. Public endpoints can explicitly opt into caching.
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    if (!req.path.startsWith(docsPrefix)) {
      res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    }
    next();
  };
}
