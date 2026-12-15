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

const te: Copy = {
  BOOKING_CONFIRMED: (f, when) => ({
    title: "బుకింగ్ నిర్ధారించబడింది",
    body: `${f.templeName}, ${f.darshanName}, ${when}. మీ ప్రవేశ పాస్ “నా బుకింగ్‌లు”లో ఉంది.`,
  }),
  BOOKING_CANCELLED: (f, when) => ({
    title: "బుకింగ్ రద్దయింది",
    body: `${f.templeName}, ${f.darshanName}, ${when}, రద్దు చేయబడింది.`,
  }),
  BOOKING_REMINDER: (f, when) => ({
    title: "మీ దర్శనం త్వరలో ఉంది",
    body: `${f.templeName}, ${f.darshanName}, ${when}. ద్వారాలు 30 నిమిషాల ముందు తెరుస్తారు; మీ పాస్ సిద్ధంగా ఉంచుకోండి.`,
  }),
  WAITLIST_OFFER: (f, when) => ({
    title: "మీ కోసం స్థలాలు ఉంచాము",
    body: `${f.templeName}, ${f.darshanName}, ${when}. ${f.deadline ?? "చూపిన సమయం"} లోపు బుకింగ్ పూర్తి చేయండి.`,
  }),
};

const COPY: Record<SupportedLocale, Copy> = { en, hi, ta, te };
const DEMO: Record<SupportedLocale, string> = { en: "[Demo] ", hi: "[डेमो] ", ta: "[மாதிரி] ", te: "[డెమో] " };
const TAG: Record<SupportedLocale, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", te: "te-IN" };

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

// ---------- crowd alerts (R3, ADR-042) ----------

export interface CrowdAlertFacts {
  templeName: string;
  kind: "CROWD_RISING" | "FESTIVAL_PEAK" | "FORECAST_PEAK";
  vigilance: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  /** The day the alert is about (IST), YYYY-MM-DD. */
  localDate: string;
  gateName?: string | null;
  festival?: { en: string; hi: string; ta: string; te?: string } | null;
  waitMin?: number | null;
  waitMax?: number | null;
  fromHour?: number | null;
  toHour?: number | null;
  /** Demo temple: everything is simulated and marked. */
  demo: boolean;
}

/** The colour word and its meaning, always together (never colour alone). */
export const VIGILANCE_WORDS: Record<SupportedLocale, Record<CrowdAlertFacts["vigilance"], string>> = {
  en: {
    GREEN: "Green: normal",
    YELLOW: "Yellow: busy",
    ORANGE: "Orange: very busy",
    RED: "Red: extremely crowded",
  },
  hi: { GREEN: "हरा: सामान्य", YELLOW: "पीला: भीड़", ORANGE: "नारंगी: बहुत भीड़", RED: "लाल: अत्यधिक भीड़" },
  ta: {
    GREEN: "பச்சை: இயல்பு",
    YELLOW: "மஞ்சள்: கூட்டம்",
    ORANGE: "ஆரஞ்சு: அதிக கூட்டம்",
    RED: "சிவப்பு: மிக அதிக கூட்டம்",
  },
  te: {
    GREEN: "ఆకుపచ్చ: సాధారణం",
    YELLOW: "పసుపు: రద్దీ",
    ORANGE: "నారింజ: అధిక రద్దీ",
    RED: "ఎరుపు: విపరీతమైన రద్దీ",
  },
};

function hourLabel(h: number, locale: SupportedLocale): string {
  return new Intl.DateTimeFormat(TAG[locale], { hour: "numeric", hour12: true, timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, 0, 1, h)),
  );
}

