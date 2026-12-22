import { z } from "zod";
import { BookingMode, SupportedLocale } from "./domain-enums.js";

/**
 * Temple content (M2). A temple's public profile is one versioned document that goes through
 * draft → review → publish (PRODUCT_REQUIREMENTS §7 rule 6: provenance on content).
 * Every factual section names its source and the date it was last verified.
 */

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");
const httpsUrl = z.url({ protocol: /^https$/ }).max(500);
const shortText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();
const isoDate = z.iso.date();

/** Images are referenced, not uploaded, until object storage arrives (ADR-028): Wikimedia Commons only. */
export const ALLOWED_IMAGE_HOSTS = ["upload.wikimedia.org"] as const;

export const SourceType = z.enum(["OFFICIAL_SITE", "TEMPLE_ADMIN", "FIELD_VISIT", "PUBLICATION", "OTHER"]);
export type SourceType = z.infer<typeof SourceType>;

export const ContentSection = z.enum([
  "about",
  "timings",
  "rules",
  "facilities",
  "accessibility",
  "location",
  "gates",
  "links",
]);
export type ContentSection = z.infer<typeof ContentSection>;

export const FacilityType = z.enum([
  "parking",
  "toilets",
  "drinking_water",
  "wheelchair_access",
  "footwear_stand",
  "cloakroom",
  "locker",
  "prasad_counter",
  "first_aid",
  "seating",
  "lift",
  "battery_vehicle",
  "food",
]);
export type FacilityType = z.infer<typeof FacilityType>;

export const INDIAN_STATES = {
  AN: "Andaman and Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CH: "Chandigarh",
  CG: "Chhattisgarh",
  DH: "Dadra and Nagar Haveli and Daman and Diu",
  DL: "Delhi",
  GA: "Goa",
  GJ: "Gujarat",
  HR: "Haryana",
  HP: "Himachal Pradesh",
  JK: "Jammu and Kashmir",
  JH: "Jharkhand",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MP: "Madhya Pradesh",
  MH: "Maharashtra",
  MN: "Manipur",
  ML: "Meghalaya",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  PY: "Puducherry",
  PB: "Punjab",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TN: "Tamil Nadu",
  TS: "Telangana",
  TR: "Tripura",
  UP: "Uttar Pradesh",
  UK: "Uttarakhand",
  WB: "West Bengal",
} as const;

/** Hindi names of the states and union territories (Devanagari), for the Hindi website. */
export const INDIAN_STATES_HI: Record<keyof typeof INDIAN_STATES, string> = {
  AN: "अंडमान और निकोबार द्वीपसमूह",
  AP: "आंध्र प्रदेश",
  AR: "अरुणाचल प्रदेश",
  AS: "असम",
  BR: "बिहार",
  CH: "चंडीगढ़",
  CG: "छत्तीसगढ़",
  DH: "दादरा और नगर हवेली और दमन और दीव",
  DL: "दिल्ली",
  GA: "गोवा",
  GJ: "गुजरात",
  HR: "हरियाणा",
  HP: "हिमाचल प्रदेश",
  JK: "जम्मू और कश्मीर",
  JH: "झारखंड",
  KA: "कर्नाटक",
  KL: "केरल",
  LA: "लद्दाख",
  LD: "लक्षद्वीप",
  MP: "मध्य प्रदेश",
  MH: "महाराष्ट्र",
  MN: "मणिपुर",
  ML: "मेघालय",
  MZ: "मिज़ोरम",
  NL: "नागालैंड",
  OD: "ओडिशा",
  PY: "पुडुचेरी",
  PB: "पंजाब",
  RJ: "राजस्थान",
  SK: "सिक्किम",
  TN: "तमिलनाडु",
  TS: "तेलंगाना",
  TR: "त्रिपुरा",
  UP: "उत्तर प्रदेश",
  UK: "उत्तराखंड",
  WB: "पश्चिम बंगाल",
};
/** Tamil names of the states and union territories, for the Tamil website. */
export const INDIAN_STATES_TA: Record<keyof typeof INDIAN_STATES, string> = {
  AN: "அந்தமான் நிக்கோபார் தீவுகள்",
  AP: "ஆந்திரப் பிரதேசம்",
  AR: "அருணாச்சலப் பிரதேசம்",
  AS: "அசாம்",
  BR: "பீகார்",
  CH: "சண்டிகர்",
  CG: "சத்தீஸ்கர்",
  DH: "தாத்ரா நகர் ஹவேலி மற்றும் டாமன் டையூ",
  DL: "டெல்லி",
  GA: "கோவா",
  GJ: "குஜராத்",
  HR: "ஹரியானா",
  HP: "இமாச்சலப் பிரதேசம்",
  JK: "ஜம்மு காஷ்மீர்",
  JH: "ஜார்க்கண்ட்",
  KA: "கர்நாடகா",
  KL: "கேரளா",
  LA: "லடாக்",
  LD: "லட்சத்தீவு",
  MP: "மத்தியப் பிரதேசம்",
  MH: "மகாராஷ்டிரா",
  MN: "மணிப்பூர்",
  ML: "மேகாலயா",
  MZ: "மிசோரம்",
  NL: "நாகாலாந்து",
  OD: "ஒடிசா",
  PY: "புதுச்சேரி",
  PB: "பஞ்சாப்",
  RJ: "ராஜஸ்தான்",
  SK: "சிக்கிம்",
  TN: "தமிழ்நாடு",
  TS: "தெலங்கானா",
  TR: "திரிபுரா",
  UP: "உத்தரப் பிரதேசம்",
  UK: "உத்தராகண்ட்",
  WB: "மேற்கு வங்காளம்",
};

