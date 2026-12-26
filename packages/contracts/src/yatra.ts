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

const tasks = ["hours", "rules", "pass", "phone", "travel", "festival", "group", "revise", "rest"] as const;
export type PrepTask = (typeof tasks)[number];
export type YatraRoute = ReturnType<typeof routeCopy> & { checked?: PrepTask[] };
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
  if (places.length) list.push("hours", "rules", "pass");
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