export function crowdAlertCopy(locale: SupportedLocale, f: CrowdAlertFacts): { title: string; body: string } {
  const day = new Intl.DateTimeFormat(TAG[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${f.localDate}T00:00:00Z`));
  const v = VIGILANCE_WORDS[locale][f.vigilance];
  const wait =
    typeof f.waitMin === "number" && typeof f.waitMax === "number" ? `${f.waitMin}–${f.waitMax}` : null;
  const hours =
    typeof f.fromHour === "number" && typeof f.toHour === "number"
      ? `${hourLabel(f.fromHour, locale)}–${hourLabel((f.toHour + 1) % 24, locale)}`
      : null;
  const fest = f.festival ? (f.festival[locale] ?? f.festival.en) : "";
  const demo = f.demo ? DEMO[locale] : "";
  const sim = f.demo
    ? {
        en: " (simulated demo data)",
        hi: " (सिम्युलेटेड डेमो डेटा)",
        ta: " (மாதிரித் தரவு)",
        te: " (డెమో అనుకరణ డేటా)",
      }[locale]
    : "";
  const gate = f.gateName ?? "";
  if (locale === "hi") {
    if (f.kind === "CROWD_RISING")
      return {
        title: `${demo}भीड़ चेतावनी (${v}) · ${f.templeName}`,
        body: `${gate ? `${gate} पर ` : ""}भीड़ बढ़ रही है${wait ? `; अभी प्रतीक्षा लगभग ${wait} मिनट` : ""}${sim}। अतिरिक्त समय लेकर चलें।`,
      };
    if (f.kind === "FESTIVAL_PEAK")
      return {
        title: `${demo}त्योहार की भीड़ (${v}) · ${fest}`,
        body: `${day} को ${f.templeName} में बहुत भीड़ की संभावना है। जल्दी पहुँचें, पानी साथ रखें।`,
      };
    return {
      title: `${demo}भीड़ पूर्वानुमान (${v}) · ${f.templeName}`,
      body: `${day}${hours ? `, ${hours}` : ""}: प्रतीक्षा लगभग ${f.waitMax ?? "?"} मिनट तक${sim}। पूर्वानुमान गलत भी हो सकता है।`,
    };
  }
  if (locale === "te") {
    if (f.kind === "CROWD_RISING")
      return {
        title: `${demo}రద్దీ హెచ్చరిక (${v}) · ${f.templeName}`,
        body: `${gate ? `${gate}: ` : ""}రద్దీ పెరుగుతోంది${wait ? `; ఇప్పుడు వేచి ఉండే సమయం సుమారు ${wait} నిమిషాలు` : ""}${sim}. అదనపు సమయం కేటాయించండి.`,
      };
    if (f.kind === "FESTIVAL_PEAK")
      return {
        title: `${demo}పండుగ రద్దీ (${v}) · ${fest}`,
        body: `${day}న ${f.templeName}లో భారీ రద్దీ ఉండే అవకాశం ఉంది. ముందుగానే చేరుకోండి, నీళ్లు తీసుకెళ్లండి.`,
      };
    return {
      title: `${demo}రద్దీ అంచనా (${v}) · ${f.templeName}`,
      body: `${day}${hours ? `, ${hours}` : ""}: వేచి ఉండే సమయం సుమారు ${f.waitMax ?? "?"} నిమిషాల వరకు${sim}. అంచనాలు తప్పు కావచ్చు.`,
    };
  }
  if (locale === "ta") {
    if (f.kind === "CROWD_RISING")
      return {
        title: `${demo}கூட்ட எச்சரிக்கை (${v}) · ${f.templeName}`,
        body: `${gate ? `${gate}: ` : ""}கூட்டம் அதிகரிக்கிறது${wait ? `; இப்போது காத்திருப்பு சுமார் ${wait} நிமிடம்` : ""}${sim}. கூடுதல் நேரம் ஒதுக்குங்கள்.`,
      };
    if (f.kind === "FESTIVAL_PEAK")
      return {
        title: `${demo}திருவிழாக் கூட்டம் (${v}) · ${fest}`,
        body: `${day} அன்று ${f.templeName} கோயிலில் பெரும் கூட்டம் எதிர்பார்க்கப்படுகிறது. முன்னதாக வாருங்கள், தண்ணீர் எடுத்து வாருங்கள்.`,
      };
    return {
      title: `${demo}கூட்ட முன்னறிவிப்பு (${v}) · ${f.templeName}`,
      body: `${day}${hours ? `, ${hours}` : ""}: காத்திருப்பு சுமார் ${f.waitMax ?? "?"} நிமிடம் வரை${sim}. முன்னறிவிப்பு தவறலாம்.`,
    };
  }
  if (f.kind === "CROWD_RISING")
    return {
      title: `${demo}Crowd alert (${v}) · ${f.templeName}`,
      body: `Crowd is rising${gate ? ` at ${gate}` : ""}${wait ? `; waiting now about ${wait} min` : ""}${sim}. Allow extra time.`,
    };
  if (f.kind === "FESTIVAL_PEAK")
    return {
      title: `${demo}Festival rush (${v}) · ${fest}`,
      body: `Very large crowds are likely at ${f.templeName} on ${day}. Arrive early and carry water.`,
    };
  return {
    title: `${demo}Crowd forecast (${v}) · ${f.templeName}`,
    body: `${day}${hours ? `, ${hours}` : ""}: waiting up to about ${f.waitMax ?? "?"} min${sim}. Forecasts can be wrong.`,
  };
}

// ---------- "Notify me when crowd is low" (R4, ADR-054) ----------

export interface CrowdLowFacts {
  templeName: string;
  source: "OBSERVED" | "STAFF_REPORTED" | "ESTIMATED" | "SIMULATED" | string;
  waitMin: number | null;
  waitMax: number | null;
  demo: boolean;
}

const LOW_SOURCE: Record<SupportedLocale, Record<string, string>> = {
  en: {
    OBSERVED: "counted at the gates",
    STAFF_REPORTED: "reported by temple staff",
    ESTIMATED: "estimated from the reported queue",
    SIMULATED: "simulated demo data, not real",
  },
  hi: {
    OBSERVED: "द्वारों पर गिनती",
    STAFF_REPORTED: "मंदिर कर्मचारियों द्वारा सूचित",
    ESTIMATED: "बताई गई कतार से अनुमान",
    SIMULATED: "सिम्युलेटेड डेमो डेटा, असली नहीं",
  },
  ta: {
    OBSERVED: "வாயில்களில் எண்ணப்பட்டது",
    STAFF_REPORTED: "கோயில் ஊழியர்கள் தெரிவித்தது",
    ESTIMATED: "தெரிவிக்கப்பட்ட வரிசையிலிருந்து மதிப்பீடு",
    SIMULATED: "மாதிரித் தரவு, உண்மையானது அல்ல",
  },
  te: {
    OBSERVED: "ద్వారాల వద్ద లెక్కించినది",
    STAFF_REPORTED: "ఆలయ సిబ్బంది తెలిపినది",
    ESTIMATED: "తెలిపిన క్యూ నుండి అంచనా",
    SIMULATED: "డెమో అనుకరణ డేటా, నిజం కాదు",
  },
};

/** "Crowd is low now" for someone who asked to be told; says where the reading came from (ADR-017). */
export function crowdLowCopy(locale: SupportedLocale, f: CrowdLowFacts): { title: string; body: string } {
  const demo = f.demo ? DEMO[locale] : "";
  const src = LOW_SOURCE[locale][f.source] ?? LOW_SOURCE.en[f.source] ?? "";
  const wait =
    f.waitMin === null || f.waitMax === null
      ? null
      : f.waitMin === f.waitMax
        ? `${f.waitMin}`
        : `${f.waitMin}–${f.waitMax}`;
  if (locale === "hi")
    return {
      title: `${demo}अभी भीड़ कम है · ${f.templeName}`,
      body: `${wait ? `प्रतीक्षा लगभग ${wait} मिनट; ` : ""}${src}। जाने का अच्छा समय है, पर प्रवेश की गारंटी नहीं।`,
    };
  if (locale === "ta")
    return {
      title: `${demo}இப்போது கூட்டம் குறைவு · ${f.templeName}`,
      body: `${wait ? `காத்திருப்பு சுமார் ${wait} நிமிடம்; ` : ""}${src}. செல்ல நல்ல நேரம், ஆனால் நுழைவுக்கு உத்தரவாதம் இல்லை.`,
    };
  if (locale === "te")
    return {
      title: `${demo}ఇప్పుడు రద్దీ తక్కువ · ${f.templeName}`,
      body: `${wait ? `వేచి ఉండే సమయం సుమారు ${wait} నిమిషాలు; ` : ""}${src}. వెళ్ళడానికి మంచి సమయం, కానీ ప్రవేశానికి హామీ లేదు.`,
    };
  return {
    title: `${demo}Crowd is low now · ${f.templeName}`,
    body: `${wait ? `About ${wait} min wait; ` : ""}${src}. A good time to go, though entry is not guaranteed.`,
  };
}
