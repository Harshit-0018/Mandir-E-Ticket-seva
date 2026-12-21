import type { TempleSummary, TripPlan } from "@mds/contracts";
export function greeting(hour: number) {
  return hour < 5
    ? "account.greetingPlain"
    : hour < 12
      ? "journey.morning"
      : hour < 17
        ? "journey.afternoon"
        : hour < 22
          ? "journey.evening"
          : "account.greetingPlain";
}
export function viewed(previous: string[], slug: string) {
  return [slug, ...previous.filter((s) => s !== slug)].slice(0, 3);
}
export function summary({ slug, name, city, shortDescription, bookingMode }: TempleSummary) {
  return { slug, name, city, description: shortDescription, demo: bookingMode === "DEMO" };
}
export function routeCopy(plan: Pick<TripPlan, "days">, at: number) {
  return {
    at,
    days: plan.days.map(({ date, stops }) => ({
      date,
      places: stops.map(({ temple, visit }) => ({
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
        Array.isArray(day.places) &&
        day.places.every(
          (p) =>
            p &&
            typeof p.name === "string" &&
            typeof p.city === "string" &&
            typeof p.demo === "boolean" &&
            (p.arrival === null || (typeof p.arrival === "string" && /^\d{2}:\d{2}$/.test(p.arrival))),
        ),
    )
    ? value
    : null;
}
export function validSummary(p: ReturnType<typeof summary>) {
  return (
    p &&
    typeof p.name === "string" &&
    typeof p.city === "string" &&
    typeof p.slug === "string" &&
    typeof p.description === "string" &&
    typeof p.demo === "boolean"
  );
}
