import { z } from "zod";

const Check = z.object({
  ok: z.boolean(),
  latencyMs: z.number().nullable(),
  detail: z.string().nullable(),
});

export const JobStatus = z.enum(["OK", "LATE", "NEVER"]);
export type JobStatus = z.infer<typeof JobStatus>;

/** Messages that gave up after every retry, grouped by kind, with the latest error (personal data removed). */
export const OutboxFailure = z.object({
  eventType: z.string(),
  count: z.number().int(),
  lastFailedAt: z.iso.datetime(),
  lastError: z.string().nullable(),
});
export type OutboxFailure = z.infer<typeof OutboxFailure>;

/** Send failed messages again: all of them, or one kind. */
export const RetryOutboxBody = z.object({ eventType: z.string().trim().min(1).max(80).optional() });
export type RetryOutboxBody = z.infer<typeof RetryOutboxBody>;
export const RetryOutboxResult = z.object({ requeued: z.number().int() });
export type RetryOutboxResult = z.infer<typeof RetryOutboxResult>;

/** Platform health for the operations status page (M8, ADR-034). No personal data. */
export const SystemStatus = z.object({
  naradAi: z
    .object({
      enabled: z.boolean(),
      limit: z.number(),
      today: z
        .object({
          requests: z.number(),
          accepted: z.number(),
          failures: z.number(),
          blocked: z.number(),
          private: z.number(),
          rejected: z.number(),
          tokens: z.number(),
          metered: z.number(),
        })
        .nullable(),
    })
    .optional(),
  version: z.string(),
  environment: z.string(),
  startedAt: z.iso.datetime(),
  checkedAt: z.iso.datetime(),
  uptimeSeconds: z.number().int(),
  /** `tenantIsolation`: PostgreSQL row-level security confines temple workspaces to their temple (ADR-043). */
  checks: z.object({ database: Check, postgis: Check, cache: Check, tenantIsolation: Check }),
  jobs: z.array(
    z.object({
      /** `forecast` is the hourly Python forecaster (R3), timed from its last stored run. */
      name: z.enum(["outbox", "schedule", "holds", "crowd", "retention", "forecast"]),
      lastRunAt: z.iso.datetime().nullable(),
      expectedEverySeconds: z.number().int(),
      status: JobStatus,
    }),
  ),
  outbox: z.object({
    pending: z.number().int(),
    failed: z.number().int(),
    oldestPendingSeconds: z.number().int().nullable(),
    failures: z.array(OutboxFailure),
  }),
  serverErrorsLast24h: z.number().int().nullable(),
  totals: z.object({
    publishedTemples: z.number().int(),
    accounts: z.number().int(),
    bookingsNext7Days: z.number().int(),
    bookingsLast24h: z.number().int(),
  }),
});
export type SystemStatus = z.infer<typeof SystemStatus>;
