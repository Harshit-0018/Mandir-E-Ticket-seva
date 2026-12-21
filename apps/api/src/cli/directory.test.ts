import { expect, it } from "vitest";
import { directoryUpdate, DIRECTORY_TEMPLES } from "./directory.js";
import { ALL_REAL_TEMPLES } from "./more-temples.js";
import { validateForPublication } from "../modules/catalog/domain/content-rules.js";

it("keeps 100 distinct, sourced listings with no native bookings", () => {
  expect(new Set(ALL_REAL_TEMPLES.map((t) => t.slug)).size).toBe(100);
  expect(
    new Set(ALL_REAL_TEMPLES.map((t) => [t.content.location.lat, t.content.location.lng].join())).size,
  ).toBe(100);
  for (const t of ALL_REAL_TEMPLES) {
    const revised = directoryUpdate(t.slug, t.content);
    expect(Boolean(revised)).toBe(!DIRECTORY_TEMPLES.includes(t));
    const doc = revised ?? t.content;
    expect(validateForPublication(doc, t.bookingMode).ok, t.slug).toBe(true);
    expect(directoryUpdate(t.slug, doc)).toBeUndefined();
    if (revised) {
      expect(revised.texts.en).toEqual(t.content.texts.en);
      expect(revised.links).toEqual(t.content.links ?? {});
    } else {
      expect(t.bookingMode).toBe("INFO_ONLY");
      expect(Object.keys(doc.texts).sort()).toEqual(["en", "hi", "ta", "te"]);
      expect(doc.sources.every((s) => s.url?.startsWith("https://"))).toBe(true);
    }
  }
});
it("preserves local edits and adds only missing sections", () => {
  const temple = ALL_REAL_TEMPLES.find((t) => t.slug === "omkareshwar-jyotirlinga")!;
  const updated = directoryUpdate(temple.slug, temple.content)!;
  expect(updated.timings).toHaveLength(4);
  expect(updated.facilities[0]?.type).toBe("wheelchair_access");
  const edited = {
    ...temple.content,
    timings: updated.timings.slice(0, 1),
    facilities: [{ type: "parking" as const, available: false }],
    provenance: updated.provenance,
    sources: updated.sources.filter((s) => s.key !== "directory-guide"),
  };
  const next = directoryUpdate(temple.slug, edited)!;
  expect(next.timings).toEqual(edited.timings);
  expect(next.facilities).toEqual(edited.facilities);
});
