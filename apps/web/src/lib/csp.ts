import { type NextRequest, type NextResponse } from "next/server";
import { sentryOrigin } from "./error-reporting";

/**
 * Content Security Policy with a fresh nonce on every page (ADR-043; supersedes the 'unsafe-inline' scripts
 * of ADR-034 §4). Only scripts carrying this request's nonce run — Next.js adds it to its own scripts — and
 * the scripts they load ('strict-dynamic'). Inline styles stay allowed (style attributes from React); they
 * cannot run code. Pages are rendered per request so each response has its own nonce.
 */
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const dev = process.env.NODE_ENV !== "production";

export function buildCsp(nonce: string, img = ""): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://cdn.razorpay.com${img ? ` ${img}` : ""}`,
    "font-src 'self' data:",
    `connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com${API.startsWith("http") ? ` ${API}` : ""}${sentryOrigin() ? ` ${sentryOrigin()}` : ""}`,
    // Razorpay Checkout for paid darshan (ADR-047): its script is loaded by our own (nonced) code.
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Passes the nonce to rendering (request headers `x-nonce` and the policy itself, from which Next.js reads
 * it) and sends the policy to the browser.
 */
export function withCsp(
  req: NextRequest,
  respond: (init: { request: { headers: Headers } }) => NextResponse,
  img = "",
): NextResponse {
  const nonce = newNonce();
  const policy = buildCsp(nonce, img);
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  const res = respond({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  return res;
}
