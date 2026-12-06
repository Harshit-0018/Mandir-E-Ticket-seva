import type { SupportedLocale } from "@mds/contracts";

/**
 * Push notification copy (R2, ADR-041): short, one fact per line, in the language the app was set to when the
 * phone registered. Demo bookings are always marked.
 */
export interface PushFacts {
  templeName: string;
  darshanName: string;
  localDate: string;
  localStart: string;
  demo: boolean;
  /** Waitlist offers: when the hold ends, as "4:35 pm". */
  deadline?: string;
}

type Copy = Record<
  "BOOKING_CONFIRMED" | "BOOKING_CANCELLED" | "BOOKING_REMINDER" | "WAITLIST_OFFER",
  (f: PushFacts, when: string) => { title: string; body: string }
>;

const en: Copy = {
  BOOKING_CONFIRMED: (f, when) => ({
    title: "Booking confirmed",
    body: `${f.darshanName} at ${f.templeName}, ${when}. Your entry pass is in My bookings.`,
  }),
  BOOKING_CANCELLED: (f, when) => ({
    title: "Booking cancelled",
    body: `${f.darshanName} at ${f.templeName}, ${when}, has been cancelled.`,
  }),
  BOOKING_REMINDER: (f, when) => ({
    title: "Your darshan is coming up",
    body: `${f.darshanName} at ${f.templeName}, ${when}. Gates open 30 minutes before; keep your pass ready.`,
  }),
  WAITLIST_OFFER: (f, when) => ({
    title: "Places are held for you",
    body: `${f.darshanName} at ${f.templeName}, ${when}. Finish your booking by ${f.deadline ?? "the time shown"}.`,
  }),
};

const hi: Copy = {
  BOOKING_CONFIRMED: (f, when) => ({
    title: "बुकिंग पक्की हो गई",
    body: `${f.templeName} में ${f.darshanName}, ${when}। आपका प्रवेश पास “मेरी बुकिंग” में है।`,
  }),
  BOOKING_CANCELLED: (f, when) => ({
    title: "बुकिंग रद्द हुई",
    body: `${f.templeName} में ${f.darshanName}, ${when}, रद्द कर दी गई है।`,
  }),
  BOOKING_REMINDER: (f, when) => ({
    title: "आपका दर्शन जल्द है",
    body: `${f.templeName} में ${f.darshanName}, ${when}। द्वार 30 मिनट पहले खुलते हैं; अपना पास तैयार रखें।`,
  }),
  WAITLIST_OFFER: (f, when) => ({
    title: "आपके लिए स्थान रोके गए हैं",
    body: `${f.templeName} में ${f.darshanName}, ${when}। ${f.deadline ?? "दिए गए समय"} तक बुकिंग पूरी करें।`,
  }),
};

const ta: Copy = {
  BOOKING_CONFIRMED: (f, when) => ({
    title: "முன்பதிவு உறுதியானது",
    body: `${f.templeName}, ${f.darshanName}, ${when}. உங்கள் நுழைவுச் சீட்டு “என் முன்பதிவுகள்” பகுதியில் உள்ளது.`,
  }),
  BOOKING_CANCELLED: (f, when) => ({
    title: "முன்பதிவு ரத்தானது",
    body: `${f.templeName}, ${f.darshanName}, ${when}, ரத்துசெய்யப்பட்டது.`,
  }),
  BOOKING_REMINDER: (f, when) => ({
    title: "உங்கள் தரிசனம் விரைவில்",
    body: `${f.templeName}, ${f.darshanName}, ${when}. வாசல் 30 நிமிடங்கள் முன் திறக்கும்; சீட்டைத் தயாராக வைத்திருங்கள்.`,
  }),
  WAITLIST_OFFER: (f, when) => ({
    title: "உங்களுக்காக இடங்கள் ஒதுக்கப்பட்டுள்ளன",
    body: `${f.templeName}, ${f.darshanName}, ${when}. ${f.deadline ?? "குறிப்பிட்ட நேரத்துக்குள்"} முன்பதிவை முடியுங்கள்.`,
  }),
};

const COPY: Record<SupportedLocale, Copy> = { en, hi, ta };
const DEMO: Record<SupportedLocale, string> = { en: "[Demo] ", hi: "[डेमो] ", ta: "[மாதிரி] " };
const TAG: Record<SupportedLocale, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN" };

export function pushCopy(
  kind: keyof Copy,
  locale: SupportedLocale,
  f: PushFacts,
): { title: string; body: string } {
  const day = new Intl.DateTimeFormat(TAG[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${f.localDate}T00:00:00Z`));
  const c = COPY[locale][kind](f, `${day}, ${f.localStart} IST`);
  return { title: (f.demo ? DEMO[locale] : "") + c.title, body: c.body };
}
