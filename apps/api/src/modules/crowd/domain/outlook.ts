import {
  type CrowdLevel,
  type CrowdOutlook,
  type DataClass,
  type FestivalRef,
  OUTLOOK_RANK,
  type OutlookAdvice,
  type OutlookDay,
  type OutlookHour,
  type OutlookLevel,
  type OutlookNow,
  type OutlookSource,
  type OutlookWindow,
  outlookLevelForWait,
  type TimingRow,
} from "@mds/contracts";

/**
 * Crowd outlook (ADR-051): pure rules, no I/O, so source selection, freshness, thresholds, closures and
 * visiting windows are unit-tested. All times are the temple's (IST); callers pass IST dates and hours.
 */

export type Thresholds = { moderate: number; high: number; veryHigh: number };

/** A recent snapshot for one zone (gateId null = whole temple), as stored. */
export interface SnapshotIn {
  gateId: string | null;
  zoneName: string | null;
  asOf: Date;
  level: CrowdLevel | null;
  levelClass: DataClass | null;
  waitMin: number | null;
  waitMax: number | null;
  waitClass: DataClass | null;
  /** Kinds of the sources behind it (STAFF_MANUAL, COUNTER_DEVICE, CHECKIN_SYSTEM, SIMULATOR…). */
  sourceTypes: string[];
}

/** An hourly expectation (forecast row or pattern cell). */
export interface ExpectedIn {
  date: string;
  hour: number;
  p50: number;
  /** The range that came with it: the forecast's 80 % range, or the pattern's typical-to-busy (p50–p90). */
  lo: number;
  hi: number;
  dataClass: DataClass;
  festival: FestivalRef | null;
}

/** Hourly summary of today's reports, for the hours already past. */
export interface ActualIn {
  hour: number;
  wait: number | null;
  level: CrowdLevel | null;
  dataClass: DataClass;
}

