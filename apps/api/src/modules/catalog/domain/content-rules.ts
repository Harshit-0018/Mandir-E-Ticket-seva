import { type BookingMode, INDIAN_STATES, TempleContentDocument } from "@mds/contracts";

export interface RuleIssue {
  path: string;
  message: string;
}

/**
 * Full validation applied on submit and again on publish (drafts may be incomplete).
 * Adds booking-mode rules on top of the document schema (COMPETITIVE_LANDSCAPE §4).
 */
export function validateForPublication(
  raw: unknown,
  bookingMode: BookingMode,
): { ok: true; doc: TempleContentDocument } | { ok: false; issues: RuleIssue[] } {
  const parsed = TempleContentDocument.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message })),
    };
  }
  const doc = parsed.data;
  const issues: RuleIssue[] = [];
  if (bookingMode !== "INFO_ONLY" && !doc.location.pincode) {
    issues.push({ path: "location.pincode", message: "A PIN code is required for booking locations" });
  }
  if (bookingMode === "EXTERNAL_OFFICIAL" && !doc.links.officialBookingUrl) {
    issues.push({
      path: "links.officialBookingUrl",
      message: "Temples with official external booking must link to the official booking site",
    });
  }
  if (bookingMode !== "EXTERNAL_OFFICIAL" && doc.links.officialBookingUrl) {
    issues.push({
      path: "links.officialBookingUrl",
      message: "Only temples in EXTERNAL_OFFICIAL mode may show an external booking link",
    });
  }
  return issues.length ? { ok: false, issues } : { ok: true, doc };
}

/** Lower-case, strip Latin diacritics, collapse whitespace. Devanagari is preserved. */
export function normaliseSearchText(s: string): string {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export interface ProfileProjection {
  lat: number;
  lng: number;
  stateCode: string;
  city: string;
  district: string;
  deities: string[];
  tags: string[];
  searchText: string;
}

export function projectProfile(doc: TempleContentDocument): ProfileProjection {
  const names = [doc.texts.en.name, doc.texts.hi?.name, doc.texts.ta?.name, doc.texts.te?.name]
    .filter(Boolean)
    .join(" ");
  const state = INDIAN_STATES[doc.location.stateCode];
  return {
    lat: doc.location.lat,
    lng: doc.location.lng,
    stateCode: doc.location.stateCode,
    city: doc.location.city,
    district: doc.location.district,
    deities: doc.deities,
    tags: doc.tags,
    searchText: normaliseSearchText(
      [
        names,
        doc.location.city,
        doc.location.district,
        state,
        ...doc.deities,
        ...(doc.tags ?? []).map((tag) => tag.replaceAll("-", " ")),
      ].join(" "),
    ),
  };
}

/** WKT for a PostGIS geography point. Coordinates are validated numbers, never raw input strings. */
export function pointWkt(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Invalid coordinates");
  return `SRID=4326;POINT(${lng} ${lat})`;
}
