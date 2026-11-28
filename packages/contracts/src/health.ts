import { z } from "zod";

export const DependencyStatus = z.enum(["up", "down"]);

export const HealthLive = z.object({
  status: z.literal("ok"),
  service: z.string(),
  version: z.string(),
  time: z.iso.datetime(),
});
export type HealthLive = z.infer<typeof HealthLive>;

export const HealthReady = z.object({
  status: z.enum(["ready", "not_ready"]),
  checks: z.object({
    database: DependencyStatus,
    postgis: DependencyStatus,
    cache: DependencyStatus,
  }),
  time: z.iso.datetime(),
});
export type HealthReady = z.infer<typeof HealthReady>;
