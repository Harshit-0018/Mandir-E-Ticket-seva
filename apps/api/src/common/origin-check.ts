import type { NextFunction, Request, Response } from "express";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import { toProblemDetails } from "./problem-details.js";
import { AppException } from "./app-exception.js";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * CSRF defence in depth (SECURITY_DESIGN §4): browsers always send Origin on cross-site unsafe
 * requests, so a state-changing request from an untrusted origin is rejected. Requests without an
 * Origin header (mobile apps, server-to-server) are allowed; cookies are also SameSite=Lax.
 */
export function originCheck(trusted: readonly string[], exemptPaths: readonly string[] = []) {
  const allowed = new Set(trusted.map((o) => o.replace(/\/$/, "")));
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (!UNSAFE.has(req.method) || !origin || allowed.has(origin)) return next();
    // Routes that use no cookies and verify the sender cryptographically (Razorpay's signed form post, ADR-047).
    if (exemptPaths.includes(req.path)) return next();
    const problem = toProblemDetails(
      new AppException(
        "FORBIDDEN",
        403,
        "Origin not allowed",
        "This request came from a site that is not trusted.",
      ),
      req.originalUrl,
    );
    res.status(403).type(PROBLEM_CONTENT_TYPE).json(problem);
  };
}
