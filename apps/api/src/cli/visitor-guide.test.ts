import { expect, it } from "vitest";
import { TempleContentDocument } from "@mds/contracts";
import { ALL_REAL_TEMPLES } from "./more-temples.js";
import { DIRECTORY_TEMPLES } from "./directory.js";
import { addVisitorGuide } from "./visitor-guide.js";
import { visitorData } from "./visitor-data.js";
import { localHighlights } from "./visitor-highlights.js";
import { mediaFor } from "./real-temple-photos.js";

it("covers all slugs with linked transport evidence and credits, without changing booking authority", () => {
  expect(Object.keys(visitorData).sort()).toEqual(ALL_REAL_TEMPLES.map((t) => t.slug).sort());
  const media = new Set<string>();
  for (const t of ALL_REAL_TEMPLES) {
    const d = addVisitorGuide(t.slug, t.content)!;
    expect(d.links).toEqual(t.content.links ?? {});
    expect(d.visitorGuide?.transportSource).toBe("visit-transport");
    expect(addVisitorGuide(t.slug, d)).toBeUndefined();
    for (const photo of mediaFor(t.slug)) {
      expect(photo.credit.trim()).toBeTruthy();
      expect(photo.licence).toBeTruthy();
      expect(new URL(photo.sourcePageUrl).hostname).toBe("commons.wikimedia.org");
      expect(
        photo.licence === "Public domain" || !!photo.licenceUrl || photo.licence.includes("public domain"),
      ).toBe(true);
      media.add(photo.url);
    }
  }
  expect(media.size).toBe(98);
});

it("updates only the unchanged machine summaries and preserves manual schedules and images", () => {
  for (const t of DIRECTORY_TEMPLES) {
    const d = TempleContentDocument.parse(t.content);
    const original = d.texts.ta!.about;
    d.texts.hi!.about = "Revised by editor";
    d.translationStatus.ta = "REVIEWED";
    d.timings = [{ label: "Local", days: [1], opens: "10:00", closes: "11:00" }];
    d.media = mediaFor("kashi-vishwanath-temple-varanasi");
    const next = addVisitorGuide(t.slug, {
      ...d,
      provenance: { ...d.provenance, timings: d.provenance.about! },
    })!;
    expect(next.texts.hi!.about).toBe("Revised by editor");
    expect(next.texts.ta!.about).toBe(original);
    expect(next.texts.te!.about.startsWith(localHighlights[t.slug]!.te)).toBe(true);
    expect(next.timings).toEqual(d.timings);
    expect(next.media).toEqual(d.media);
  }
});
it("rejects a guide without the cited source", () => {
  const temple = DIRECTORY_TEMPLES[0]!;
  const d = addVisitorGuide(temple.slug, temple.content)!;
  expect(
    TempleContentDocument.safeParse({ ...d, sources: d.sources.filter((s) => s.key !== "visit-transport") })
      .success,
  ).toBe(false);
});