/** Telugu names of the states and union territories, for the Telugu website. */
export const INDIAN_STATES_TE: Record<keyof typeof INDIAN_STATES, string> = {
  AN: "అండమాన్ నికోబార్ దీవులు",
  AP: "ఆంధ్రప్రదేశ్",
  AR: "అరుణాచల్ ప్రదేశ్",
  AS: "అస్సాం",
  BR: "బీహార్",
  CH: "చండీగఢ్",
  CG: "ఛత్తీస్‌గఢ్",
  DH: "దాద్రా నగర్ హవేలీ మరియు డామన్ డయ్యూ",
  DL: "ఢిల్లీ",
  GA: "గోవా",
  GJ: "గుజరాత్",
  HR: "హర్యానా",
  HP: "హిమాచల్ ప్రదేశ్",
  JK: "జమ్మూ కాశ్మీర్",
  JH: "జార్ఖండ్",
  KA: "కర్ణాటక",
  KL: "కేరళ",
  LA: "లడఖ్",
  LD: "లక్షద్వీప్",
  MP: "మధ్యప్రదేశ్",
  MH: "మహారాష్ట్ర",
  MN: "మణిపూర్",
  ML: "మేఘాలయ",
  MZ: "మిజోరం",
  NL: "నాగాలాండ్",
  OD: "ఒడిశా",
  PY: "పుదుచ్చేరి",
  PB: "పంజాబ్",
  RJ: "రాజస్థాన్",
  SK: "సిక్కిం",
  TN: "తమిళనాడు",
  TS: "తెలంగాణ",
  TR: "త్రిపుర",
  UP: "ఉత్తరప్రదేశ్",
  UK: "ఉత్తరాఖండ్",
  WB: "పశ్చిమ బెంగాల్",
};

/** State or union-territory name in a supported language. */
export function stateNameIn(code: string, locale: "en" | "hi" | "ta" | "te"): string {
  const key = code as keyof typeof INDIAN_STATES;
  const table =
    locale === "hi"
      ? INDIAN_STATES_HI
      : locale === "ta"
        ? INDIAN_STATES_TA
        : locale === "te"
          ? INDIAN_STATES_TE
          : INDIAN_STATES;
  return table[key] ?? code;
}
export const StateCode = z.enum(
  Object.keys(INDIAN_STATES) as [keyof typeof INDIAN_STATES, ...(keyof typeof INDIAN_STATES)[]],
);
export type StateCode = z.infer<typeof StateCode>;

