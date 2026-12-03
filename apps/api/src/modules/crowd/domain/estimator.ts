/**
 * Crowd estimator v1 (LLD §6.2–6.3). Pure and explainable:
 * - wait: a fresher staff-reported wait is shown as observed; otherwise Little's law W ≈ L / μ from the
 *   latest queue length and the throughput (recent check-in rate, else the temple's nominal rate), as a range
 *   that widens with the age of the observation;
 * - level: a fresher staff-reported density level is shown as observed; otherwise derived from the queue length
 *   with the temple's thresholds (no thresholds → no derived level).
 * Taint: if any input came from a simulated source, every output class is SIMULATED.
 */
import type { CrowdLevel, DataClass } from "@mds/contracts";
import { CROWD_LEVELS, LEVEL_METHOD, WAIT_METHOD } from "@mds/contracts";

export interface ObsInput {
  value: number;
  observedAt: Date;
  sourceId: string;
  simulated: boolean;
}

export interface Thresholds {
  moderate: number;
  high: number;
  veryHigh: number;
}

export interface EstimateInput {
  now: Date;
  freshnessMinutes: number;
  /** Latest observation of each metric inside the freshness window (older ones must not be passed). */
  queue?: ObsInput | undefined;
  wait?: ObsInput | undefined;
  density?: ObsInput | undefined;
  /** People per minute. */
  throughputPerMinute: number;
  /** The check-in system source when the rate came from recent admissions; null = configured nominal rate. */
  throughputSource: { sourceId: string; simulated: boolean } | null;
  thresholds: Thresholds | null;
}

export interface SnapshotDraft {
  asOf: Date;
  level: CrowdLevel | null;
  levelClass: DataClass | null;
  levelConfidence: number | null;
  waitMin: number | null;
  waitMax: number | null;
  waitClass: DataClass | null;
  waitConfidence: number | null;
  sourceIds: string[];
  method: string;
}

const round2 = (x: number) => Math.round(x * 100) / 100;
const ageMinutes = (now: Date, at: Date) => Math.max(0, (now.getTime() - at.getTime()) / 60_000);

/** Uncertainty half-width as a fraction: 0.2 when fresh, growing to 0.5 at the freshness limit, capped at 0.6. */
export function waitUncertainty(ageMin: number, freshnessMinutes: number): number {
  return Math.min(0.6, 0.2 + (0.3 * ageMin) / freshnessMinutes);
}

export function levelFromQueue(queueLength: number, t: Thresholds): CrowdLevel {
  if (queueLength >= t.veryHigh) return "VERY_HIGH";
  if (queueLength >= t.high) return "HIGH";
  if (queueLength >= t.moderate) return "MODERATE";
  return "LOW";
}

export function levelFromDensity(level: number): CrowdLevel {
  const i = Math.min(4, Math.max(1, Math.round(level))) - 1;
  return CROWD_LEVELS[i]!;
}

export function estimate(input: EstimateInput): SnapshotDraft | null {
  const { now, freshnessMinutes, queue, wait, density } = input;
  const used: ObsInput[] = [];
  const extraSources: { sourceId: string; simulated: boolean }[] = [];

  // ---- wait ----
  let waitMin: number | null = null;
  let waitMax: number | null = null;
  let waitClass: DataClass | null = null;
  let waitConfidence: number | null = null;
  if (wait && (!queue || wait.observedAt >= queue.observedAt)) {
    waitMin = waitMax = Math.round(wait.value);
    waitClass = "OBSERVED";
    used.push(wait);
  } else if (queue && input.throughputPerMinute > 0) {
    const w = queue.value / input.throughputPerMinute;
    const u = waitUncertainty(ageMinutes(now, queue.observedAt), freshnessMinutes);
    waitMin = Math.max(0, Math.floor(w * (1 - u)));
    waitMax = Math.max(waitMin, Math.ceil(w * (1 + u)));
    waitClass = "ESTIMATED";
    waitConfidence = round2(1 - u);
    used.push(queue);
    if (input.throughputSource) extraSources.push(input.throughputSource);
  }

  // ---- level ----
  let level: CrowdLevel | null = null;
  let levelClass: DataClass | null = null;
  let levelConfidence: number | null = null;
  if (density && (!queue || density.observedAt >= queue.observedAt)) {
    level = levelFromDensity(density.value);
    levelClass = "OBSERVED";
    used.push(density);
  } else if (queue && input.thresholds) {
    level = levelFromQueue(queue.value, input.thresholds);
    levelClass = "ESTIMATED";
    levelConfidence = round2(
      Math.max(0.4, 0.9 - (0.3 * ageMinutes(now, queue.observedAt)) / freshnessMinutes),
    );
    if (!used.includes(queue)) used.push(queue);
  }

  if (level === null && waitMin === null) return null;

  const all = [...used.map((o) => ({ sourceId: o.sourceId, simulated: o.simulated })), ...extraSources];
  const simulated = all.some((s) => s.simulated);
  const taint = (c: DataClass | null): DataClass | null => (c === null ? null : simulated ? "SIMULATED" : c);
  const methods = [
    waitClass === "ESTIMATED" ? WAIT_METHOD : null,
    levelClass === "ESTIMATED" ? LEVEL_METHOD : null,
  ]
    .filter(Boolean)
    .join("+");

  return {
    asOf: new Date(Math.min(...used.map((o) => o.observedAt.getTime()))),
    level,
    levelClass: taint(levelClass),
    levelConfidence,
    waitMin,
    waitMax,
    waitClass: taint(waitClass),
    waitConfidence,
    sourceIds: [...new Set(all.map((s) => s.sourceId))],
    method: methods || "direct-observation",
  };
}

/** Throughput (people/minute) from admissions in a recent window; null when too few to be meaningful. */
export function throughputFromAdmissions(
  admitted: number,
  windowMinutes: number,
  minAdmitted = 5,
): number | null {
  return admitted >= minAdmitted ? admitted / windowMinutes : null;
}

export function isStale(asOf: Date, now: Date, freshnessMinutes: number): boolean {
  return ageMinutes(now, asOf) > freshnessMinutes;
}
