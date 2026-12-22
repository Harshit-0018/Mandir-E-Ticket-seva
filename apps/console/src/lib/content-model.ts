import { ContentSection, FacilityType, type SourceType } from "@mds/contracts";

/**
 * Form-friendly shape of a temple content document: every field present, numbers as strings.
 * `toDocument` turns it back into the API shape, dropping empty optional values so that
 * drafts can be saved half-finished and validation happens on submit.
 */
export interface TextsForm {
  name: string;
  shortDescription: string;
  about: string;
  rules: string;
  dressCode: string;
  accessibility: string;
  visitingTips: string;
}
export interface TimingForm {
  label: string;
  opens: string;
  closes: string;
  days: number[];
}
export type FacilityState = "" | "yes" | "no";
export interface GateForm {
  key: string;
  name: string;
  accessible: boolean;
  lat: string;
  lng: string;
  note: string;
}
export interface MediaForm {
  url: string;
  alt: string;
  credit: string;
  licence: string;
  licenceUrl: string;
  sourcePageUrl: string;
  width: string;
  height: string;
  primary: boolean;
}
export interface SourceForm {
  key: string;
  type: SourceType;
  title: string;
  url: string;
  capturedAt: string;
}
export interface ContentForm {
  visitorGuide?: unknown;
  en: TextsForm;
  hi: TextsForm;
  ta: TextsForm;
  te: TextsForm;
  /** Translation status per language (ADR-053): "" = written by people, MACHINE = not yet checked. */
  translation: Record<"hi" | "ta" | "te", "" | "MACHINE" | "REVIEWED">;
  /**
   * Place names, timing labels and timing note of each translation (ADR-053). Not edited in the console yet;
   * kept as they are so saving the form never drops them.
   */
  textExtras: Record<"hi" | "ta" | "te", Record<string, unknown>>;
  location: {
    lat: string;
    lng: string;
    addressLine: string;
    city: string;
    district: string;
    stateCode: string;
    pincode: string;
  };
  deities: string;
  tags: string;
  timings: TimingForm[];
  timingsNote: string;
  facilities: Record<FacilityType, { state: FacilityState; note: string }>;
  gates: GateForm[];
  media: MediaForm[];
  links: { officialWebsite: string; officialBookingUrl: string };
  sources: SourceForm[];
  provenance: Record<ContentSection, { sourceKey: string; verifiedAt: string }>;
}

const emptyTexts = (): TextsForm => ({
  name: "",
  shortDescription: "",
  about: "",
  rules: "",
  dressCode: "",
  accessibility: "",
  visitingTips: "",
});

export const emptyTiming = (): TimingForm => ({
  label: "",
  opens: "",
  closes: "",
  days: [0, 1, 2, 3, 4, 5, 6],
});
export const emptyGate = (): GateForm => ({
  key: "",
  name: "",
  accessible: false,
  lat: "",
  lng: "",
  note: "",
});
export const emptyMedia = (): MediaForm => ({
  url: "",
  alt: "",
  credit: "",
  licence: "",
  licenceUrl: "",
  sourcePageUrl: "",
  width: "",
  height: "",
  primary: false,
});
export const emptySource = (): SourceForm => ({
  key: "",
  type: "OFFICIAL_SITE",
  title: "",
  url: "",
  capturedAt: "",
});

export function emptyForm(): ContentForm {
  return {
    en: emptyTexts(),
    hi: emptyTexts(),
    ta: emptyTexts(),
    te: emptyTexts(),
    translation: { hi: "", ta: "", te: "" },
    textExtras: { hi: {}, ta: {}, te: {} },
    location: { lat: "", lng: "", addressLine: "", city: "", district: "", stateCode: "", pincode: "" },
    deities: "",
    tags: "",
    timings: [],
    timingsNote: "",
    facilities: Object.fromEntries(
      FacilityType.options.map((f) => [f, { state: "", note: "" }]),
    ) as ContentForm["facilities"],
    gates: [],
    media: [],
    links: { officialWebsite: "", officialBookingUrl: "" },
    sources: [],
    provenance: Object.fromEntries(
      ContentSection.options.map((s) => [s, { sourceKey: "", verifiedAt: "" }]),
    ) as ContentForm["provenance"],
  };
}

// ---------- document → form ----------

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

