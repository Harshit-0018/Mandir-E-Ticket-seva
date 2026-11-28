import { describe, expect, it } from "vitest";
import { ReviewDecisionBody, TempleContentDocument, type TempleContentInput } from "./catalog.js";

const validDoc = (): TempleContentInput => ({
  texts: {
    en: { name: "Shri Demo Mandir", shortDescription: "A demonstration temple.", about: "About text." },
  },
  location: {
    lat: 18.52,
    lng: 73.85,
    addressLine: "1 Temple Road",
    city: "Pune",
    district: "Pune",
    stateCode: "MH",
    pincode: "411001",
  },
  sources: [
    {
      key: "site",
      type: "OFFICIAL_SITE",
      title: "Official website",
      url: "https://example.org",
      capturedAt: "2026-11-01",
    },
  ],
  provenance: {
    about: { sourceKey: "site", verifiedAt: "2026-11-01" },
    location: { sourceKey: "site", verifiedAt: "2026-11-01" },
  },
});

describe("TempleContentDocument", () => {
  it("accepts a minimal, fully sourced document", () => {
    expect(TempleContentDocument.safeParse(validDoc()).success).toBe(true);
  });

  it("requires a source for every filled section", () => {
    const d = validDoc();
    d.timings = [{ days: [0, 1], opens: "05:00", closes: "12:00", label: "Morning darshan" }];
    const r = TempleContentDocument.safeParse(d);
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('Add a source for \\"timings\\"');
  });

  it("rejects provenance pointing at an unknown source", () => {
    const d = validDoc();
    d.provenance!.about = { sourceKey: "missing", verifiedAt: "2026-11-01" };
    expect(TempleContentDocument.safeParse(d).success).toBe(false);
  });

  it("rejects closing times before opening times and invalid PIN codes", () => {
    const d = validDoc();
    d.timings = [{ days: [1], opens: "12:00", closes: "05:00", label: "x" }];
    d.provenance!.timings = { sourceKey: "site", verifiedAt: "2026-11-01" };
    expect(TempleContentDocument.safeParse(d).success).toBe(false);
    const e = validDoc();
    e.location.pincode = "011001";
    expect(TempleContentDocument.safeParse(e).success).toBe(false);
  });

  it("only allows images from approved hosts, with licence and credit", () => {
    const d = validDoc();
    const img = {
      url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Temple.jpg",
      alt: "Temple entrance",
      credit: "Photographer",
      licence: "CC BY-SA 4.0",
      sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Temple.jpg",
      width: 1600,
      height: 1067,
    };
    d.media = [img];
    expect(TempleContentDocument.safeParse(d).success).toBe(true);
    d.media = [{ ...img, url: "https://random-site.example/photo.jpg" }];
    expect(TempleContentDocument.safeParse(d).success).toBe(false);
  });

  it("rejects coordinates outside India", () => {
    const d = validDoc();
    d.location.lat = 51.5;
    expect(TempleContentDocument.safeParse(d).success).toBe(false);
  });
});

describe("ReviewDecisionBody", () => {
  it("requires a reason when rejecting", () => {
    expect(ReviewDecisionBody.safeParse({ decision: "reject" }).success).toBe(false);
    expect(
      ReviewDecisionBody.safeParse({ decision: "reject", comment: "Add the evening timings." }).success,
    ).toBe(true);
    expect(ReviewDecisionBody.safeParse({ decision: "approve" }).success).toBe(true);
  });
});
