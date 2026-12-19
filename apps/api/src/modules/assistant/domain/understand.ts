import type { NaradIntent, SupportedLocale } from "@mds/contracts";

/**
 * Narad ji's question understanding (ADR-040): keyword rules in English, Hindi, Hinglish and Tamil, so it works
 * offline from any model and never invents an answer. Tamil added in R2 (ADR-041). Pure and unit-tested.
 */
const RULES: [NaradIntent, RegExp][] = [
  [
    "TRIP",
    /\b(trip|tour|itinerary|plan|planning|planner|yatra|pilgrimage|journey|route\s+for|visit\s+both)\b|यात्रा|योजना|प्लान|टूर|तीर्थ|பயண|சுற்றுலா|திட்ட|யாத்திரை|యాత్ర|పర్యటన|ప్రణాళిక|ప్లాన్/,
  ],
  [
    "MY_BOOKINGS",
    /\b(my|meri|mera)\s+(booking|bookings|ticket|tickets|pass)\b|मेरी बुकिंग|मेरा टिकट|मेरी टिकट|என் முன்பதிவு|எனது முன்பதிவு|என் டிக்கெட்|எனது டிக்கெட்|నా బుకింగ్|నా టికెట్/,
  ],
  [
    "BEST_TIME",
    /\b(best|good|right|ideal)\s+(time|day|slot)|less\s+crowd|least\s+crowd|kam\s+bheed|kab\s+jaa?(e|y|u)n?\b|kab\s+jana|when\s+(should|to)\s+(i\s+)?(go|visit)|सबसे अच्छा समय|कम भीड़|कब जा|சிறந்த நேர|கூட்டம் குறை|கூட்டமில்லா|கூட்டம் இல்லா|எப்போது போக|எப்போது செல்|எந்த நேரத்தில் (?:போக|செல்)|வரிசையில் நிற்காமல்|ఉత్తమ సమయం|మంచి సమయం|రద్దీ తక్కువ|తక్కువ రద్దీ|ఎప్పుడు వెళ్ల/,
  ],
  [
    "CROWD",
    /\b(crowd|crowded|rush|busy|queue|line|wait|waiting|bheed|bhid|bheer)\b|भीड़|भीड|कतार|लाइन|इंतज़ार|इंतजार|प्रतीक्षा|கூட்ட|நெரிசல|வரிசை|காத்திரு|రద్దీ|జనం|క్యూ|వేచి|వరుస/,
  ],
  [
    "TIMINGS",
    /\b(timing|timings|time|open|opens|opening|close|closes|closing|hours|aarti|darshan\s+time|khul|khulta|khulega|band)\b|समय|खुल|बंद|आरती|टाइम|நேரம்|நேரத்|நேரங்க|திறக்|திறந்|திறப்பு|மூடு|மூடப்|ஆரத்தி|సమయం|సమయాలు|వేళలు|తెరుస్తా|తెరిచి|మూసి|మూసే|హారతి|టైమ్/,
  ],
  [
    "BOOKING",
    /\b(book|booking|ticket|tickets|slot|reserve|online\s+darshan|pass)\b|बुक|बुकिंग|टिकट|पास|स्लॉट|முன்பதிவு|டிக்கெட்|புக்கிங்|பதிவு செய்|బుక్|బుకింగ్|టికెట్|పాస్|స్లాట్/,
  ],
  [
    "DRESS",
    /\b(dress|wear|clothes|clothing|attire|saree|dhoti|kapde|kapda|pehen|pehne)\b|कपड़े|कपडे|पहन|पोशाक|ड्रेस|உடை|ஆடை|அணிய|அணிவ|வேட்டி|புடவை|దుస్తు|బట్టలు|ధరించ|చీర|పంచె/,
  ],
  [
    "RULES",
    /\b(rule|rules|allowed|allow|permitted|mobile|phone|camera|bag|bags|prohibited|niyam)\b|नियम|मोबाइल|कैमरा|अनुमति|मना|விதி|அனுமதி|கைபேசி|மொபைல்|கேமரா|నియమ|అనుమతి|మొబైల్|ఫోన్|కెమెరా|నిషేధ/,
  ],
  [
    "ACCESSIBILITY",
    /\b(wheelchair|elderly|old\s+age|senior|seniors|disabled|disability|handicap|lift|stairs|steps|walk|walking|buzurg|budhe|divyang)\b|बुजुर्ग|बुज़ुर्ग|व्हीलचेयर|वरिष्ठ|सीढ़ि|सीढी|दिव्यांग|चलना|पैदल|முதியோ|முதியவ|வயதான|மூத்த குடிமக்க|சக்கர நாற்காலி|மாற்றுத்திறனாளி|படிக்கட்டு|படிகள|நடக்க|వృద్ధ|పెద్దవాళ్ల|వీల్‌చైర్|దివ్యాంగ|మెట్లు|నడవ/,
  ],
  [
    "FACILITIES",
    /\b(toilet|toilets|washroom|bathroom|water|food|prasad|prasadam|lockers?|cloakroom|cloak|luggage|baggage|footwear|shoes|parking|facility|facilities|rest)\b|\b(?:samaa?n|saamaa?n|bags?)\b.{0,42}\b(?:kahan|kahaan|rakh\w*|chhod\w*|chod\w*|stor\w*|leav\w*)\b|\b(?:leave|store|keep)\b.{0,26}\bbags?\b|सामान.{0,36}(?:रख|छोड़|कहाँ)|பொருட்களை வைக்க|లగేజీ|शौचालय|पानी|भोजन|प्रसाद|लॉकर|जूते|चप्पल|पार्किंग|सुविधा|கழிப்பறை|குடிநீர்|தண்ணீர்|உணவு|அன்னதானம்|பிரசாத|லாக்கர்|காலணி|வாகன நிறுத்த|பார்க்கிங்|வசதி|మరుగుదొడ్|టాయిలెట్|తాగునీ|నీళ్ల|భోజన|అన్నదాన|ప్రసాద|లాకర్|చెప్పుల|పార్కింగ్|సౌకర్య|వసతి/,
  ],
  [
    "DIRECTIONS",
    /\b(reach|route|directions|direction|how\s+to\s+go|how\s+do\s+i\s+get|address|where\s+is|location|map|station|airport|kaise\s+pahunch|kaise\s+jaye)\b|कैसे पहुं|कैसे जाएं|पता|रास्ता|कहां है|कहाँ है|स्टेशन|हवाई अड्डा|எப்படி செல்|எப்படிப் போ|எப்படி போ|முகவரி|எங்கே|செல்லும் வழி|ரயில் நிலைய|விமான நிலைய|ఎలా వెళ్ల|ఎలా చేరు|చిరునామా|ఎక్కడ ఉంది|దారి|రైల్వే స్టేషన్|విమానాశ్రయ/,
  ],
  [
    "FESTIVALS",
    /\b(festival|festivals|utsav|tyohar|parv|mela|celebration|diwali|deepavali|holi|navratri|navaratri|shivratri|shivaratri|janmashtami|ganesh|ganpati|dussehra|dasara|rath\s*yatra|sankranti|ekadashi|ekadasi|onam|pongal|chhath|rakhi|ambubachi|purnima)\b|त्योहार|त्यौहार|उत्सव|पर्व|मेला|दिवाली|दीपावली|होली|नवरात्र|शिवरात्रि|जन्माष्टमी|गणेश|दशहरा|रथ यात्रा|संक्रांति|एकादशी|पूर्णिमा|छठ|திருவிழா|பண்டிகை|உற்சவ|தீபாவளி|பொங்க|நவராத்திரி|சிவராத்திரி|சதுர்த்தி|ஏகாதசி|கார்த்திகை|ஓண|ஜெயந்தி|பௌர்ணமி|சங்கராந்தி|పండుగ|ఉత్సవ|దీపావళి|హోలీ|నవరాత్రి|శివరాత్రి|చవితి|దసరా|సంక్రాంతి|ఏకాదశి|పౌర్ణమి|జయంతి|ఉగాది|బ్రహ్మోత్సవ/,
  ],
  [
    "ABOUT",
    /\b(about|history|story|significance|tell\s+me|who\s+is|deity|importance)\b|बारे में|इतिहास|कहानी|महत्व|कौन|பற்றி|வரலா|முக்கியத்துவ|గురించి|చరిత్ర|కథ|ప్రాముఖ్యత/,
  ],
  [
    "HELP",
    /\b(help|what\s+can\s+you|madad|sahayata)\b|मदद|सहायता|क्या कर सकते|உதவி|என்ன செய்ய முடியும்|సహాయం|ఏం చేయగలవు/,
  ],
  [
    "GREETING",
    /^\s*(hi|hello|hey|namaste|namaskar|pranam|jai\s+shri\s+\w+|radhe\s+radhe|ram\s+ram|good\s+(morning|evening))\b|^\s*(नमस्ते|नमस्कार|प्रणाम|राम राम|जय श्री|राधे राधे|வணக்கம்|நமஸ்காரம்|ஓம் நமசிவாய|கோவிந்தா|నమస్కారం|నమస్తే|జై శ్రీ|గోవిందా|ఓం నమః శివాయ)/,
  ],
];

