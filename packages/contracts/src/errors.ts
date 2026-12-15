import { z } from "zod";

/** Stable machine-readable error codes (LLD §8). Clients localise by code. */
export const ErrorCode = z.enum([
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
  "SLOT_FULL",
  "SLOT_NOT_OPEN",
  "BOOKING_WINDOW_CLOSED",
  "GROUP_TOO_LARGE",
  "HOLD_EXPIRED",
  "HOLD_LIMIT_REACHED",
  "BOOKING_LIMIT_REACHED",
  "CANCELLATION_CUTOFF_PASSED",
  "TEMPLE_PAUSED",
  "BOOKING_MODE_NOT_SUPPORTED",
  "TEMPLE_NOT_AUTHORISED",
  "PAYMENT_REQUIRED",
  "PAYMENTS_UNAVAILABLE",
  "PAYMENT_INVALID",
  "IDEMPOTENCY_KEY_REUSED",
  "TICKET_INVALID_SIGNATURE",
  "TICKET_ALREADY_USED",
  "TICKET_WRONG_TEMPLE",
  "TICKET_OUTSIDE_WINDOW",
  "TICKET_CANCELLED",
  "ACCOUNT_HAS_STAFF_ACCESS",
  "REPORT_RANGE_TOO_LONG",
  "SLOT_HAS_PLACES",
  "WAITLIST_LIMIT_REACHED",
  "PUSH_NOT_ENABLED",
  "CROWD_WATCH_LIMIT",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** RFC 9457 problem details, extended with `code` and `traceId`. */
export const ProblemDetails = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: ErrorCode,
  detail: z.string().optional(),
  instance: z.string().optional(),
  traceId: z.string().optional(),
  errors: z
    .array(
      z.object({
        path: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
});
export type ProblemDetails = z.infer<typeof ProblemDetails>;

export const PROBLEM_CONTENT_TYPE = "application/problem+json";
