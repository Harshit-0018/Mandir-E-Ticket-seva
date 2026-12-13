import type { TimingRow } from "@mds/contracts";

const IST_MS = 5.5 * 3600 * 1000;

export type OpeningState =
  { open: true; closes: string } | { open: false; opens: string; inDays: number; day: number } | null;

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Whether the temple is open right now (Indian time) from its published timings, and when it closes or
 * next opens. Null when no timings are published.
 */
export function openingState(rows: readonly TimingRow[], now = Date.now()): OpeningState {
  if (rows.length === 0) return null;
  const ist = new Date(now + IST_MS);
  const day = ist.getUTCDay();
  const nowMin = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const openNow = rows.filter(
    (r) => r.days.includes(day) && minutes(r.opens) <= nowMin && nowMin < minutes(r.closes),
  );
  if (openNow.length > 0) {
    // Back-to-back sessions count as one: follow closing times into the next row that opens then.
    let closes = Math.max(...openNow.map((r) => minutes(r.closes)));
    for (let changed = true; changed;) {
      changed = false;
      for (const r of rows)
        if (r.days.includes(day) && minutes(r.opens) <= closes && minutes(r.closes) > closes) {
          closes = minutes(r.closes);
          changed = true;
        }
    }
    const hh = String(Math.floor(closes / 60)).padStart(2, "0");
    const mm = String(closes % 60).padStart(2, "0");
    return { open: true, closes: `${hh}:${mm}` };
  }
  for (let inDays = 0; inDays < 8; inDays++) {
    const d = (day + inDays) % 7;
    const starts = rows
      .filter((r) => r.days.includes(d) && (inDays > 0 || minutes(r.opens) > nowMin))
      .map((r) => r.opens)
      .sort();
    if (starts[0]) return { open: false, opens: starts[0], inDays, day: d };
  }
  return null;
}