/** True if the text mentions a festival (used to ignore festival words that are part of a temple's name). */
export function mentionsFestival(text: string): boolean {
  return RULES.find(([i]) => i === "FESTIVALS")![1].test(text);
}

export interface Understood {
  intents: NaradIntent[];
  locale: SupportedLocale;
  /** Days from today, or null when no day was mentioned. */
  dayOffset: number | null;
  year: number | null;
  /** A month named in the question: a calendar month (0 = January) or this/next month. */
  month: { index: number } | { offset: 0 | 1 } | null;
  /** Dates for a trip: "10 to 14 March", "March 10-14", "15 Dec", "for 4 days", "next week". */
  range: TripRange;
  normalized: string;
}

export interface TripRange {
  from: { month: number; day: number } | null;
  to: { month: number; day: number } | null;
  days: number | null;
  /** Days from today when the start was given relatively ("tomorrow", "next week"). */
  startOffset: number | null;
}

const MONTH_WORDS: [string, number][] = [
  ["january", 0],
  ["jan", 0],
  ["जनवरी", 0],
  ["ஜனவரி", 0],
  ["february", 1],
  ["feb", 1],
  ["फ़रवरी", 1],
  ["फरवरी", 1],
  ["பிப்ரவரி", 1],
  ["march", 2],
  ["mar", 2],
  ["मार्च", 2],
  ["மார்ச்", 2],
  ["april", 3],
  ["apr", 3],
  ["अप्रैल", 3],
  ["ஏப்ரல்", 3],
  ["may", 4],
  ["मई", 4],
  ["மே", 4],
  ["june", 5],
  ["jun", 5],
  ["जून", 5],
  ["ஜூன்", 5],
  ["july", 6],
  ["jul", 6],
  ["जुलाई", 6],
  ["ஜூலை", 6],
  ["august", 7],
  ["aug", 7],
  ["अगस्त", 7],
  ["ஆகஸ்ட்", 7],
  ["september", 8],
  ["sept", 8],
  ["sep", 8],
  ["सितंबर", 8],
  ["सितम्बर", 8],
  ["செப்டம்பர்", 8],
  ["october", 9],
  ["oct", 9],
  ["अक्टूबर", 9],
  ["अक्तूबर", 9],
  ["அக்டோபர்", 9],
  ["november", 10],
  ["nov", 10],
  ["नवंबर", 10],
  ["नवम्बर", 10],
  ["நவம்பர்", 10],
  ["december", 11],
  ["dec", 11],
  ["दिसंबर", 11],
  ["दिसम्बर", 11],
  ["டிசம்பர்", 11],
  ["జనవరి", 0],
  ["ఫిబ్రవరి", 1],
  ["మార్చి", 2],
  ["ఏప్రిల్", 3],
  ["మే", 4],
  ["జూన్", 5],
  ["జూలై", 6],
  ["ఆగస్టు", 7],
  ["సెప్టెంబర్", 8],
  ["అక్టోబర్", 9],
  ["నవంబర్", 10],
  ["డిసెంబర్", 11],
];
const M = `(${[...MONTH_WORDS]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([w]) => w)
  .join("|")})`;
