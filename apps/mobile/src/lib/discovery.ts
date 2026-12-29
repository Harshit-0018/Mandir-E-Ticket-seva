import type { TempleSummary, Festival } from "@mds/contracts";

export function readSaved(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,120}$/.test(x)))]
    : [];
}

type Place = Pick<TempleSummary, "slug" | "city" | "stateCode" | "deities" | "bookingMode">;
export function discover<T extends Place>(places: T[], saved: string[], events: Festival[]) {
  const pins = new Set(saved);
  const favourites = places.filter((p) => pins.has(p.slug));
  const real = favourites.filter((p) => p.bookingMode !== "DEMO");
  const cities = new Set(real.map((p) => JSON.stringify([p.stateCode, p.city])));
  const deities = new Set(real.flatMap((p) => p.deities ?? []));
  const dates = new Map<string, Festival>();
  for (const event of events)
    for (const link of event.temples) {
      const prior = dates.get(link.slug);
      if (!prior || event.startsOn < prior.startsOn) dates.set(link.slug, event);
    }
  const ideas = places
    .flatMap((place) => {
      if (pins.has(place.slug) || place.bookingMode === "DEMO") return [];
      const city = cities.has(JSON.stringify([place.stateCode, place.city]));
      const deity = place.deities?.find((d) => deities.has(d));
      const festival = dates.get(place.slug);
      const score = Number(city) + Number(!!deity) + Number(!!festival);
      return score ? [{ place, city, deity, festival, score }] : [];
    })
    .sort(
      (a, b) => b.score - a.score || (a.festival?.startsOn ?? "~").localeCompare(b.festival?.startsOn ?? "~"),
    );
  return { favourites, ideas, dates };
}
