import { TempleContentDocument } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { diffDocuments, emptyForm, fromDocument, toDocument } from "./content-model";

const complete = {
  texts: {
    en: {
      name: "Test Temple",
      shortDescription: "A short description.",
      about: "About text for the temple.",
    },
  },
  location: {
    lat: 18.5,
    lng: 73.8,
    addressLine: "1 Road",
    city: "Pune",
    district: "Pune",
    stateCode: "MH",
    pincode: "411001",
  },
  deities: ["Ganesha"],
  tags: ["city"],
  timings: [{ label: "Morning", opens: "06:00", closes: "12:00", days: [0, 1, 2, 3, 4, 5, 6] }],
  facilities: [{ type: "parking", available: false, note: "Street parking" }],
  gates: [{ key: "main", name: "Main gate", accessible: true }],
  media: [],
  links: { officialWebsite: "https://example.org" },
  sources: [
    {
      key: "site",
      type: "OFFICIAL_SITE",
      title: "Official site",
      url: "https://example.org",
      capturedAt: "2026-11-01",
    },
  ],
  provenance: Object.fromEntries(
    ["about", "location", "timings", "facilities", "gates", "links"].map((s) => [
      s,
      { sourceKey: "site", verifiedAt: "2026-11-01" },
    ]),
  ),
};

describe("content form model", () => {
  it("round-trips a complete document into a valid document", () => {
    const doc = toDocument(fromDocument(complete));
    const parsed = TempleContentDocument.safeParse(doc);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    expect(doc).toMatchObject({
      location: { lat: 18.5 },
      facilities: [{ type: "parking", available: false }],
    });
  });

  it("drops empty optional fields and omits Hindi when blank", () => {
    const doc = toDocument(emptyForm());
    expect(doc.texts).toEqual({ en: {} });
    expect(doc.links).toEqual({});
    expect(doc.provenance).toEqual({});
  });

  it("keeps translation status, and drops it for a language that was removed", () => {
    const form = fromDocument({
      ...complete,
      texts: {
        en: complete.texts.en,
        hi: {
          name: "मंदिर",
          shortDescription: "छोटा",
          about: "विवरण",
          place: { city: "नगर", district: "ज़िला" },
          timingLabels: ["सुबह"],
        },
      },
      translationStatus: { hi: "MACHINE", ta: "MACHINE" },
    });
    expect(form.translation).toEqual({ hi: "MACHINE", ta: "MACHINE", te: "" });
    form.translation.hi = "REVIEWED";
    const out = toDocument(form);
    expect(out.translationStatus).toEqual({ hi: "REVIEWED" });
    // Place names and timing labels are kept when the form is saved.
    expect((out.texts as { hi: Record<string, unknown> }).hi).toMatchObject({
      place: { city: "नगर", district: "ज़िला" },
      timingLabels: ["सुबह"],
    });
    expect(TempleContentDocument.safeParse(out).success).toBe(true);
  });

  it("keeps unparseable numbers so the server can report the field", () => {
    const form = emptyForm();
    form.location.lat = "abc";
    expect((toDocument(form).location as { lat: unknown }).lat).toBe("abc");
  });

  it("tolerates junk input", () => {
    expect(fromDocument(null).en.name).toBe("");
    expect(fromDocument({ timings: "x", facilities: [{ type: "nope" }] }).timings).toEqual([]);
  });

  it("lists field-level changes", () => {
    const changed = structuredClone(complete);
    changed.texts.en.name = "Renamed";
    expect(diffDocuments(complete, changed)).toEqual([
      { path: "texts.en.name", before: "Test Temple", after: "Renamed" },
    ]);
    expect(diffDocuments(complete, complete)).toEqual([]);
  });
});