const D = String.raw`(\d{1,2})(?:st|nd|rd|th)?`;
const SEP = String.raw`\s*(?:-|–|to|till|until|and|से|तक|முதல்|வரை|నుంచి|నుండి|వరకు)\s*`;
const monthIndex = (w: string) => MONTH_WORDS.find(([x]) => x === w)?.[1] ?? 0;
const validDay = (d: number) => d >= 1 && d <= 31;

export function rangeOf(text: string): TripRange {
  const r: TripRange = { from: null, to: null, days: null, startOffset: null };
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`${D}\\s+(?:of\\s+)?${M}${SEP}${D}\\s+(?:of\\s+)?${M}`).exec(text))) {
    r.from = { day: Number(m[1]), month: monthIndex(m[2]!) };
    r.to = { day: Number(m[3]), month: monthIndex(m[4]!) };
  } else if ((m = new RegExp(`${D}${SEP}${D}\\s+(?:of\\s+)?${M}`).exec(text))) {
    r.from = { day: Number(m[1]), month: monthIndex(m[3]!) };
    r.to = { day: Number(m[2]), month: monthIndex(m[3]!) };
  } else if ((m = new RegExp(`${M}\\s+${D}${SEP}${D}(?!\\d)`).exec(text))) {
    r.from = { day: Number(m[2]), month: monthIndex(m[1]!) };
    r.to = { day: Number(m[3]), month: monthIndex(m[1]!) };
  } else if ((m = new RegExp(`${D}\\s+(?:of\\s+)?${M}(?![a-z])`).exec(text))) {
    r.from = { day: Number(m[1]), month: monthIndex(m[2]!) };
  } else if ((m = new RegExp(`${M}\\s+${D}(?!\\d)`).exec(text))) {
    r.from = { day: Number(m[2]), month: monthIndex(m[1]!) };
  }
  if (r.from && !validDay(r.from.day)) r.from = null;
  if (r.to && !validDay(r.to.day)) r.to = null;
  const days = /(\d{1,2})\s*(?:days?|din|दिन|நாள்|நாட்கள்)/.exec(text);
  if (days) r.days = Math.min(14, Math.max(1, Number(days[1])));
  if (!r.from) {
    if (/\bnext\s+week\b|agle\s+hafte|अगले हफ्ते|अगले सप्ताह|அடுத்த வாரம்/.test(text)) r.startOffset = 7;
    else if (/\b(day after tomorrow|parso|parson)\b|परसों/.test(text)) r.startOffset = 2;
    else if (/\b(tomorrow|kal)\b|कल|நாளை|రేపు/.test(text)) r.startOffset = 1;
    else if (/\b(today|aaj)\b|आज|இன்று/.test(text)) r.startOffset = 0;
  }
  return r;
}

