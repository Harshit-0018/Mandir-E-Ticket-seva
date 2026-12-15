import type { SystemStatus } from "@mds/contracts";

/** Everything fine: all checks pass, no background job is late and no outbox message has failed. */
export function systemHealthy(s: SystemStatus): boolean {
  return (
    Object.values(s.checks).every((c) => c.ok) &&
    s.jobs.every((j) => j.status !== "LATE") &&
    s.outbox.failed === 0
  );
}