export const TranslatedLocale = z.enum(["hi", "ta", "te"]);
export type TranslatedLocale = z.infer<typeof TranslatedLocale>;
export const TranslationStatus = z.enum(["MACHINE", "REVIEWED"]);
export type TranslationStatus = z.infer<typeof TranslationStatus>;

export const TempleTexts = z.object({
  name: shortText(160),
  shortDescription: shortText(300),
  about: shortText(5000),
  rules: optionalText(3000),
  dressCode: optionalText(1500),
  accessibility: optionalText(2000),
  visitingTips: optionalText(2000),
  /** Place names in this language (ADR-053); English comes from `location`. */
  place: z
    .object({ addressLine: optionalText(300), city: shortText(100), district: shortText(100) })
    .optional(),
  /** Labels of `timings` in the same order (ADR-053); a missing label shows the English one. */
  timingLabels: z.array(shortText(120)).max(30).optional(),
  /** `timingsNote` in this language. */
  timingsNote: optionalText(1000),
});
export type TempleTexts = z.infer<typeof TempleTexts>;

export const TimingRow = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7), // 0 = Sunday
    opens: HHMM,
    closes: HHMM,
    label: shortText(80),
  })
  .refine((r) => r.opens < r.closes, {
    message: "Closing time must be after opening time",
    path: ["closes"],
  });
export type TimingRow = z.infer<typeof TimingRow>;

export const Facility = z.object({ type: FacilityType, available: z.boolean(), note: optionalText(300) });
export type Facility = z.infer<typeof Facility>;

export const Gate = z.object({
  key: z.string().regex(/^[a-z0-9-]{1,40}$/, "Lowercase letters, numbers and hyphens"),
  name: shortText(120),
  lat: z.number().min(6).max(38).optional(),
  lng: z.number().min(68).max(98).optional(),
  accessible: z.boolean(),
  note: optionalText(300),
});
export type Gate = z.infer<typeof Gate>;

export const MediaItem = z
  .object({
    url: httpsUrl,
    alt: shortText(250),
    credit: shortText(200),
    licence: shortText(80),
    licenceUrl: httpsUrl.optional(),
    sourcePageUrl: httpsUrl,
    width: z.number().int().min(320).max(10000),
    height: z.number().int().min(200).max(10000),
    primary: z.boolean().default(false),
  })
  .refine(
    (m) => ALLOWED_IMAGE_HOSTS.includes(new URL(m.url).hostname as (typeof ALLOWED_IMAGE_HOSTS)[number]),
    {
      message: `Images must come from ${ALLOWED_IMAGE_HOSTS.join(", ")}`,
      path: ["url"],
    },
  );
export type MediaItem = z.infer<typeof MediaItem>;

export const Source = z.object({
  key: z.string().regex(/^[a-z0-9-]{1,40}$/),
  type: SourceType,
  title: shortText(200),
  url: httpsUrl.optional(),
  capturedAt: isoDate,
});
export type Source = z.infer<typeof Source>;

export const SectionProvenance = z.object({ sourceKey: z.string(), verifiedAt: isoDate });

export const TempleLocation = z.object({
  lat: z.number().min(6).max(38),
  lng: z.number().min(68).max(98),
  addressLine: shortText(300),
  city: shortText(100),
  district: shortText(100),
  stateCode: StateCode,
  pincode: z
    .string()
    .regex(/^[1-9]\d{5}$/, "6-digit PIN code")
    .optional(),
});