const MONTHS: RegExp[] = [
  /\b(january|jan)\b|जनवरी|ஜனவரி|జనవరి/,
  /\b(february|feb)\b|फ़रवरी|फरवरी|பிப்ரவரி|ఫిబ్రవరి/,
  /\b(march|mar)\b|मार्च|மார்ச்|మార్చి/,
  /\b(april|apr)\b|अप्रैल|ஏப்ரல்|ఏప్రిల్/,
  // "May" only with "in"/"of"/a year: "may I…" is not a month.
  /\b(in|of|during)\s+may\b|\bmay\s+20\d\d\b|मई|மே மாத|మే నెల/,
  /\b(june|jun)\b|जून|ஜூன்|జూన్/,
  /\b(july|jul)\b|जुलाई|ஜூலை|జూలై/,
  /\b(august|aug)\b|अगस्त|ஆகஸ்ட்|ఆగస్టు/,
  /\b(september|sept|sep)\b|सितंबर|सितम्बर|செப்டம்பர்|సెప్టెంబర్/,
  /\b(october|oct)\b|अक्टूबर|अक्तूबर|அக்டோபர்|అక్టోబర్/,
  /\b(november|nov)\b|नवंबर|नवम्बर|நவம்பர்|నవంబర్/,
  /\b(december|dec)\b|दिसंबर|दिसम्बर|டிசம்பர்|డిసెంబర్/,
];

function monthOf(text: string): Understood["month"] {
  if (/\bnext\s+month\b|agle\s+mahine|अगले महीने|अगला महीना|அடுத்த மாத|వచ్చే నెల/.test(text)) return { offset: 1 };
  if (/\bthis\s+month\b|is\s+mahine|इस महीने|इस माह|இந்த மாத|ఈ నెల/.test(text)) return { offset: 0 };
  const i = MONTHS.findIndex((re) => re.test(text));
  return i >= 0 ? { index: i } : null;
}

const DEVANAGARI = /[ऀ-ॿ]/;
const TAMIL = /[\u0B80-\u0BFF]/;
const TELUGU = /[\u0C00-\u0C7F]/;