function textsFrom(v: unknown): TextsForm {
  const o = obj(v);
  const base = emptyTexts();
  for (const k of Object.keys(base) as (keyof TextsForm)[]) base[k] = str(o[k]);
  return base;
}

/** Tolerant: drafts may be incomplete or from an older shape, so unknown values become empty fields. */
export function fromDocument(raw: unknown): ContentForm {
  const d = obj(raw);
  const form = emptyForm();
  form.visitorGuide = d.visitorGuide;
  const texts = obj(d.texts);
  form.en = textsFrom(texts.en);
  form.hi = textsFrom(texts.hi);
  form.ta = textsFrom(texts.ta);
  form.te = textsFrom(texts.te);
  for (const l of ["hi", "ta", "te"] as const) {
    const o = obj(texts[l]);
    form.textExtras[l] = Object.fromEntries(
      (["place", "timingLabels", "timingsNote"] as const)
        .filter((k) => o[k] !== undefined)
        .map((k) => [k, o[k]]),
    );
  }
  const status = obj(d.translationStatus);
  for (const l of ["hi", "ta", "te"] as const) {
    const v = status[l];
    form.translation[l] = v === "MACHINE" || v === "REVIEWED" ? v : "";
  }
  const loc = obj(d.location);
  for (const k of Object.keys(form.location) as (keyof ContentForm["location"])[])
    form.location[k] = str(loc[k]);
  form.deities = arr(d.deities).map(str).filter(Boolean).join(", ");
  form.tags = arr(d.tags).map(str).filter(Boolean).join(", ");
  form.timings = arr(d.timings).map((r) => {
    const o = obj(r);
    return {
      label: str(o.label),
      opens: str(o.opens),
      closes: str(o.closes),
      days: arr(o.days).filter((n): n is number => typeof n === "number"),
    };
  });
  form.timingsNote = str(d.timingsNote);
  for (const f of arr(d.facilities)) {
    const o = obj(f);
    const type = FacilityType.safeParse(o.type);
    if (type.success)
      form.facilities[type.data] = { state: o.available === false ? "no" : "yes", note: str(o.note) };
  }
  form.gates = arr(d.gates).map((g) => {
    const o = obj(g);
    return {
      key: str(o.key),
      name: str(o.name),
      accessible: o.accessible === true,
      lat: str(o.lat),
      lng: str(o.lng),
      note: str(o.note),
    };
  });
  form.media = arr(d.media).map((m) => {
    const o = obj(m);
    return {
      url: str(o.url),
      alt: str(o.alt),
      credit: str(o.credit),
      licence: str(o.licence),
      licenceUrl: str(o.licenceUrl),
      sourcePageUrl: str(o.sourcePageUrl),
      width: str(o.width),
      height: str(o.height),
      primary: o.primary === true,
    };
  });
  const links = obj(d.links);
  form.links = {
    officialWebsite: str(links.officialWebsite),
    officialBookingUrl: str(links.officialBookingUrl),
  };
  form.sources = arr(d.sources).map((s) => {
    const o = obj(s);
    return {
      key: str(o.key),
      type: (str(o.type) || "OTHER") as SourceType,
      title: str(o.title),
      url: str(o.url),
      capturedAt: str(o.capturedAt),
    };
  });
  const prov = obj(d.provenance);
  for (const s of ContentSection.options) {
    const p = obj(prov[s]);
    form.provenance[s] = { sourceKey: str(p.sourceKey), verifiedAt: str(p.verifiedAt) };
  }
  return form;
}

// ---------- form → document ----------

const trimmed = (s: string) => s.trim();
/** Drops empty strings so optional fields stay absent rather than failing validation as "". */
function compact<T extends Obj>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined)) as Partial<T>;
}
const num = (s: string): number | string | undefined => {
  const v = s.trim();
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : v; // keep the bad value so the server reports it against the field
};
const list = (s: string) => s.split(",").map(trimmed).filter(Boolean);

function textsTo(t: TextsForm) {
  return compact(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, trimmed(v)])) as Obj);
}

