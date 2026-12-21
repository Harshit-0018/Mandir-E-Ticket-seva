import type { TempleSummary } from "@mds/contracts";

type Choice = Pick<TempleSummary, "name" | "slug" | "city" | "deities">;
export function templeChoices<T extends Choice>(
  rows: T[],
  saved: string[],
  term: string,
  aliases: (x: T) => string[] = () => [],
) {
  const query = term.trim().toLowerCase();
  const pins = new Set(saved);
  return rows
    .filter(
      (x) =>
        !query ||
        [x.name, x.city, x.slug, ...(x.deities ?? []), ...aliases(x)].some((v) =>
          v.toLowerCase().includes(query),
        ),
    )
    .sort((a, b) => Number(pins.has(b.slug)) - Number(pins.has(a.slug)));
}

// Sources are optional. Never dispatch arbitrary app schemes from chat content.
export function sourceLink(value: string | null): string | null {
  if (!value || !/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