export function understand(question: string, preferred: SupportedLocale): Understood {
  const normalized = question
    .toLowerCase()
    .replace(/\b(kashee|kaashi|kasi|kashii)\b/g, "kashi")
    .replace(/\b(tirupathi|thirupathi|thirupati)\b/g, "tirupati")
    .replace(/\b(bheedh|bhidh|bheeed)\b/g, "bheed")
    .replace(/\b(timngs|timimgs|tymings)\b/g, "timings")
    .replace(/[?!.,;:'"()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const intents = RULES.filter(([, re]) => re.test(normalized)).map(([i]) => i);
  // "Best time" questions mention crowds too; answer them as one thing.
  const set = new Set(intents);
  // A requested break changes the itinerary. A rest area is a facility.
  if (
    /\b(extra rest|rest breaks?)\b/.test(normalized) &&
    !RULES.some(
      ([intent, re]) =>
        intent === "FACILITIES" && re.test(normalized.replace(/\b(extra rest|rest breaks?)\b/g, "")),
    )
  )
    set.delete("FACILITIES");
  if (set.has("BEST_TIME")) {
    set.delete("CROWD");
    // "Best time to visit" is not a question about opening hours.
    if (
      !/\b(open|opens|close|closes|khul\w*|band|aarti|hours)\b|खुल|बंद|आरती|திற|மூடு|மூடப்|ஆரத்தி|తెరుస్తా|తెరిచి|మూసి|హారతి/.test(
        normalized,
      )
    )
      set.delete("TIMINGS");
  }
  const ordered = [...set];
  const dayOffset = /\b(day after tomorrow|parso|parson)\b|परसों/.test(normalized)
    ? 2
    : /\b(tomorrow|kal)\b|कल|நாளை|రేపు/.test(normalized)
      ? 1
      : /\b(today|aaj|now|abhi|right\s+now)\b|आज|अभी|இன்று|இன்றைய|இப்போது|இப்பொழுது|ఈ రోజు|ఈరోజు|ఇప్పుడు/.test(
            normalized,
          )
        ? 0
        : null;
  const y = /\b(2026|2027|2028)\b/.exec(normalized);
  return {
    intents: ordered,
    // Answer in the script the question was written in.
    locale: DEVANAGARI.test(question)
      ? "hi"
      : TAMIL.test(question)
        ? "ta"
        : TELUGU.test(question)
          ? "te"
          : preferred,
    dayOffset,
    year: y ? Number(y[1]) : null,
    month: monthOf(normalized),
    range: rangeOf(normalized),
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
    "காசி",
    "விஸ்வநாத",
    "வாரணாசி",
    "కాశీ",
    "విశ్వనాథ",
    "వారణాసి",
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
    "திருப்பதி",
    "திருமலை",
    "ஏழுமலையா",
    "வெங்கடேஸ்வர",
    "பாலாஜி",
    "తిరుమల",
    "తిరుపతి",
    "వెంకటేశ్వర",
    "శ్రీవారి",
  ],
  "vaishno-devi-shrine-katra": [
    "vaishno",
    "vaishnodevi",
    "katra",
    "mata rani",
    "वैष्णो",
    "कटरा",
    "माता रानी",
    "வைஷ்ணோ",
  ],
  "siddhivinayak-temple-mumbai": [
    "siddhivinayak",
    "siddhi vinayak",
    "prabhadevi",
    "सिद्धिविनायक",
    "सिद्धि विनायक",
    "சித்திவிநாயக",
  ],
  "shirdi-sai-baba-samadhi-mandir": [
    "shirdi",
    "sai baba",
    "saibaba",
    "शिरडी",
    "साईं",
    "साई बाबा",
    "ஷிர்டி",
    "சாய்பாபா",
    "சாயிபாபா",
    "షిర్డీ",
    "సాయిబాబా",
  ],
  "jagannath-temple-puri": ["jagannath", "puri", "जगन्नाथ", "पुरी", "ஜகந்நாத", "பூரி"],
  "meenakshi-amman-temple-madurai": [
    "meenakshi",
    "minakshi",
    "madurai",
    "मीनाक्षी",
    "मदुरै",
    "மீனாட்சி",
    "மதுரை",
    "మీనాక్షి",
    "మధురై",
  ],
  "somnath-temple-prabhas-patan": ["somnath", "prabhas", "सोमनाथ", "சோமநாத", "సోమనాథ్"],
  "mahakaleshwar-jyotirlinga-ujjain": [
    "mahakal",
    "mahakaleshwar",
    "ujjain",
    "महाकाल",
    "महाकालेश्वर",
    "उज्जैन",
    "மகாகாள",
    "உஜ்ஜை",
  ],
  "guruvayur-sree-krishna-temple": ["guruvayur", "guruvayoor", "गुरुवायूर", "குருவாயூ"],
  "sabarimala-sree-dharma-sastha-temple": [
    "sabarimala",
    "ayyappa",
    "ayyappan",
    "सबरीमाला",
    "अयप्पा",
    "சபரிமலை",
    "ஐயப்ப",
  ],
  "ramanathaswamy-temple-rameswaram": [
    "rameswaram",
    "rameshwaram",
    "ramanathaswamy",
    "रामेश्वरम",
    "ராமேஸ்வர",
    "ராமநாதசுவாமி",
  ],
  "dwarkadhish-temple-dwarka": [
    "dwarka",
    "dwarkadhish",
    "dwarakadhish",
    "द्वारका",
    "द्वारकाधीश",
    "துவாரகை",
    "துவாரகா",
  ],
  "kamakhya-temple-guwahati": ["kamakhya", "guwahati", "कामाख्या", "गुवाहाटी", "காமாக்யா"],
  "banke-bihari-temple-vrindavan": [
    "banke bihari",
    "bankey bihari",
    "bihari ji",
    "vrindavan",
    "vrindaban",
    "बांके बिहारी",
    "बिहारी जी",
    "वृंदावन",
    "பிருந்தாவ",
  ],
  "shri-ram-janmabhoomi-mandir-ayodhya": [
    "ayodhya",
    "ram mandir",
    "ram lalla",
    "ramlalla",
    "janmabhoomi",
    "अयोध्या",
    "राम मंदिर",
    "रामलला",
    "राम लला",
    "அயோத்தி",
    "ராமர் கோயில்",
    "అయోధ్య",
    "రామ మందిర",
  ],
  "baba-baidyanath-dham-deoghar": [
    "baidyanath",
    "baidhyanath",
    "vaidyanath",
    "baba dham",
    "babadham",
    "deoghar",
    "बैद्यनाथ",
    "वैद्यनाथ",
    "बाबा धाम",
    "देवघर",
    "வைத்தியநாத",
    "தேவ்கர்",
  ],
  "kedarnath-temple": ["kedarnath", "kedar", "केदारनाथ", "केदार", "கேதார்நாத", "కేదార్‌నాథ్", "కేదారనాథ"],
  "badrinath-temple": [
    "badrinath",
    "badri",
    "badrinarayan",
    "बद्रीनाथ",
    "बदरीनाथ",
    "बद्री",
    "பத்ரிநாத",
    "బద్రీనాథ్",
  ],
  "omkareshwar-jyotirlinga": [
    "omkareshwar",
    "onkareshwar",
    "omkar",
    "ओंकारेश्वर",
    "ओमकारेश्वर",
    "ஓம்காரேஷ்வர",
    "ஓம்காரேஸ்வர",
  ],
  "trimbakeshwar-jyotirlinga-nashik": [
    "trimbakeshwar",
    "trimbak",
    "tryambakeshwar",
    "त्र्यंबकेश्वर",
    "त्र्यम्बकेश्वर",
    "त्रयंबकेश्वर",
    "திரிம்பகேஷ்வர",
    "திரியம்பகேஸ்வர",
  ],
  "srisailam-mallikarjuna-temple": [
    "srisailam",
    "srisaila",
    "mallikarjun",
    "श्रीशैलम",
    "मल्लिकार्जुन",
    "ஸ்ரீசைலம்",
    "மல்லிகார்ஜுன",
    "శ్రీశైలం",
    "మల్లికార్జున",
  ],
  "sree-padmanabhaswamy-temple-thiruvananthapuram": [
    "padmanabha",
    "padmanabhaswamy",
    "trivandrum",
    "thiruvananthapuram",
    "पद्मनाभ",
    "तिरुवनंतपुरम",
    "பத்மநாப",
    "திருவனந்தபுர",
  ],
  "sri-ranganathaswamy-temple-srirangam": [
    "srirangam",
    "ranganatha",
    "ranganathaswamy",
    "रंगनाथ",
    "श्रीरंगम",
    "ஸ்ரீரங்க",
    "திருவரங்க",
    "ரங்கநாத",
    "శ్రీరంగం",
    "రంగనాథ",
  ],
  "kanaka-durga-temple-vijayawada": [
    "kanaka durga",
    "kanakadurga",
    "vijayawada",
    "indrakeeladri",
    "कनक दुर्गा",
    "विजयवाड़ा",
    "கனக துர்கா",
    "கனகதுர்கா",
    "விஜயவாடா",
    "కనకదుర్గ",
    "కనక దుర్గ",
    "విజయవాడ",
    "ఇంద్రకీలాద్రి",
  ],
  "dakshineswar-kali-temple-kolkata": ["dakshineswar", "dakshineshwar", "दक्षिणेश्वर", "தட்சிணேஸ்வர"],
  "tulja-bhavani-temple-tuljapur": [
    "tulja bhavani",
    "tuljabhavani",
    "tuljapur",
    "तुलजा भवानी",
    "तुळजा भवानी",
    "तुलजापुर",
    "துல்ஜா பவானி",
  ],
  "swaminarayan-akshardham-delhi": ["akshardham", "अक्षरधाम", "அக்ஷர்தாம்"],
  "ambaji-mata-temple": ["ambaji", "amba ji", "arasuri", "अंबाजी", "अम्बाजी", "அம்பாஜி"],
  "shrinathji-temple-nathdwara": [
    "shrinathji",
    "shreenathji",
    "nathdwara",
    "श्रीनाथजी",
    "नाथद्वारा",
    "ஸ்ரீநாத்ஜி",
    "நாத்துவாரா",
  ],
  "vitthal-rukmini-mandir-pandharpur": [
    "pandharpur",
    "vitthal",
    "vithoba",
    "vitthala",
    "पंढरपुर",
    "विट्ठल",
    "विठोबा",
    "பண்டரிபுர",
    "விட்டல",
  ],
  "yadadri-lakshmi-narasimha-temple": [
    "yadadri",
    "yadagirigutta",
    "yadagiri",
    "यादाद्री",
    "यादगिरिगुट्टा",
    "யாதாத்ரி",
    "யாதகிரி",
    "యాదాద్రి",
    "యాదగిరిగుట్ట",
  ],
  "palani-murugan-temple": ["palani", "pazhani", "dhandayuthapani", "पलनी", "पळनी", "பழனி", "தண்டாயுதபாணி"],
};

/** Every temple named in a question, in the order they are mentioned (for trips). */
export function findTemples(normalized: string, names: Map<string, string>): string[] {
  const found: { slug: string; at: number }[] = [];
  for (const [slug, name] of names) {
    const words = templeWords(slug, name);
    let at = -1;
    for (const w of words) {
      const i = normalized.indexOf(w.toLowerCase());
      if (i >= 0 && (at < 0 || i < at)) at = i;
    }
    if (at >= 0) found.push({ slug, at });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.slug);
}

function templeWords(slug: string, name: string): string[] {
  return [
    ...(TEMPLE_ALIASES[slug] ?? []),
    ...name
      .toLowerCase()
      .split(/[\s,()-]+/)
      .filter((w) => w.length >= 5 && !GENERIC.has(w)),
  ];
}

/** Finds the temple a question is about; `names` are the published temples (slug → name). */
export function findTemple(normalized: string, names: Map<string, string>): string | null {
  let best: { slug: string; score: number } | null = null;
  for (const [slug, name] of names) {
    const words = templeWords(slug, name);
    const score = words.reduce((s, w) => (normalized.includes(w.toLowerCase()) ? s + w.length : s), 0);
    if (score > 0 && (!best || score > best.score)) best = { slug, score };
  }
  return best?.slug ?? null;
}

// Topic words in a directory entry must not turn a follow-up into a multi-temple trip.
const GENERIC = new Set([
  "crowd",
  "booking",
  "timings",
  "darshan",
  "temple",
  "mandir",
  "shrine",
  "sree",
  "shree",
  "swamy",
  "devasthanam",
  "jyotirlinga",
  "arulmigu",
]);
