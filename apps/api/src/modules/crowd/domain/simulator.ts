/**
 * Demo crowd simulator (LLD §6.6). Deterministic per temple and time, so the same history is produced on
 * every run. Output is only ever stored through a SIMULATOR data source (is_simulated), which the database
 * restricts to DEMO temples and labels SIMULATED end to end.
 */
import { istWeekdayHour } from "./patterns.js";

/** Small deterministic hash → [0, 1). */
export function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

/** Relative crowd by hour of day (IST): morning and evening peaks, quiet early afternoon, closed at night. */
const HOUR_CURVE = [
  0, 0, 0, 0, 0, 0.35, 0.8, 1, 0.9, 0.7, 0.55, 0.5, 0.45, 0.35, 0.3, 0.35, 0.5, 0.75, 0.95, 0.85, 0.6, 0.4, 0,
  0,
];
/** Sunday … Saturday. */
const WEEKDAY_FACTOR = [1.45, 1.15, 0.85, 0.8, 0.85, 0.95, 1.3];

export const SIM_OPEN_HOUR = 5;
export const SIM_CLOSE_HOUR = 22;
export const SIM_TICK_MINUTES = 30;

/** Simulated queue length at a moment, or null when the (fictional) temple is closed. */
export function simulatedQueue(templeId: string, at: Date, peakQueue = 600): number | null {
  const { weekday, hour } = istWeekdayHour(at);
  if (hour < SIM_OPEN_HOUR || hour >= SIM_CLOSE_HOUR) return null;
  const base = HOUR_CURVE[hour]! * WEEKDAY_FACTOR[weekday]!;
  const scale = 0.7 + 0.6 * hash01(templeId); // each demo temple has its own size
  const noise = 0.8 + 0.4 * hash01(`${templeId}|${Math.floor(at.getTime() / 60_000)}`);
  return Math.max(0, Math.round(peakQueue * scale * base * noise));
}

/** Tick times (every SIM_TICK_MINUTES, aligned) in [from, to). */
export function simulationTicks(from: Date, to: Date): Date[] {
  const step = SIM_TICK_MINUTES * 60_000;
  const out: Date[] = [];
  for (let t = Math.ceil(from.getTime() / step) * step; t < to.getTime(); t += step) out.push(new Date(t));
  return out;
}
