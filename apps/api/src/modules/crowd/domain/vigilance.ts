/**
 * Vigilance of a crowd zone (R3, ADR-042). Pure function.
 */
import {
  type CrowdLevel,
  higherVigilance,
  type Vigilance,
  VIGILANCE_FOR_LEVEL,
  vigilanceForWait,
} from "@mds/contracts";

export interface ZoneReading {
  level: { value: CrowdLevel; stale: boolean } | null;
  wait: { value: { min: number; max: number }; stale: boolean } | null;
}

/**
 * The higher of the warning colour of the crowd level and that of the waiting time (middle of the range),
 * using only fresh values. Null when nothing fresh is known: an old reading never raises or lowers a warning.
 */
export function zoneVigilance(
  z: ZoneReading,
  t: { yellow: number; orange: number; red: number },
): Vigilance | null {
  let v: Vigilance | null = null;
  if (z.level && !z.level.stale) v = VIGILANCE_FOR_LEVEL[z.level.value];
  if (z.wait && !z.wait.stale) {
    const w = vigilanceForWait((z.wait.value.min + z.wait.value.max) / 2, t);
    v = v ? higherVigilance(v, w) : w;
  }
  return v;
}