export interface OutlookInput {
  now: Date;
  today: string;
  hourNow: number;
  minuteNow: number;
  /** The temple's published timings; empty when not published. */
  timings: TimingRow[];
  snapshots: SnapshotIn[];
  freshnessMinutes: number;
  thresholds: Thresholds;
  /** Forecast rows from today on (FORECAST or SIMULATED). */
  forecast: ExpectedIn[];
  forecastUpdatedAt: Date | null;
  forecastStale: boolean;
  /** Weekday × hour pattern (HISTORICAL or SIMULATED), used when there is no forecast for a day. */
  pattern: { weekday: number; hour: number; p50: number; p90: number }[];
  patternClass: DataClass | null;
  patternUpdatedAt: Date | null;
  patternWeeks: number | null;
  actualToday: ActualIn[];
  festivalsByDate: Map<string, FestivalRef>;
  demo: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (h: number) => `${pad(h % 24)}:00`;
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Hours of a day the temple is open: an hour counts when any part of it is inside a session. */
export function openHours(timings: TimingRow[], weekday: number): Set<number> | null {
  if (timings.length === 0) return null;
  const hours = new Set<number>();
  for (const row of timings) {
    if (!row.days.includes(weekday)) continue;
    const from = minutesOf(row.opens);
    const to = minutesOf(row.closes);
    for (let h = 0; h < 24; h++) if (h * 60 < to && (h + 1) * 60 > from) hours.add(h);
  }
  return hours;
}

/** Open right now, and the next opening time today if not. Null when timings are not published. */
export function openState(
  timings: TimingRow[],
  weekday: number,
  minuteOfDay: number,
): { open: boolean; opensAt: string | null } | null {
  if (timings.length === 0) return null;
  const rows = timings.filter((r) => r.days.includes(weekday));
  if (rows.some((r) => minuteOfDay >= minutesOf(r.opens) && minuteOfDay < minutesOf(r.closes))) {
    return { open: true, opensAt: null };
  }
  const next = rows
    .map((r) => r.opens)
    .filter((o) => minutesOf(o) > minuteOfDay)
    .sort()[0];
  return { open: false, opensAt: next ?? null };
}

/** Which kind of source a snapshot came from, from its data class and source types. */
export function sourceOf(dataClass: DataClass | null, sourceTypes: string[]): OutlookSource {
  if (dataClass === "SIMULATED" || sourceTypes.includes("SIMULATOR")) return "SIMULATED";
  if (dataClass === "ESTIMATED") return "ESTIMATED";
  if (sourceTypes.includes("COUNTER_DEVICE") || sourceTypes.includes("CHECKIN_SYSTEM")) {
    return sourceTypes.includes("STAFF_MANUAL") ? "STAFF_REPORTED" : "OBSERVED";
  }
  return "STAFF_REPORTED";
}

/** The more crowded of the reported level and the level the wait implies: a short queue never hides a long wait. */
function snapshotLevel(s: SnapshotIn, t: Thresholds): OutlookLevel {
  const fromWait =
    s.waitMin !== null && s.waitMax !== null ? outlookLevelForWait((s.waitMin + s.waitMax) / 2, t) : null;
  return higher(s.level, fromWait) ?? "UNKNOWN";
}

function higher(a: OutlookLevel | null, b: OutlookLevel | null): OutlookLevel | null {
  if (!a) return b;
  if (!b) return a;
  return OUTLOOK_RANK[a] >= OUTLOOK_RANK[b] ? a : b;
}

/**
 * The reading for "now": the freshest report for the whole temple; else the most crowded fresh gate (the
 * cautious choice); else what is expected this hour, labelled as such; else an old report, marked stale.
 */
export function selectNow(input: OutlookInput, expectedNow: ExpectedIn | null): OutlookNow {
  const ageOf = (s: SnapshotIn) => Math.max(0, Math.floor((input.now.getTime() - s.asOf.getTime()) / 60_000));
  const usable = input.snapshots.filter(
    (s) => s.asOf <= input.now && snapshotLevel(s, input.thresholds) !== "UNKNOWN",
  );
  const fresh = usable.filter((s) => ageOf(s) <= input.freshnessMinutes);
  const whole = fresh.find((s) => s.gateId === null);
  const pick =
    whole ??
    [...fresh].sort(
      (a, b) =>
        OUTLOOK_RANK[snapshotLevel(b, input.thresholds)] - OUTLOOK_RANK[snapshotLevel(a, input.thresholds)] ||
        b.asOf.getTime() - a.asOf.getTime(),
    )[0];
  const fromSnapshot = (s: SnapshotIn, freshness: "FRESH" | "STALE"): OutlookNow => {
    const cls = s.levelClass ?? s.waitClass;
    return {
      level: snapshotLevel(s, input.thresholds),
      wait: s.waitMin !== null && s.waitMax !== null ? { min: s.waitMin, max: s.waitMax } : null,
      source: sourceOf(cls, s.sourceTypes),
      dataClass: cls,
      asOf: s.asOf.toISOString(),
      ageMinutes: ageOf(s),
      freshness,
      zone: s.gateId ? s.zoneName : null,
    };
  };
  if (pick) return fromSnapshot(pick, "FRESH");
  if (expectedNow) {
    return {
      level: outlookLevelForWait(expectedNow.p50, input.thresholds),
      // The expectation's own range (rounded to 5 minutes), never a made-up one.
      wait: roundRange(expectedNow.lo, expectedNow.hi),
      source:
        expectedNow.dataClass === "SIMULATED"
          ? "SIMULATED"
          : expectedNow.dataClass === "HISTORICAL"
            ? "HISTORICAL"
            : "FORECAST",
      dataClass: expectedNow.dataClass,
      asOf: null,
      ageMinutes: null,
      freshness: "NONE",
      zone: null,
    };
  }
  const old = [...usable].sort((a, b) => b.asOf.getTime() - a.asOf.getTime())[0];
  if (old) return fromSnapshot(old, "STALE");
  return {
    level: "UNKNOWN",
    wait: null,
    source: "UNAVAILABLE",
    dataClass: null,
    asOf: null,
    ageMinutes: null,
    freshness: "NONE",
    zone: null,
  };
}

/** A range in 5-minute steps, e.g. 12.4–31 → 10–35. */
export function roundRange(lo: number, hi: number): { min: number; max: number } {
  const min = Math.max(0, Math.floor(Math.min(lo, hi) / 5) * 5);
  const max = Math.max(min + 5, Math.ceil(Math.max(lo, hi) / 5) * 5);
  return { min, max };
}

/** Expected value for a date and hour: the forecast if it covers the day, else the weekday pattern. */
function expectedFor(input: OutlookInput, date: string): Map<number, ExpectedIn> {
  const out = new Map<number, ExpectedIn>();
  for (const f of input.forecast) if (f.date === date) out.set(f.hour, f);
  if (out.size > 0 || !input.patternClass) return out;
  const wd = weekdayOf(date);
  for (const c of input.pattern) {
    if (c.weekday === wd) {
      out.set(c.hour, {
        date,
        hour: c.hour,
        p50: c.p50,
        lo: c.p50,
        hi: c.p90,
        dataClass: input.patternClass,
        festival: null,
      });
    }
  }
  return out;
}

/**
 * The calmest window of one or two hours among the given candidate hours: lowest level first, then the
 * lowest wait, then the earliest. Two adjacent hours are joined when both share that lowest level.
 */
export function calmestWindow(
  date: string,
  hours: { hour: number; level: OutlookLevel; waitMinutes: number | null }[],
): OutlookWindow | null {
  const known = hours.filter((h) => h.level !== "UNKNOWN" && h.waitMinutes !== null);
  if (known.length === 0) return null;
  const best = [...known].sort(
    (a, b) =>
      OUTLOOK_RANK[a.level] - OUTLOOK_RANK[b.level] || a.waitMinutes! - b.waitMinutes! || a.hour - b.hour,
  )[0]!;
  const next = known.find((h) => h.hour === best.hour + 1 && h.level === best.level);
  const prev = known.find((h) => h.hour === best.hour - 1 && h.level === best.level);
  const start = !next && prev ? prev.hour : best.hour;
  const end = (next || prev ? start + 2 : start + 1) % 24;
  return { date, from: hhmm(start), to: end === 0 ? "24:00" : hhmm(end), level: best.level };
}

export function buildOutlook(input: OutlookInput): CrowdOutlook {
  const t = input.thresholds;
  const wdToday = weekdayOf(input.today);
  const openToday = openHours(input.timings, wdToday);
  const state = openState(input.timings, wdToday, input.hourNow * 60 + input.minuteNow);
  const expToday = expectedFor(input, input.today);

  const now = selectNow(input, expToday.get(input.hourNow) ?? null);

  // Today's hours: actual reports for past hours (and the fresh reading for this hour), expectations
  // otherwise; only hours the temple is open.
  const actual = new Map(input.actualToday.map((a) => [a.hour, a]));
  const hourSet = new Set<number>(openToday ?? [...expToday.keys(), ...actual.keys()]);
  const today: OutlookHour[] = [...hourSet]
    .sort((a, b) => a - b)
    .map((hour) => {
      const past = hour < input.hourNow;
      if (hour === input.hourNow && now.freshness === "FRESH" && now.level !== "UNKNOWN") {
        return {
          hour,
          level: now.level,
          waitMinutes: now.wait ? Math.round((now.wait.min + now.wait.max) / 2) : null,
          kind: "ACTUAL",
          dataClass: now.dataClass,
          past: false,
        };
      }
      const a = past ? actual.get(hour) : undefined;
      if (a && (a.level || a.wait !== null)) {
        return {
          hour,
          level: higher(a.level, a.wait !== null ? outlookLevelForWait(a.wait, t) : null)!,
          waitMinutes: a.wait,
          kind: "ACTUAL",
          dataClass: a.dataClass,
          past,
        };
      }
      const e = expToday.get(hour);
      return {
        hour,
        level: e ? outlookLevelForWait(e.p50, t) : "UNKNOWN",
        waitMinutes: e ? Math.round(e.p50) : null,
        kind: "EXPECTED",
        dataClass: e?.dataClass ?? null,
        past,
      };
    });

  // Seven days: the busiest expected open hour decides the day's level.
  const days: OutlookDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDaysIso(input.today, i);
    const wd = weekdayOf(date);
    const open = openHours(input.timings, wd);
    const closed = open !== null && open.size === 0;
    const exp = closed
      ? []
      : [...expectedFor(input, date).values()]
          .filter((e) => !open || open.has(e.hour))
          .sort((a, b) => a.hour - b.hour);
    const peak = [...exp].sort((a, b) => b.p50 - a.p50 || a.hour - b.hour)[0];
    const calm = [...exp].sort((a, b) => a.p50 - b.p50 || a.hour - b.hour)[0];
    days.push({
      date,
      weekday: wd,
      level: peak ? outlookLevelForWait(peak.p50, t) : "UNKNOWN",
      closed,
      peakHour: peak?.hour ?? null,
      calmHour: calm?.hour ?? null,
      festival: input.festivalsByDate.get(date) ?? exp.find((e) => e.festival)?.festival ?? null,
      dataClass: peak?.dataClass ?? null,
      hours:
        i === 0
          ? []
          : exp.map((e) => ({
              hour: e.hour,
              level: outlookLevelForWait(e.p50, t),
              waitMinutes: Math.round(e.p50),
              kind: "EXPECTED" as const,
              dataClass: e.dataClass,
              past: false,
            })),
    });
  }
  days[0]!.hours = today;