export const TempleContentDocument = z
  .object({
    texts: z.object({
      en: TempleTexts,
      hi: TempleTexts.optional(),
      ta: TempleTexts.optional(),
      te: TempleTexts.optional(),
    }),
    location: TempleLocation,
    visitorGuide: z
      .object({
        rail: shortText(100),
        airport: shortText(100),
        transportSource: shortText(40),
        advice: z
          .object({
            code: z.enum([
              "gadgets",
              "photos",
              "modest",
              "devices",
              "gokarna",
              "murudeshwar",
              "linga",
              "traditional",
              "akshardham",
              "tirumala",
            ]),
            sourceKey: shortText(40),
          })
          .optional(),
        festival: z.object({ name: shortText(100), sourceKey: shortText(40) }).optional(),
        aarti: z.object({ times: z.array(HHMM).min(1).max(12), sourceKey: shortText(40) }).optional(),
      })
      .optional(),
    deities: z.array(shortText(60)).max(12).default([]),
    tags: z
      .array(z.string().regex(/^[a-z0-9-]{1,30}$/))
      .max(12)
      .default([]),
    timings: z.array(TimingRow).max(20).default([]),
    timingsNote: optionalText(500),
    facilities: z.array(Facility).max(FacilityType.options.length).default([]),
    gates: z.array(Gate).max(20).default([]),
    media: z.array(MediaItem).max(12).default([]),
    links: z
      .object({ officialWebsite: httpsUrl.optional(), officialBookingUrl: httpsUrl.optional() })
      .default({}),
    sources: z.array(Source).min(1).max(30),
    provenance: z.partialRecord(ContentSection, SectionProvenance).default({}),
    /**
     * Who wrote each translation of `texts` (ADR-053): MACHINE until a native speaker has checked it (REVIEWED).
     * A language without an entry was written by people.
     */
    translationStatus: z.partialRecord(TranslatedLocale, TranslationStatus).default({}),
  })
  .superRefine((d, ctx) => {
    const keys = new Set(d.sources.map((s) => s.key));
    if (keys.size !== d.sources.length)
      ctx.addIssue({ code: "custom", path: ["sources"], message: "Source keys must be unique" });
    const guide = d.visitorGuide;
    if (guide) {
      for (const key of [
        guide.transportSource,
        guide.advice?.sourceKey,
        guide.festival?.sourceKey,
        guide.aarti?.sourceKey,
      ]) {
        if (key && !d.sources.some((s) => s.key === key && s.url))
          ctx.addIssue({
            code: "custom",
            path: ["visitorGuide"],
            message: "Visitor information needs a linked source",
          });
      }
    }
    for (const [section, p] of Object.entries(d.provenance)) {
      if (p && !keys.has(p.sourceKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["provenance", section, "sourceKey"],
          message: "Unknown source",
        });
      }
    }
    // Every section that has content must say where it came from.
    const filled: Record<ContentSection, boolean> = {
      about: true,
      location: true,
      timings: d.timings.length > 0,
      rules: Boolean(d.texts.en.rules || d.texts.en.dressCode),
      facilities: d.facilities.length > 0,
      accessibility: Boolean(d.texts.en.accessibility),
      gates: d.gates.length > 0,
      links: Boolean(d.links.officialWebsite || d.links.officialBookingUrl),
    };
    for (const section of ContentSection.options) {
      if (filled[section] && !d.provenance[section]) {
        ctx.addIssue({
          code: "custom",
          path: ["provenance", section],
          message: `Add a source for "${section}"`,
        });
      }
    }
    if (d.media.filter((m) => m.primary).length > 1) {
      ctx.addIssue({ code: "custom", path: ["media"], message: "Only one primary image" });
    }
    const gateKeys = new Set(d.gates.map((g) => g.key));
    if (gateKeys.size !== d.gates.length)
      ctx.addIssue({ code: "custom", path: ["gates"], message: "Gate keys must be unique" });
    const facilityTypes = new Set(d.facilities.map((f) => f.type));
    if (facilityTypes.size !== d.facilities.length) {
      ctx.addIssue({ code: "custom", path: ["facilities"], message: "Each facility once" });
    }
  });
export type TempleContentDocument = z.infer<typeof TempleContentDocument>;
export type TempleContentInput = z.input<typeof TempleContentDocument>;

// ---------- Revisions & review ----------

export const RevisionStatus = z.enum(["DRAFT", "IN_REVIEW", "REJECTED", "PUBLISHED", "SUPERSEDED"]);
export type RevisionStatus = z.infer<typeof RevisionStatus>;

