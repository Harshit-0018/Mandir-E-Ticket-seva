import { describe, expect, it } from "vitest";
import { normaliseSearchText, pointWkt, projectProfile, validateForPublication } from "./content-rules.js";

const doc = {
  texts: {
    en: { name: "Shri Ganesh Mandir", shortDescription: "Short.", about: "About." },
    hi: { name: "श्री गणेश मंदिर", shortDescription: "संक्षेप", about: "विवरण" },
  },
  location: {
    lat: 18.5,
    lng: 73.8,
    addressLine: "Road",
    city: "Pune",
    district: "Pune",
    stateCode: "MH",
    pincode: "411001",
  },
  deities: ["Ganesha"],
  sources: [{ key: "s", type: "FIELD_VISIT", title: "Visit", capturedAt: "2026-11-01" }],
  provenance: {
    about: { sourceKey: "s", verifiedAt: "2026-11-01" },
    location: { sourceKey: "s", verifiedAt: "2026-11-01" },
  },
};

describe("validateForPublication", () => {
  it("allows unknown postal codes only for information listings", () => {
    const noPin = { ...doc, location: { ...doc.location, pincode: undefined } };
    expect(validateForPublication(noPin, "INFO_ONLY").ok).toBe(true);
    for (const mode of ["DEMO", "NATIVE", "EXTERNAL_OFFICIAL"] as const) {
      const result = validateForPublication(noPin, mode);
      expect(!result.ok && result.issues.some((i) => i.path === "location.pincode")).toBe(true);
    }
  });
  it("passes a valid INFO_ONLY document", () => {
    expect(validateForPublication(doc, "INFO_ONLY").ok).toBe(true);
  });

  it("requires an official booking link for EXTERNAL_OFFICIAL temples", () => {
    const r = validateForPublication(doc, "EXTERNAL_OFFICIAL");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.issues[0]!.path).toBe("links.officialBookingUrl");
  });

  it("forbids external booking links for other modes", () => {
    const withLink = {
      ...doc,
      links: { officialBookingUrl: "https://tickets.example.org" },
      provenance: { ...doc.provenance, links: { sourceKey: "s", verifiedAt: "2026-11-01" } },
    };
    expect(validateForPublication(withLink, "EXTERNAL_OFFICIAL").ok).toBe(true);
    expect(validateForPublication(withLink, "DEMO").ok).toBe(false);
  });

  it("reports schema issues with dotted paths", () => {
    const r = validateForPublication({ ...doc, location: { ...doc.location, pincode: "12" } }, "INFO_ONLY");
    expect(!r.ok && r.issues.some((i) => i.path === "location.pincode")).toBe(true);
  });
});

describe("projectProfile", () => {
  it("builds searchable text from names in all locales, place and deities", () => {
    const result = validateForPublication({ ...doc, tags: ["forest-shrine"] }, "INFO_ONLY");
    if (!result.ok) throw Error("Invalid test document");
    const p = projectProfile(result.doc);
    expect(p.searchText).toContain("forest shrine");
    expect(p.searchText).toContain("shri ganesh mandir");
    expect(p.searchText).toContain("श्री गणेश मंदिर");
    expect(p.searchText).toContain("maharashtra");
    expect(p.searchText).toContain("ganesha");
    expect(p.stateCode).toBe("MH");
  });

  it("normalises accents and spacing", () => {
    expect(normaliseSearchText("  Śrī   Rāma  ")).toBe("sri rama");
  });

  it("formats WKT as lng lat and rejects non-numbers", () => {
    expect(pointWkt(18.5, 73.8)).toBe("SRID=4326;POINT(73.8 18.5)");
    expect(() => pointWkt(Number.NaN, 1)).toThrow();
  });
});
