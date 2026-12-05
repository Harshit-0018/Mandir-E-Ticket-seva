import type { NaradIntent, SupportedLocale } from "@mds/contracts";

/**
 * Narad ji's question understanding (ADR-040): keyword rules in English, Hindi and Hinglish, so it works
 * offline from any model and never invents an answer. Pure and unit-tested.
 */
const RULES: [NaradIntent, RegExp][] = [
  ["MY_BOOKINGS", /\b(my|meri|mera)\s+(booking|bookings|ticket|tickets|pass)\b|मेरी बुकिंग|मेरा टिकट|मेरी टिकट/],
  [
    "BEST_TIME",
    /\b(best|good|right|ideal)\s+(time|day|slot)|less\s+crowd|least\s+crowd|kam\s+bheed|kab\s+jaa?(e|y|u)n?\b|kab\s+jana|when\s+(should|to)\s+(i\s+)?(go|visit)|सबसे अच्छा समय|कम भीड़|कब जा/,
  ],
  [
    "CROWD",
    /\b(crowd|crowded|rush|busy|queue|line|wait|waiting|bheed|bhid|bheer)\b|भीड़|भीड|कतार|लाइन|इंतज़ार|इंतजार|प्रतीक्षा/,
  ],
  [
    "TIMINGS",
    /\b(timing|timings|time|open|opens|opening|close|closes|closing|hours|aarti|darshan\s+time|khul|khulta|khulega|band)\b|समय|खुल|बंद|आरती|टाइम/,
  ],
  ["BOOKING", /\b(book|booking|ticket|tickets|slot|reserve|online\s+darshan|pass)\b|बुक|बुकिंग|टिकट|पास|स्लॉट/],
  [
    "DRESS",
    /\b(dress|wear|clothes|clothing|attire|saree|dhoti|kapde|kapda|pehen|pehne)\b|कपड़े|कपडे|पहन|पोशाक|ड्रेस/,
  ],
  [
    "RULES",
    /\b(rule|rules|allowed|allow|permitted|mobile|phone|camera|bag|bags|prohibited|niyam)\b|नियम|मोबाइल|कैमरा|अनुमति|मना/,
  ],
  [
    "ACCESSIBILITY",
    /\b(wheelchair|elderly|old\s+age|senior|seniors|disabled|disability|handicap|lift|stairs|steps|walk|walking|buzurg|budhe|divyang)\b|बुजुर्ग|बुज़ुर्ग|व्हीलचेयर|वरिष्ठ|सीढ़ि|सीढी|दिव्यांग|चलना|पैदल/,
  ],
  [
    "FACILITIES",
    /\b(toilet|toilets|washroom|bathroom|water|food|prasad|prasadam|locker|cloak|footwear|shoes|parking|facility|facilities|rest)\b|शौचालय|पानी|भोजन|प्रसाद|लॉकर|जूते|चप्पल|पार्किंग|सुविधा/,
  ],
  [
    "DIRECTIONS",
    /\b(reach|route|directions|direction|how\s+to\s+go|how\s+do\s+i\s+get|address|where\s+is|location|map|station|airport|kaise\s+pahunch|kaise\s+jaye)\b|कैसे पहुं|कैसे जाएं|पता|रास्ता|कहां है|कहाँ है|स्टेशन|हवाई अड्डा/,
  ],
  [
    "FESTIVALS",
    /\b(festival|festivals|utsav|tyohar|parv|mela|celebration|diwali|deepavali|holi|navratri|navaratri|shivratri|shivaratri|janmashtami|ganesh|ganpati|dussehra|dasara|rath\s*yatra|sankranti|ekadashi|ekadasi|onam|pongal|chhath|rakhi|ambubachi|purnima)\b|त्योहार|त्यौहार|उत्सव|पर्व|मेला|दिवाली|दीपावली|होली|नवरात्र|शिवरात्रि|जन्माष्टमी|गणेश|दशहरा|रथ यात्रा|संक्रांति|एकादशी|पूर्णिमा|छठ/,
  ],
  [
    "ABOUT",
    /\b(about|history|story|significance|tell\s+me|who\s+is|deity|importance)\b|बारे में|इतिहास|कहानी|महत्व|कौन/,
  ],
  ["HELP", /\b(help|what\s+can\s+you|madad|sahayata)\b|मदद|सहायता|क्या कर सकते/],
  [
    "GREETING",
    /^\s*(hi|hello|hey|namaste|namaskar|pranam|jai\s+shri\s+\w+|radhe\s+radhe|ram\s+ram|good\s+(morning|evening))\b|^\s*(नमस्ते|नमस्कार|प्रणाम|राम राम|जय श्री|राधे राधे)/,
  ],
];

export interface Understood {
  intents: NaradIntent[];
  locale: SupportedLocale;
  /** 0 = today, 1 = tomorrow, or null when no day was mentioned. */
  dayOffset: number | null;
  year: number | null;
  normalized: string;
}

