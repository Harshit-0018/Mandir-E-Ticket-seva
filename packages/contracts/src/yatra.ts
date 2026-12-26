import type { Booking } from "./booking.js";
import type { TripPlan } from "./planning.js";
/** Pick the earliest active or future booking in schedule order, irrespective of API order. */
export function nextVisit<
  T extends Pick<Booking, "status" | "admitted" | "pax"> & {
    slot: Pick<Booking["slot"], "startsAt" | "endsAt">;
  },
>(items: readonly T[], now: number) {
  return (
    items
      .filter((b) => b.status === "CONFIRMED" && b.admitted < b.pax && Date.parse(b.slot.endsAt) > now)
      .sort((a, b) => Date.parse(a.slot.startsAt) - Date.parse(b.slot.startsAt))[0] ?? null
  );
}

export function routeCopy(plan: Pick<TripPlan, "days">, at: number) {
  return {
    at,
    days: plan.days.map(({ date, stops, beyondRequested }) => ({
      ...(beyondRequested ? { extra: true as const } : {}),
      date,
      places: stops.map(({ temple, visit, festivals, timingsKnown }) => ({
        ...(visit?.depart ? { depart: visit.depart } : {}),
        ...(visit?.leaveBy ? { until: visit.leaveBy } : {}),
        ...(visit?.basis === "NO_FIT" ? { noFit: true as const } : {}),
        ...(!timingsKnown ? { unverified: true as const } : {}),
        ...(visit?.groupTooLarge ? { groupLimit: true as const } : {}),
        ...(festivals.length ? { festival: true as const } : {}),
        ...(visit?.restMinutes === 30 ? { rest: true as const } : {}),
        ...(visit?.accessibility?.trim() ? { access: visit.accessibility.trim() } : {}),
        ...(temple.slug ? { slug: temple.slug } : {}),
        name: temple.name,
        city: temple.city,
        demo: temple.bookingMode === "DEMO",
        arrival: visit?.arrive ?? null,
      })),
    })),
  };
}
export function validRoute(value: YatraRoute | null) {
  return value &&
    (value.party === undefined || (Number.isInteger(value.party) && value.party >= 1 && value.party <= 20)) &&
    (value.family === undefined || typeof value.family === "boolean") &&
    (value.comfort === undefined || typeof value.comfort === "boolean") &&
    Number.isFinite(value.at) &&
    Number.isFinite(new Date(value.at).getTime()) &&
    (value.checked === undefined ||
      (Array.isArray(value.checked) && value.checked.every((k) => tasks.includes(k)))) &&
    Array.isArray(value.days) &&
    value.days.length > 0 &&
    value.days.every(
      (day) =>
        day &&
        typeof day.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
        Number.isFinite(Date.parse(day.date)) &&
        new Date(day.date).toISOString().startsWith(day.date) &&
        (day.extra === undefined || day.extra === true) &&
        Array.isArray(day.places) &&
        day.places.every(
          (p) =>
            p &&
            (p.access === undefined || typeof p.access === "string") &&
            [p.noFit, p.unverified, p.groupLimit, p.festival, p.rest].every(
              (flag) => flag === undefined || flag === true,
            ) &&
            [p.depart, p.until].every(
              (time) =>
                time === undefined || (typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)),
            ) &&
            (p.slug === undefined || (typeof p.slug === "string" && /^[a-z0-9-]{1,120}$/.test(p.slug))) &&
            typeof p.name === "string" &&
            typeof p.city === "string" &&
            typeof p.demo === "boolean" &&
            (p.arrival === null ||
              (typeof p.arrival === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.arrival))),
        ),
    )
    ? value
    : null;
}

const tasks = [
  "meet",
  "passes",
  "access",
  "seating",
  "hours",
  "rules",
  "pass",
  "phone",
  "travel",
  "festival",
  "group",
  "revise",
  "rest",
] as const;
export type PrepTask = (typeof tasks)[number];
export type YatraRoute = ReturnType<typeof routeCopy> & {
  checked?: PrepTask[];
  party?: number;
  family?: boolean;
  comfort?: boolean;
};
/** Calendar days in India. A saved itinerary never proves admission. */
export function yatraDay(date: string, now: number) {
  const today = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  return date === today ? "yatra.today" : date < today ? "yatra.past" : "yatra.upcoming";
}

