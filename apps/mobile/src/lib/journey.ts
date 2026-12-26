import type { TempleSummary } from "@mds/contracts";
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
export { routeCopy, validRoute } from "@mds/contracts";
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
