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
    days: plan.days.map(({ date, stops }) => ({
      date,
      places: stops.map(({ temple, visit }) => ({
        ...(temple.slug ? { slug: temple.slug } : {}),
        name: temple.name,
        city: temple.city,
        demo: temple.bookingMode === "DEMO",
        arrival: visit?.arrive ?? null,
      })),
    })),
  };
}
export function validRoute(value: ReturnType<typeof routeCopy> | null) {
  return value &&
    Number.isFinite(value.at) &&
    Number.isFinite(new Date(value.at).getTime()) &&
    Array.isArray(value.days) &&
    value.days.length > 0 &&
    value.days.every(
      (day) =>
        day &&
        typeof day.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
        Number.isFinite(Date.parse(day.date)) &&
        new Date(day.date).toISOString().startsWith(day.date) &&
        Array.isArray(day.places) &&
        day.places.every(
          (p) =>
            p &&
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

export type YatraRoute = ReturnType<typeof routeCopy>;
/** Calendar days in India. A saved itinerary never proves admission. */
export function yatraDay(date: string, now: number) {
  const today = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  return date === today ? "yatra.today" : date < today ? "yatra.past" : "yatra.upcoming";
}