const DEVANAGARI = /[ऀ-ॿ]/;

export function understand(question: string, preferred: SupportedLocale): Understood {
  const normalized = question
    .toLowerCase()
    .replace(/[?!.,;:'"()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const intents = RULES.filter(([, re]) => re.test(normalized)).map(([i]) => i);
  // "Best time" questions mention crowds too; answer them as one thing.
  const set = new Set(intents);
  if (set.has("BEST_TIME")) {
    set.delete("CROWD");
    // "Best time to visit" is not a question about opening hours.
    if (!/\b(open|opens|close|closes|khul\w*|band|aarti|hours)\b|खुल|बंद|आरती/.test(normalized))
      set.delete("TIMINGS");
  }
  const ordered = [...set];
  const dayOffset = /\b(tomorrow|kal)\b|कल/.test(normalized)
    ? 1
    : /\b(today|aaj|now|abhi|right\s+now)\b|आज|अभी/.test(normalized)
      ? 0
      : null;
  const y = /\b(2026|2027|2028)\b/.exec(normalized);
  return {
    intents: ordered,
    locale: DEVANAGARI.test(question) ? "hi" : preferred,
    dayOffset,
    year: y ? Number(y[1]) : null,
    normalized,
  };
}

/** Everyday names for the real temples (English, Hindi, city names), to find the temple in a question. */
export const TEMPLE_ALIASES: Record<string, string[]> = {
  "kashi-vishwanath-temple-varanasi": [
    "kashi",
    "vishwanath",
    "vishvanath",
    "varanasi",
    "banaras",
    "benares",
    "काशी",
    "विश्वनाथ",
    "वाराणसी",
    "बनारस",
  ],
  "tirumala-venkateswara-temple": [
    "tirumala",
    "tirupati",
    "balaji",
    "venkateswara",
    "venkateshwara",
    "srivari",
    "तिरुपति",
    "तिरुमला",
    "बालाजी",
    "वेंकटेश्वर",
  ],
  "vaishno-devi-shrine-katra": ["vaishno", "vaishnodevi", "katra", "mata rani", "वैष्णो", "कटरा", "माता रानी"],
  "siddhivinayak-temple-mumbai": [
    "siddhivinayak",
    "siddhi vinayak",
    "prabhadevi",
    "सिद्धिविनायक",
    "सिद्धि विनायक",
  ],
  "shirdi-sai-baba-samadhi-mandir": ["shirdi", "sai baba", "saibaba", "शिरडी", "साईं", "साई बाबा"],
  "jagannath-temple-puri": ["jagannath", "puri", "जगन्नाथ", "पुरी"],
  "meenakshi-amman-temple-madurai": ["meenakshi", "minakshi", "madurai", "मीनाक्षी", "मदुरै"],
  "somnath-temple-prabhas-patan": ["somnath", "prabhas", "सोमनाथ"],
  "mahakaleshwar-jyotirlinga-ujjain": ["mahakal", "mahakaleshwar", "ujjain", "महाकाल", "महाकालेश्वर", "उज्जैन"],
  "guruvayur-sree-krishna-temple": ["guruvayur", "guruvayoor", "गुरुवायूर"],
  "sabarimala-sree-dharma-sastha-temple": ["sabarimala", "ayyappa", "ayyappan", "सबरीमाला", "अयप्पा"],
  "ramanathaswamy-temple-rameswaram": ["rameswaram", "rameshwaram", "ramanathaswamy", "रामेश्वरम"],
  "dwarkadhish-temple-dwarka": ["dwarka", "dwarkadhish", "dwarakadhish", "द्वारका", "द्वारकाधीश"],
  "kamakhya-temple-guwahati": ["kamakhya", "guwahati", "कामाख्या", "गुवाहाटी"],
  "banke-bihari-temple-vrindavan": [
    "banke bihari",
    "bankey bihari",
    "bihari ji",
    "vrindavan",
    "vrindaban",
    "बांके बिहारी",
    "बिहारी जी",
    "वृंदावन",
  ],
};

/** Finds the temple a question is about; `names` are the published temples (slug → name). */
export function findTemple(normalized: string, names: Map<string, string>): string | null {
  let best: { slug: string; score: number } | null = null;
  for (const [slug, name] of names) {
    const words = [
      ...(TEMPLE_ALIASES[slug] ?? []),
      ...name
        .toLowerCase()
        .split(/[\s,()-]+/)
        .filter((w) => w.length >= 5 && !GENERIC.has(w)),
    ];
    const score = words.reduce((s, w) => (normalized.includes(w.toLowerCase()) ? s + w.length : s), 0);
    if (score > 0 && (!best || score > best.score)) best = { slug, score };
  }
  return best?.slug ?? null;
}

const GENERIC = new Set([
  "temple",
  "mandir",
  "shrine",
  "sree",
  "shree",
  "swamy",
  "devasthanam",
  "jyotirlinga",
]);