export const ContentRevision = z.object({
  id: z.uuid(),
  templeId: z.uuid(),
  status: RevisionStatus,
  document: z.unknown(),
  authorEmail: z.string().nullable(),
  reviewerEmail: z.string().nullable(),
  reviewComment: z.string().nullable(),
  submittedAt: z.iso.datetime().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ContentRevision = z.infer<typeof ContentRevision>;

export const ContentState = z.object({
  templeId: z.uuid(),
  templeName: z.string(),
  templeSlug: z.string(),
  bookingMode: BookingMode,
  /** The editable revision (DRAFT or REJECTED), or the one waiting for review. */
  working: ContentRevision.nullable(),
  published: ContentRevision.nullable(),
});
export type ContentState = z.infer<typeof ContentState>;

/** Drafts may be incomplete; full validation happens on submit and publish. */
export const SaveDraftBody = z.object({ document: z.record(z.string(), z.unknown()) }).strict();
export type SaveDraftBody = z.infer<typeof SaveDraftBody>;

export const ReviewDecisionBody = z
  .object({ decision: z.enum(["approve", "reject"]), comment: z.string().trim().max(2000).optional() })
  .strict()
  .refine((b) => b.decision === "approve" || (b.comment && b.comment.length >= 5), {
    message: "Explain what needs to change (at least 5 characters)",
    path: ["comment"],
  });
export type ReviewDecisionBody = z.infer<typeof ReviewDecisionBody>;

export const ReviewQueueItem = z.object({
  revisionId: z.uuid(),
  templeId: z.uuid(),
  templeName: z.string(),
  templeSlug: z.string(),
  bookingMode: BookingMode,
  authorEmail: z.string().nullable(),
  submittedAt: z.iso.datetime(),
  isFirstPublication: z.boolean(),
});
export const ReviewQueue = z.object({ items: z.array(ReviewQueueItem) });
export type ReviewQueue = z.infer<typeof ReviewQueue>;

// ---------- Public catalogue ----------

export const TempleSummary = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  /** Language of name, description and place (ADR-053): the one asked for, or English when missing. */
  textsLocale: SupportedLocale,
  city: z.string(),
  district: z.string(),
  stateCode: StateCode,
  deities: z.array(z.string()),
  bookingMode: BookingMode,
  image: z.object({ url: z.string(), alt: z.string() }).nullable(),
  distanceKm: z.number().nullable(),
});
export type TempleSummary = z.infer<typeof TempleSummary>;

export const TempleSearchQuery = z.object({
  q: z.string().trim().max(100).optional(),
  state: StateCode.optional(),
  deity: z.string().trim().max(60).optional(),
  bookingMode: BookingMode.optional(),
  near: z
    .string()
    .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/, "lat,lng")
    .optional(),
  radiusKm: z.coerce.number().min(1).max(500).default(50),
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  locale: SupportedLocale.default("en"),
});
export type TempleSearchQuery = z.infer<typeof TempleSearchQuery>;

export const TempleSearchResult = z.object({
  items: z.array(TempleSummary),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type TempleSearchResult = z.infer<typeof TempleSearchResult>;

export const PublicTempleProfile = z.object({
  id: z.uuid(),
  slug: z.string(),
  bookingMode: BookingMode,
  locale: SupportedLocale,
  /** Locale actually used for texts (falls back to en when the requested one is missing). */
  textsLocale: SupportedLocale,
  /** The texts shown are a machine translation nobody has checked yet: say so and offer the English (ADR-053). */
  textsMachineTranslated: z.boolean(),
  content: TempleContentDocument,
  publishedAt: z.iso.datetime(),
});
export type PublicTempleProfile = z.infer<typeof PublicTempleProfile>;

export const CatalogFacets = z.object({
  states: z.array(z.object({ code: StateCode, name: z.string(), count: z.number().int() })),
  deities: z.array(z.object({ name: z.string(), count: z.number().int() })),
  total: z.number().int(),
});
export type CatalogFacets = z.infer<typeof CatalogFacets>;

export const SitemapEntries = z.object({
  items: z.array(z.object({ slug: z.string(), publishedAt: z.iso.datetime() })),
});
export type SitemapEntries = z.infer<typeof SitemapEntries>;
