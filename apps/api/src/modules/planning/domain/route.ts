/**
 * Trip planning rules (ADR-044). Pure and unit-tested: travel order, day assignment and calmer hours.
 *
 * Distances are straight-line (haversine). Road distance is estimated as straight-line × ROAD_FACTOR and time at
 * ROAD_KMH; both are shown to people as approximate. A visit is budgeted VISIT_HOURS (queue, darshan, walking) and
 * a day holds DAY_HOURS of visiting and travel.
 */
export const ROAD_FACTOR = 1.35;
export const ROAD_KMH = 45;
export const VISIT_HOURS = 3;
export const DAY_HOURS = 11;
/** Road time above which a leg gets a day of its own (and train/flight is suggested). */
export const LONG_LEG_HOURS = 7;

export interface Point {
  slug: string;
  lat: number;
  lng: number;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function leg(a: Point, b: Point) {
  const km = haversineKm(a, b);
  const roadKmApprox = Math.round(km * ROAD_FACTOR);
  const hoursApprox = Math.round((roadKmApprox / ROAD_KMH) * 2) / 2;
  return { km: Math.round(km * 10) / 10, roadKmApprox, hoursApprox, long: hoursApprox > LONG_LEG_HOURS };
}

/** The visiting order with the shortest total straight-line path (all orders tried: at most 5! = 120). */
export function bestOrder<T extends Point>(points: T[]): T[] {
  if (points.length <= 2) return [...points];
  let best: { order: T[]; km: number } | null = null;
  for (const order of permutations(points)) {
    let km = 0;
    for (let i = 1; i < order.length; i++) km += haversineKm(order[i - 1]!, order[i]!);
    // Strictly shorter only, so ties keep the order the person gave.
    if (!best || km < best.km - 1e-9) best = { order, km };
  }
  return best!.order;
}

function* permutations<T>(items: T[]): Generator<T[]> {
  if (items.length <= 1) {
    yield [...items];
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) yield [items[i]!, ...p];
  }
}

export function addDaysIso(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export interface Placed<T> {
  point: T;
  dayIndex: number;
  /** Same-day travel from the previous stop, or null. */
  travel: (ReturnType<typeof leg> & { fromSlug: string }) | null;
  /** Visit was moved to a later day because the temple is closed on the first possible day. */
  movedForClosure: boolean;
}

export interface Schedule<T> {
  placed: Placed<T>[];
  /** Days (by index) spent on a long leg, with the leg. */
  travelDays: Map<number, ReturnType<typeof leg> & { fromSlug: string }>;
  daysNeeded: number;
}

/**
 * Puts the ordered stops on days. A stop joins the current day when the travel and the visit still fit;
 * otherwise it starts the next day. A long leg takes a day of its own. A temple that is closed on the chosen
 * day (known timings without that weekday) moves to the next open day, up to a week later.
 */
export function schedule<T extends Point>(
  ordered: T[],
  from: string,
  isOpen: (p: T, date: string) => boolean,
  dayHours = DAY_HOURS,
  visitHours = VISIT_HOURS,
): Schedule<T> {
  const placed: Placed<T>[] = [];
  const travelDays = new Map<number, ReturnType<typeof leg> & { fromSlug: string }>();
  let day = 0;
  let used = 0;
  let prev: T | null = null;
  for (const p of ordered) {
    let travel: Placed<T>["travel"] = null;
    if (prev) {
      const l = { ...leg(prev, p), fromSlug: prev.slug };
      if (l.long) {
        // The long leg gets a day of its own; the visit is the day after.
        day += used > 0 ? 1 : 0;
        travelDays.set(day, l);
        day += 1;
        used = 0;
      } else if (used + l.hoursApprox + visitHours <= dayHours) {
        travel = l;
        used += l.hoursApprox;
      } else {
        day += 1;
        used = 0;
        // Travel first thing on the new day.
        travel = l;
        used += l.hoursApprox;
      }
    }
    let moved = false;
    for (let tries = 0; tries < 7 && !isOpen(p, addDaysIso(from, day)); tries++) {
      day += 1;
      used = travel ? travel.hoursApprox : 0;
      moved = true;
    }
    placed.push({ point: p, dayIndex: day, travel, movedForClosure: moved });
    used += visitHours;
    prev = p;
  }
  return { placed, travelDays, daysNeeded: day + 1 };
}

/**
 * The (up to) three calmest hours from hourly waits, keeping only hours when the temple is open (if the opening
 * hours are known). Ties go to the earlier hour.
 */
export function calmestHours<C extends { hour: number; p50: number }>(
  cells: C[],
  open: { opens: string; closes: string }[] | null,
  n = 3,
): C[] {
  const inside = (h: number) =>
    !open || open.length === 0 || open.some((o) => toMin(o.opens) <= h * 60 && h * 60 < toMin(o.closes));
  return cells
    .filter((c) => inside(c.hour))
    .sort((a, b) => a.p50 - b.p50 || a.hour - b.hour)
    .slice(0, n);
}

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
}
