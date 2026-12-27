import { z } from "zod";
import type { TempleSummary } from "./catalog.js";
export const passportKey = "mds.passport.v1";
const Stamp = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,120}$/), date: z.iso.date() }).strict();
export type Stamp = z.infer<typeof Stamp>;
export type PassportTemple = Pick<TempleSummary, "slug" | "name" | "city" | "bookingMode">;
export function passportDay(now = Date.now()) {
  return new Date(now + 330 * 60000).toISOString().slice(0, 10);
}
export function readPassport(raw: unknown): Stamp[] {
  if (raw === null) return [];
  const entries = Stamp.array().parse(raw);
  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      const key = stampId(entry);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function stampId(entry: Stamp) {
  return entry.slug + ":" + entry.date;
}
export function addStamp(
  entries: Stamp[],
  catalogue: readonly PassportTemple[],
  slug: string,
  date: string,
  now = Date.now(),
) {
  if (!catalogue.some((t) => t.slug === slug && t.bookingMode !== "DEMO")) return "passport.pick";
  if (!Stamp.safeParse({ slug, date }).success || date > passportDay(now) || date < "0001-01-01")
    return "passport.invalid";
  if (entries.some((s) => s.slug === slug && s.date === date)) return "passport.duplicate";
  return readPassport([{ slug, date }, ...entries]);
}
export function passportSummary(entries: Stamp[]) {
  return { visits: entries.length, temples: new Set(entries.map((s) => s.slug)).size };
}