type Stop = YatraRoute["days"][number]["places"][number];
/** Keep the checklist stable at midnight. Only the itinerary focus advances. */
export function preparation(route: YatraRoute) {
  const places = route.days.flatMap((d) => d.places);
  const list: PrepTask[] = [];
  if (route.days.some((d) => d.extra) || places.some((p) => p.noFit)) list.push("revise");
  if (places.some((p) => p.groupLimit)) list.push("group");
  if (places.some((p) => p.festival)) list.push("festival");
  if (route.family) list.push("meet", "passes");
  if (route.comfort) list.push("access", "seating");
  if (places.length) list.push("hours", "rules");
  if (places.length && !route.family) list.push("pass");
  if (route.days.length > 1 || places.length > 1 || !places.length) list.push("travel");
  if (places.some((p) => p.rest)) list.push("rest");
  list.push("phone");
  const selected = list.filter((k) => route.checked?.includes(k));
  return { list, selected };
}
export function toggleTask(route: YatraRoute, task: PrepTask): YatraRoute {
  const { list, selected } = preparation(route);
  if (!list.includes(task)) return route;
  return {
    ...route,
    checked: selected.includes(task) ? selected.filter((k) => k !== task) : [...selected, task],
  };
}
/** Select by the saved IST schedule only. Never infer that a visit took place. */
export function itineraryFocus(route: YatraRoute, now: number) {
  const clock = new Date(now + 330 * 60000).toISOString().slice(11, 16);
  for (const day of route.days) {
    const phase = yatraDay(day.date, now);
    if (phase === "yatra.past") continue;
    if (!day.places.length) return { day, place: null };
    for (const place of day.places) {
      if (
        phase === "yatra.today" &&
        place.arrival &&
        (place.until ? place.until <= clock : place.arrival < clock)
      )
        continue;
      return { day, place };
    }
  }
  return null;
}
export function stopNotes(p: Stop) {
  const notes: (
    "trip.smart.noFit" | "trip.smart.group" | "yatra.confirm" | "yatra.festival" | "trip.smart.rest"
  )[] = [];
  if (p.noFit) notes.push("trip.smart.noFit");
  else if (p.unverified || !p.arrival) notes.push("yatra.confirm");
  if (p.groupLimit) notes.push("trip.smart.group");
  if (p.festival) notes.push("yatra.festival");
  if (p.rest && p.arrival) notes.push("trip.smart.rest");
  return notes;
}

export const assistanceOptions = ["family", "comfort"] as const;
export type Assistance = (typeof assistanceOptions)[number];
export function toggleAssistance(route: YatraRoute, option: Assistance): YatraRoute {
  const next = { ...route, [option]: !route[option] };
  return { ...next, checked: preparation(next).selected };
}
/** Prefill the existing planner. The user chooses dates and reviews the result before replacing a route. */
export function comfortPlan(route: YatraRoute) {
  const stops = route.days.flatMap((day) => day.places);
  const slugs = stops.map((p) => p.slug);
  if (!slugs.length || slugs.some((s) => !s)) return null;
  return {
    temples: [...new Set(slugs)].join(","),
    pace: "relaxed",
    ...(route.party ? { party: String(route.party) } : {}),
  };
}
export function saveYatra(previous: YatraRoute | null, next: YatraRoute): YatraRoute {
  if (!previous) return next;
  const ids = (route: YatraRoute) => route.days.flatMap((day) => day.places.map((p) => p.slug));
  const before = ids(previous),
    after = ids(next);
  const same = JSON.stringify(previous.days) === JSON.stringify(next.days) && previous.party === next.party;
  if (!same && (!after.length || after.some((s) => !s) || JSON.stringify(before) !== JSON.stringify(after)))
    return next;
  return {
    ...next,
    family: previous.family ?? false,
    comfort: previous.comfort ?? false,
    ...(same && previous.checked ? { checked: previous.checked } : {}),
  };
}
