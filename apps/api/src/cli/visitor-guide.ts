import { TempleContentDocument, type TempleContentInput } from "@mds/contracts";
import { isDeepStrictEqual } from "node:util";
import { visitorData } from "./visitor-data.js";
import { mediaFor } from "./real-temple-photos.js";
import { DIRECTORY_TEMPLES } from "./directory.js";
import { localHighlights } from "./visitor-highlights.js";

const checked = "2026-12-22";
const sourceRef = (sourceKey: string) => ({ sourceKey, verifiedAt: checked });

// Enrich an untouched section once. Never replace existing media or an editor's
// schedule, policy, translation, or facilities. Review later corrections in the console.
export function addVisitorGuide(slug: string, input: TempleContentInput) {
  const entry = visitorData[slug];
  if (!entry || input.visitorGuide || input.sources.some((s) => s.key.startsWith("visit-"))) return;
  const d = TempleContentDocument.parse(input);
  const source = (key: string, title: string, url: string) => {
    const id = "visit-" + key;
    d.sources.push({
      key: id,
      type: "PUBLICATION",
      title: title + " · " + new URL(url).hostname,
      url,
      capturedAt: checked,
    });
    return id;
  };
  const { rail, airport, transportUrl, festival, policy, aarti, hours } = entry;
  d.visitorGuide = { rail, airport, transportSource: source("transport", "Transport options", transportUrl) };
  if (festival)
    d.visitorGuide.festival = {
      name: festival.name,
      sourceKey: source("festival", "Festival reference", festival.url),
    };
  if (aarti)
    d.visitorGuide.aarti = { times: aarti.times, sourceKey: source("aarti", "Aarti schedule", aarti.url) };
  if (policy) {
    const key = source("policy", "Visitor guidance", policy.url);
    if (policy.advice) d.visitorGuide.advice = { code: policy.advice, sourceKey: key };
    if (policy.facilities && !d.facilities.length && !d.provenance.facilities) {
      d.facilities = policy.facilities.map((type) => ({ type, available: true }));
      d.provenance.facilities = sourceRef(key);
    }
  }
  if (hours && !d.timings.length && !d.timingsNote && !d.provenance.timings) {
    const clock = (s: string) => s.slice(0, 2) + ":" + s.slice(2);
    d.timings = hours.windows.split(" ").map((win) => {
      const [start, end] = win.split("-");
      if (!start || !end) throw Error("Invalid schedule for " + slug);
      return {
        days: [0, 1, 2, 3, 4, 5, 6],
        opens: clock(start),
        closes: clock(end),
        label: "Visiting hours",
      };
    });
    d.provenance.timings = sourceRef(source("hours", "Regular visiting hours", hours.url));
  }
  if (!d.media.length) d.media = mediaFor(slug);
  const previous = DIRECTORY_TEMPLES.find((t) => t.slug === slug)?.content.texts;
  const highlight = localHighlights[slug];
  if (previous && highlight) {
    for (const locale of ["hi", "ta", "te"] as const) {
      const body = d.texts[locale];
      if (body && d.translationStatus[locale] === "MACHINE" && isDeepStrictEqual(body, previous[locale])) {
        body.about = highlight[locale] + " " + body.about;
      }
    }
  }
  return TempleContentDocument.parse(d);
}