  // Best window: still ahead today; late in the day (nothing left), tomorrow's.
  const ahead = today.filter((h) => h.hour >= input.hourNow && h.kind === "EXPECTED");
  let bestWindow = calmestWindow(input.today, ahead);
  if (!bestWindow) {
    const tomorrow = addDaysIso(input.today, 1);
    const openT = openHours(input.timings, weekdayOf(tomorrow));
    const expT = [...expectedFor(input, tomorrow).values()]
      .filter((e) => !openT || openT.has(e.hour))
      .map((e) => ({ hour: e.hour, level: outlookLevelForWait(e.p50, t), waitMinutes: e.p50 }));
    bestWindow = calmestWindow(tomorrow, expT);
  }

  const advice = adviceFor(now.level, state, openToday, bestWindow, input.today, input.hourNow);
  const forecastToday = input.forecast.some((f) => f.date === input.today);
  const basisKind = input.forecast.length > 0 ? "FORECAST" : input.patternClass ? "PATTERN" : "NONE";
  return {
    timezone: "Asia/Kolkata",
    date: input.today,
    hourNow: input.hourNow,
    openNow: state ? state.open : null,
    opensAt: state && !state.open ? state.opensAt : null,
    now,
    advice,
    bestWindow,
    today,
    days,
    festivalToday: input.festivalsByDate.get(input.today) ?? null,
    basis: {
      kind: basisKind,
      dataClass:
        basisKind === "FORECAST"
          ? input.forecast.some((f) => f.dataClass === "SIMULATED")
            ? "SIMULATED"
            : "FORECAST"
          : basisKind === "PATTERN"
            ? input.patternClass
            : null,
      updatedAt:
        basisKind === "FORECAST"
          ? (input.forecastUpdatedAt?.toISOString() ?? null)
          : (input.patternUpdatedAt?.toISOString() ?? null),
      weeks: basisKind === "PATTERN" || !forecastToday ? input.patternWeeks : null,
      stale: basisKind === "FORECAST" ? input.forecastStale : false,
    },
    thresholds: t,
    freshnessMinutes: input.freshnessMinutes,
    demo: input.demo,
    generatedAt: input.now.toISOString(),
  };
}

export function adviceFor(
  level: OutlookLevel,
  state: { open: boolean; opensAt: string | null } | null,
  openToday: Set<number> | null,
  best: OutlookWindow | null,
  today: string,
  hourNow: number,
): OutlookAdvice {
  if (openToday && openToday.size === 0) return "CLOSED_TODAY";
  if (state && !state.open) return state.opensAt ? "CLOSED_NOW" : "CLOSED_TODAY";
  const calmerLater =
    best !== null &&
    best.date === today &&
    Number(best.from.slice(0, 2)) > hourNow &&
    OUTLOOK_RANK[best.level] < OUTLOOK_RANK[level];
  switch (level) {
    case "LOW":
      return "GOOD_TIME";
    case "MODERATE":
      return calmerLater ? "GO_LATER" : "EXPECT_WAIT";
    case "HIGH":
    case "VERY_HIGH":
      return calmerLater ? "GO_LATER" : "LONG_WAIT";
    default:
      return "UNKNOWN";
  }
}