export function toDocument(form: ContentForm): Record<string, unknown> {
  const hasHindi = Object.values(form.hi).some((v) => v.trim());
  const hasTamil = Object.values(form.ta).some((v) => v.trim());
  const hasTelugu = Object.values(form.te).some((v) => v.trim());
  const present = { hi: hasHindi, ta: hasTamil, te: hasTelugu };
  const translationStatus = Object.fromEntries(
    (["hi", "ta", "te"] as const)
      .filter((l) => present[l] && form.translation[l] !== "")
      .map((l) => [l, form.translation[l]]),
  );
  return {
    texts: {
      en: textsTo(form.en),
      ...(hasHindi ? { hi: { ...form.textExtras.hi, ...textsTo(form.hi) } } : {}),
      ...(hasTamil ? { ta: { ...form.textExtras.ta, ...textsTo(form.ta) } } : {}),
      ...(hasTelugu ? { te: { ...form.textExtras.te, ...textsTo(form.te) } } : {}),
    },
    translationStatus,
    ...(form.visitorGuide ? { visitorGuide: form.visitorGuide } : {}),
    location: compact({
      lat: num(form.location.lat),
      lng: num(form.location.lng),
      addressLine: trimmed(form.location.addressLine),
      city: trimmed(form.location.city),
      district: trimmed(form.location.district),
      stateCode: form.location.stateCode,
      pincode: trimmed(form.location.pincode),
    }),
    deities: list(form.deities),
    tags: list(form.tags).map((x) => x.toLowerCase()),
    timings: form.timings.map((r) => ({
      label: trimmed(r.label),
      opens: r.opens,
      closes: r.closes,
      days: [...r.days].sort(),
    })),
    ...(form.timingsNote.trim() ? { timingsNote: form.timingsNote.trim() } : {}),
    facilities: FacilityType.options
      .filter((f) => form.facilities[f].state !== "")
      .map((f) =>
        compact({
          type: f,
          available: form.facilities[f].state === "yes",
          note: trimmed(form.facilities[f].note),
        }),
      ),
    gates: form.gates.map((g) =>
      compact({
        key: trimmed(g.key),
        name: trimmed(g.name),
        accessible: g.accessible,
        lat: num(g.lat),
        lng: num(g.lng),
        note: trimmed(g.note),
      }),
    ),
    media: form.media.map((m) =>
      compact({
        url: trimmed(m.url),
        alt: trimmed(m.alt),
        credit: trimmed(m.credit),
        licence: trimmed(m.licence),
        licenceUrl: trimmed(m.licenceUrl),
        sourcePageUrl: trimmed(m.sourcePageUrl),
        width: num(m.width),
        height: num(m.height),
        primary: m.primary,
      }),
    ),
    links: compact({
      officialWebsite: trimmed(form.links.officialWebsite),
      officialBookingUrl: trimmed(form.links.officialBookingUrl),
    }),
    sources: form.sources.map((s) =>
      compact({
        key: trimmed(s.key),
        type: s.type,
        title: trimmed(s.title),
        url: trimmed(s.url),
        capturedAt: s.capturedAt,
      }),
    ),
    provenance: Object.fromEntries(
      ContentSection.options
        .filter((s) => form.provenance[s].sourceKey)
        .map((s) => [
          s,
          { sourceKey: form.provenance[s].sourceKey, verifiedAt: form.provenance[s].verifiedAt },
        ]),
    ),
  };
}

// ---------- review diff ----------

export interface FieldChange {
  path: string;
  before: string;
  after: string;
}

function flatten(v: unknown, prefix: string, out: Map<string, string>) {
  if (Array.isArray(v)) {
    if (v.length === 0) out.set(prefix, "[]");
    v.forEach((item, i) => flatten(item, `${prefix}[${i}]`, out));
  } else if (v && typeof v === "object") {
    for (const [k, child] of Object.entries(v)) flatten(child, prefix ? `${prefix}.${k}` : k, out);
  } else if (v !== undefined && v !== null && v !== "") {
    out.set(prefix, String(v));
  }
}

/** Field-level differences between the published and proposed documents, for reviewers. */
export function diffDocuments(before: unknown, after: unknown): FieldChange[] {
  const a = new Map<string, string>();
  const b = new Map<string, string>();
  flatten(before ?? {}, "", a);
  flatten(after ?? {}, "", b);
  const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
  return paths
    .filter((p) => a.get(p) !== b.get(p))
    .map((p) => ({ path: p, before: a.get(p) ?? "", after: b.get(p) ?? "" }));
}
