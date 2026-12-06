/**
 * Historical pattern (LLD §6.4) and slot recommendations (LLD §6.5). Pure functions.
 */
import type { Recommendation, RecommendationBasis, RecommendationReason } from "@mds/contracts";
import { PATTERN_MIN_SAMPLES } from "@mds/contracts";

const IST_OFFSET_MS = 330 * 60_000;

/** Weekday (0 = Sunday) and hour in India Standard Time. */
export function istWeekdayHour(at: Date): { weekday: number; hour: number } {
  const ist = new Date(at.getTime() + IST_OFFSET_MS);
  return { weekday: ist.getUTCDay(), hour: ist.getUTCHours() };
}

/** Linear-interpolated percentile of a sorted array (p in 0..1). */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new Error("percentile of empty set");
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

export interface WaitSample {
  asOf: Date;
  /** Mid-point of the wait range, minutes. */
  wait: number;
  sourceIds: readonly string[];
}

export interface HourlyCell {
  weekday: number;
  hour: number;
  p50: number;
  p90: number;
  n: number;
  sourceIds: string[];
  simulated: boolean;
}

/** Aggregates wait samples into weekday × hour cells (every cell with at least one sample). */
export function aggregateHourly(
  samples: readonly WaitSample[],
  simulatedSources: ReadonlySet<string>,
): HourlyCell[] {
  const groups = new Map<string, { weekday: number; hour: number; waits: number[]; sources: Set<string> }>();
  for (const s of samples) {
    const { weekday, hour } = istWeekdayHour(s.asOf);
    const key = `${weekday}:${hour}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { weekday, hour, waits: [], sources: new Set() }));
    g.waits.push(s.wait);
    for (const id of s.sourceIds) g.sources.add(id);
  }
  return [...groups.values()]
    .map((g) => {
      const sorted = g.waits.sort((a, b) => a - b);
      const sourceIds = [...g.sources].sort();
      return {
        weekday: g.weekday,
        hour: g.hour,
        p50: Math.round(percentile(sorted, 0.5) * 10) / 10,
        p90: Math.round(percentile(sorted, 0.9) * 10) / 10,
        n: sorted.length,
        sourceIds,
        simulated: sourceIds.some((id) => simulatedSources.has(id)),
      };
    })
    .sort((a, b) => a.weekday - b.weekday || a.hour - b.hour);
}

/** Confidence in a pattern from the typical sample size per cell. */
export function patternConfidence(cells: readonly { n: number }[]): number {
  if (cells.length === 0) return 0;
  const ns = cells.map((c) => c.n).sort((a, b) => a - b);
  const median = percentile(ns, 0.5);
  return Math.round(Math.min(0.95, 1 - 1 / Math.sqrt(median + 1)) * 100) / 100;
}

export interface CandidateSlot {
  id: string;
  startsAt: Date;
  localStart: string;
  localEnd: string;
  capacity: number;
  taken: number;
}

export interface RankResult {
  basis: RecommendationBasis | null;
  items: Recommendation[];
}

export const REC_WEIGHTS = { crowd: 0.6, remaining: 0.3, preference: 0.1 } as const;

/**
 * Rules-based ranking (rec-rules-v2): score = 0.6·(1 − expected crowd, normalised over the day)
 * + 0.3·(remaining capacity ratio) + 0.1·(preference fit, neutral 0.5 until devotees can state preferences).
 * Expected crowd comes from the stored forecast for that day and hour when there is one (it already includes
 * festival effects), else the weekday × hour pattern (cells with enough samples), else how full each slot
 * already is. Full slots are never recommended. Returns at most `limit` slots.
 */
export function rankSlots(
  slots: readonly CandidateSlot[],
  pattern: ReadonlyMap<string, { p50: number; n: number }>,
  limit = 3,
  forecast: ReadonlyMap<number, number> = new Map(),
): RankResult {
  const open = slots.filter((s) => s.capacity - s.taken > 0);
  if (open.length === 0) return { basis: null, items: [] };

  const fromForecast = open.map((s) => forecast.get(istWeekdayHour(s.startsAt).hour) ?? null);
  const fromPattern = open.map((s) => {
    const { weekday, hour } = istWeekdayHour(s.startsAt);
    const cell = pattern.get(`${weekday}:${hour}`);
    return cell && cell.n >= PATTERN_MIN_SAMPLES ? cell.p50 : null;
  });
  const useForecast = fromForecast.some((e) => e !== null);
  const usePattern = !useForecast && fromPattern.some((e) => e !== null);
  const expected = useForecast ? fromForecast : fromPattern;
  const basis: RecommendationBasis = useForecast
    ? "FORECAST"
    : usePattern
      ? "HISTORICAL_PATTERN"
      : "BOOKING_LOAD";
  const maxExpected = Math.max(0, ...expected.map((e) => e ?? 0));

  const scored = open.map((s, i) => {
    const remaining = (s.capacity - s.taken) / s.capacity;
    let crowdNorm: number;
    const codes: RecommendationReason[] = [];
    if (useForecast || usePattern) {
      const e = expected[i];
      crowdNorm = e === null || e === undefined ? 0.5 : maxExpected > 0 ? e / maxExpected : 0;
      if (e !== null && e !== undefined) {
        codes.push({ code: crowdNorm <= 0.34 ? "QUIETER" : crowdNorm <= 0.67 ? "MODERATE" : "BUSIEST" });
        codes.push({
          code: useForecast ? "EXPECTED_WAIT" : "TYPICAL_WAIT",
          minutes: Math.max(5, Math.round(e / 5) * 5),
        });
      }
    } else {
      crowdNorm = s.taken / s.capacity;
      if (crowdNorm < 0.5) codes.push({ code: "FEWER_BOOKINGS" });
    }
    if (remaining >= 0.5) codes.push({ code: "PLENTY_LEFT" });
    const score =
      REC_WEIGHTS.crowd * (1 - crowdNorm) + REC_WEIGHTS.remaining * remaining + REC_WEIGHTS.preference * 0.5;
    return { s, score: Math.round(score * 1000) / 1000, codes };
  });

  scored.sort((a, b) => b.score - a.score || a.s.startsAt.getTime() - b.s.startsAt.getTime());
  return {
    basis,
    items: scored.slice(0, limit).map(({ s, score, codes }) => ({
      slotId: s.id,
      startsAt: s.startsAt.toISOString(),
      localStart: s.localStart,
      localEnd: s.localEnd,
      score,
      reasons: codes.map((c) => reasonText(c, useForecast)),
      reasonCodes: codes,
    })),
  };
}

/** English reason text (API users and logs; the apps translate `reasonCodes`). */
export function reasonText(c: RecommendationReason, forecast = false): string {
  switch (c.code) {
    case "QUIETER":
      return forecast
        ? "Expected to be one of the quieter times of the day"
        : "Usually one of the quieter times of the day";
    case "MODERATE":
      return forecast ? "Expected to be moderately busy" : "Usually moderately busy at this time";
    case "BUSIEST":
      return forecast
        ? "Expected to be one of the busiest times of the day"
        : "Usually one of the busiest times of the day";
    case "TYPICAL_WAIT":
      return `Typical wait about ${c.minutes} minutes`;
    case "EXPECTED_WAIT":
      return `Expected wait about ${c.minutes} minutes`;
    case "FEWER_BOOKINGS":
      return "Fewer bookings so far than most times";
    case "PLENTY_LEFT":
      return "Plenty of places left";
  }
}
