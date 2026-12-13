import type { SupportedLocale } from "@mds/contracts";

/**
 * Everything Narad ji says, in simple words for elderly devotees: short sentences, no jargon, the most
 * important fact first. Like the email templates, these live with the API because the API composes replies.
 */
const en = {
  greeting:
    "Namaste! I am Narad ji. Ask me about a temple: timings, crowd, booking, what to wear, help for elderly people, or festivals.",
  help: "I can tell you a temple's timings, how crowded it is, how to book, what to wear, the rules, help for elderly and disabled visitors, facilities, how to reach, and festival dates.",
  notUnderstood:
    "Sorry, I did not understand that. You can ask, for example: “Kashi Vishwanath timings today” or “When is Diwali 2027?”",
  whichTemple: "Which temple do you mean? Please tell me its name.",
  honesty: "I only tell you what the temple or our team has verified. If I do not know, I will say so.",
  // timings
  timingsTitle: (day: string) => `Darshan timings — ${day}`,
  timingsAnswer: (temple: string, day: string, rows: string) => `${temple} on ${day}: ${rows}.`,
  timingsClosed: (temple: string, day: string) => `${temple} has no darshan timings listed for ${day}.`,
  timingsNone: (temple: string) =>
    `${temple} has not given us its timings yet. Please check the official website before you go.`,
  today: "today",
  tomorrow: "tomorrow",
  // crowd
  crowdTitle: "Crowd right now",
  crowdLevel: (level: string) => `Crowd: ${level}.`,
  crowdWait: (min: number, max: number) =>
    min === max ? `Waiting time: about ${min} minutes.` : `Waiting time: about ${min} to ${max} minutes.`,
  crowdReported: (ago: string) => `Reported by the temple ${ago}.`,
  crowdEstimated: (ago: string, pct: number) =>
    `This is an estimate (${pct}% confidence), worked out ${ago}.`,
  crowdSimulated: "This is SIMULATED DEMO data, not a real temple.",
  crowdStale: "This report is old, so the crowd may have changed.",
  crowdNone: (temple: string) =>
    `${temple} has not sent a crowd report recently, so I cannot tell you how crowded it is right now. I will not guess.`,
  crowdAnswer: (temple: string, what: string) => `${temple}: ${what}`,
  // best time
  bestTitle: "Less crowded times",
  bestFromPattern: (temple: string, times: string) => `At ${temple}, the shortest usual waits are ${times}.`,
  bestPatternBasis: (weeks: number, simulated: boolean) =>
    simulated
      ? `Worked out from ${weeks} weeks of SIMULATED DEMO data.`
      : `Worked out from ${weeks} weeks of past crowd reports. Past patterns are a guide, not a promise.`,
  bestSlots: (times: string) => `Suggested darshan times: ${times}.`,
  bestNone: (temple: string) =>
    `I do not have enough past crowd information for ${temple} to suggest a quieter time. Early mornings on weekdays are usually calmer at most temples, but festivals are always busy.`,
  weekdayHour: (day: string, time: string) => `${day} around ${time}`,
  // R3: forecasts and alerts
  bestFromForecast: (temple: string, day: string, times: string) =>
    `At ${temple}, the shortest waits expected ${day} are ${times}.`,
  bestForecastBasis: (weeks: number, mae: number | null, simulated: boolean) =>
    simulated
      ? `Forecast from ${weeks} weeks of SIMULATED DEMO data.`
      : `Forecast from ${weeks} weeks of crowd reports${mae === null ? "" : `; last week it was off by about ${Math.max(1, Math.round(mae))} minutes on average`}. A forecast is a guide, not a promise.`,
  festivalDay: (name: string) => `That day is ${name}: expect much bigger crowds than usual.`,
  alertsTitle: "Crowd warnings",
  alertLine: (colour: string, what: string) => `${colour} — ${what}`,
  vigilance: {
    GREEN: "Green (normal)",
    YELLOW: "Yellow (busy, be aware)",
    ORANGE: "Orange (very busy, allow extra time)",
    RED: "Red (extremely crowded, consider another time)",
  } as Record<string, string>,
  alertKind: {
    CROWD_RISING: "the crowd is rising now",
    CROWD_EASING: "the crowd is easing",
    FESTIVAL_PEAK: "festival crowds expected",
    FORECAST_PEAK: "a busy time is forecast",
  } as Record<string, string>,
  // booking
  bookingTitle: "How to book darshan",
  bookingHere: (temple: string) =>
    `You can book ${temple} darshan here. Choose a day and time on the temple page.`,
  bookingDemo: "This is a demonstration temple: bookings here are not real.",
  bookingOfficial: (temple: string) =>
    `${temple} takes bookings only on its official website. We do not book or sell tickets for it.`,
  bookingInfoOnly: (temple: string) =>
    `We do not know of an online darshan booking for ${temple}. Please ask the temple or check its official website.`,
  // dress, rules, access, facilities
  dressTitle: "What to wear",
  dressNone: (temple: string) =>
    `${temple} has not given us a dress code. Modest, traditional clothes are a safe choice.`,
  rulesTitle: "Temple rules",
  rulesNone: (temple: string) => `${temple} has not given us its rules yet. Please check at the entrance.`,
  accessTitle: "Help for elderly and disabled visitors",
  accessNone: (temple: string) =>
    `${temple} has not told us about wheelchair access or help for elderly visitors yet. Please call the temple before you go.`,
  accessibleGates: (gates: string) => `Gates with easier access: ${gates}.`,
  wheelchair: (yes: boolean): string =>
    yes ? "Wheelchair access: available." : "Wheelchair access: not available.",
  facilitiesTitle: "Facilities",
  facilitiesNone: (temple: string) => `${temple} has not listed its facilities yet.`,
  available: "available",
  notAvailable: "not available",
  // directions & about
  directionsTitle: "How to reach",
  directionsAddress: (address: string) => `Address: ${address}.`,
  aboutTitle: "About the temple",
  // festivals
  festivalsTitle: "Festivals",
  festivalNext: (name: string, date: string, days: number) =>
    days === 0
      ? `${name} is today, ${date}.`
      : days === 1
        ? `${name} is tomorrow, ${date}.`
        : `${name} is on ${date}, in ${days} days.`,
  festivalPast: (name: string, date: string) => `${name} was on ${date}.`,
  festivalNone: "I only have festival dates for 2026, 2027 and 2028.",
  festivalBusy: "Temples are usually much busier on this day. Please plan early.",
  festivalTempleUpcoming: (temple: string) => `Upcoming festivals at ${temple}:`,
  festivalUpcoming: "Coming festivals:",
  festivalMonth: (label: string) => `Festivals in ${label}`,
  festivalMonthCount: (label: string, n: number) =>
    n === 1 ? `There is 1 festival in ${label}.` : `There are ${n} festivals in ${label}.`,
  festivalMonthNone: (label: string) => `I have no festivals listed for ${label}.`,
  festivalDateNote:
    "Dates are calculated for New Delhi; in some regions a festival can fall a day earlier or later.",
  // my bookings
  myBookings: "Your bookings and entry passes are in “My bookings”. You may need to sign in.",
  // actions
  actTemple: (temple: string) => `Open ${temple}`,
  actBook: "Book darshan",
  actOfficial: "Official booking website",
  actDirections: "Get directions",
  actFestivals: "Festival calendar",
  actBookings: "My bookings",
  // suggestions
  sTimings: (t: string) => `${t} timings today`,
  sCrowd: (t: string) => `Is ${t} crowded now?`,
  sBest: (t: string) => `Best time to visit ${t}`,
  sAccess: (t: string) => `Is ${t} easy for elderly people?`,
  sDress: (t: string) => `What to wear at ${t}?`,
  sFestivals: (t: string) => `Festivals at ${t}`,
  sNextFestival: "What is the next festival?",
  sDiwali: "When is Diwali?",
  sExample1: "Kashi Vishwanath timings today",
  sExample2: "Is Tirupati easy for elderly people?",
  weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  facilities: {
    parking: "Parking",
    toilets: "Toilets",
    drinking_water: "Drinking water",
    wheelchair_access: "Wheelchair access",
    footwear_stand: "Footwear stand",
    cloakroom: "Cloakroom / lockers",
    prasad_counter: "Prasad counter",
    first_aid: "First aid",
    annadanam: "Free meals (annadanam)",
    accommodation: "Accommodation",
  } as Record<string, string>,
  source: "Source",
  levels: { LOW: "low", MODERATE: "moderate", HIGH: "high", VERY_HIGH: "very high" } as Record<
    string,
    string
  >,
  overall: "Whole temple",
  minutesAgo: (m: number) =>
    m < 1 ? "just now" : m < 60 ? `${m} minutes ago` : `${Math.floor(m / 60)} hours ago`,
};

type Phrases = typeof en;

const hi: Phrases = {
  greeting:
    "नमस्ते! मैं नारद जी हूँ। किसी मंदिर के बारे में पूछिए: दर्शन का समय, भीड़, बुकिंग, क्या पहनें, बुज़ुर्गों के लिए सुविधा, या त्योहार।",
  help: "मैं बता सकता हूँ: मंदिर का समय, अभी कितनी भीड़ है, बुकिंग कैसे करें, क्या पहनें, नियम, बुज़ुर्ग और दिव्यांग यात्रियों के लिए सुविधा, अन्य सुविधाएं, कैसे पहुंचें, और त्योहारों की तारीखें।",
  notUnderstood: "क्षमा करें, मैं समझ नहीं पाया। आप ऐसे पूछ सकते हैं: “काशी विश्वनाथ आज का समय” या “दिवाली 2027 कब है?”",
  whichTemple: "आप किस मंदिर के बारे में पूछ रहे हैं? कृपया उसका नाम बताइए।",
  honesty: "मैं वही बताता हूँ जो मंदिर या हमारी टीम ने जांचा है। जो मुझे नहीं पता, वह मैं साफ़ बता दूँगा।",
  timingsTitle: (day) => `दर्शन का समय — ${day}`,
  timingsAnswer: (temple, day, rows) => `${temple}, ${day}: ${rows}।`,
  timingsClosed: (temple, day) => `${temple} के ${day} के लिए दर्शन का समय नहीं दिया गया है।`,
  timingsNone: (temple) => `${temple} ने अभी हमें समय नहीं बताया है। जाने से पहले आधिकारिक वेबसाइट देख लें।`,
  today: "आज",
  tomorrow: "कल",
  crowdTitle: "अभी की भीड़",
  crowdLevel: (level) => `भीड़: ${level}।`,
  crowdWait: (min, max) => (min === max ? `इंतज़ार: लगभग ${min} मिनट।` : `इंतज़ार: लगभग ${min} से ${max} मिनट।`),
  crowdReported: (ago) => `मंदिर ने ${ago} बताया।`,
  crowdEstimated: (ago, pct) => `यह अनुमान है (${pct}% भरोसा), ${ago} निकाला गया।`,
  crowdSimulated: "यह नकली प्रदर्शन (डेमो) डेटा है, असली मंदिर नहीं।",
  crowdStale: "यह जानकारी पुरानी है, भीड़ बदल चुकी हो सकती है।",
  crowdNone: (temple) =>
    `${temple} से हाल में भीड़ की कोई जानकारी नहीं आई, इसलिए मैं अभी की भीड़ नहीं बता सकता। मैं अनुमान से नहीं बताऊँगा।`,
  crowdAnswer: (temple, what) => `${temple}: ${what}`,
  bestTitle: "कम भीड़ का समय",
  bestFromPattern: (temple, times) => `${temple} में आम तौर पर सबसे कम इंतज़ार ${times} रहता है।`,
  bestPatternBasis: (weeks, simulated) =>
    simulated
      ? `${weeks} सप्ताह के नकली प्रदर्शन (डेमो) डेटा से निकाला गया।`
      : `पिछले ${weeks} सप्ताह की भीड़ की जानकारी से निकाला गया। पुराना रुझान केवल मार्गदर्शन है, वादा नहीं।`,
  bestSlots: (times) => `सुझाया गया दर्शन समय: ${times}।`,
  bestNone: (temple) =>
    `${temple} के लिए कम भीड़ का समय बताने लायक पुरानी जानकारी मेरे पास नहीं है। ज़्यादातर मंदिरों में सप्ताह के दिनों की सुबह शांत रहती है, पर त्योहारों पर हमेशा भीड़ होती है।`,
  weekdayHour: (day, time) => `${day} को ${time} के आसपास`,
  bestFromForecast: (temple, day, times) => `${temple} में ${day} सबसे कम इंतज़ार का अनुमान ${times} है।`,
  bestForecastBasis: (weeks, mae, simulated) =>
    simulated
      ? `${weeks} सप्ताह के नकली प्रदर्शन (डेमो) डेटा से पूर्वानुमान।`
      : `${weeks} सप्ताह की भीड़ की जानकारी से पूर्वानुमान${mae === null ? "" : `; पिछले सप्ताह यह औसतन लगभग ${Math.max(1, Math.round(mae))} मिनट चूका`}। पूर्वानुमान मार्गदर्शन है, वादा नहीं।`,
  festivalDay: (name) => `उस दिन ${name} है: सामान्य से बहुत ज़्यादा भीड़ की संभावना है।`,
  alertsTitle: "भीड़ की चेतावनियाँ",
  alertLine: (colour, what) => `${colour} — ${what}`,
  vigilance: {
    GREEN: "हरा (सामान्य)",
    YELLOW: "पीला (भीड़, सावधान रहें)",
    ORANGE: "नारंगी (बहुत भीड़, अतिरिक्त समय रखें)",
    RED: "लाल (अत्यधिक भीड़, दूसरा समय सोचें)",
  },
  alertKind: {
    CROWD_RISING: "अभी भीड़ बढ़ रही है",
    CROWD_EASING: "भीड़ कम हो रही है",
    FESTIVAL_PEAK: "त्योहार की भीड़ की संभावना",
    FORECAST_PEAK: "भीड़ भरे समय का पूर्वानुमान",
  },
  bookingTitle: "दर्शन बुकिंग कैसे करें",
  bookingHere: (temple) => `${temple} के दर्शन यहीं बुक कर सकते हैं। मंदिर के पेज पर दिन और समय चुनें।`,
  bookingDemo: "यह प्रदर्शन (डेमो) मंदिर है: यहां की बुकिंग असली नहीं है।",
  bookingOfficial: (temple) => `${temple} की बुकिंग केवल उसकी आधिकारिक वेबसाइट पर होती है। हम इसके टिकट नहीं बेचते।`,
  bookingInfoOnly: (temple) =>
    `${temple} की ऑनलाइन दर्शन बुकिंग की जानकारी हमारे पास नहीं है। कृपया मंदिर से पूछें या आधिकारिक वेबसाइट देखें।`,
  dressTitle: "क्या पहनें",
  dressNone: (temple) => `${temple} ने हमें ड्रेस कोड नहीं बताया है। साधारण, पारंपरिक कपड़े पहनना ठीक रहता है।`,
  rulesTitle: "मंदिर के नियम",
  rulesNone: (temple) => `${temple} ने अभी अपने नियम नहीं बताए हैं। कृपया प्रवेश द्वार पर पूछ लें।`,
  accessTitle: "बुज़ुर्ग और दिव्यांग यात्रियों के लिए",
  accessNone: (temple) =>
    `${temple} ने व्हीलचेयर या बुज़ुर्गों की सुविधा के बारे में अभी नहीं बताया है। जाने से पहले मंदिर को फ़ोन कर लें।`,
  accessibleGates: (gates) => `आसान प्रवेश वाले द्वार: ${gates}।`,
  wheelchair: (yes) => (yes ? "व्हीलचेयर सुविधा: उपलब्ध।" : "व्हीलचेयर सुविधा: उपलब्ध नहीं।"),
  facilitiesTitle: "सुविधाएं",
  facilitiesNone: (temple) => `${temple} ने अभी अपनी सुविधाओं की सूची नहीं दी है।`,
  available: "उपलब्ध",
  notAvailable: "उपलब्ध नहीं",
  directionsTitle: "कैसे पहुंचें",
  directionsAddress: (address) => `पता: ${address}।`,
  aboutTitle: "मंदिर के बारे में",
  festivalsTitle: "त्योहार",
  festivalNext: (name, date, days) =>
    days === 0
      ? `${name} आज है, ${date}।`
      : days === 1
        ? `${name} कल है, ${date}।`
        : `${name} ${date} को है, ${days} दिन बाद।`,
  festivalPast: (name, date) => `${name} ${date} को था।`,
  festivalNone: "मेरे पास केवल 2026, 2027 और 2028 की त्योहार तारीखें हैं।",
  festivalBusy: "इस दिन मंदिरों में आम तौर पर बहुत भीड़ होती है। पहले से योजना बनाएं।",
  festivalTempleUpcoming: (temple) => `${temple} के आने वाले त्योहार:`,
  festivalUpcoming: "आने वाले त्योहार:",
  festivalMonth: (label) => `${label} के त्योहार`,
  festivalMonthCount: (label, n) => `${label} में ${n} त्योहार हैं।`,
  festivalMonthNone: (label) => `${label} के लिए मेरे पास कोई त्योहार नहीं है।`,
  festivalDateNote: "तारीखें नई दिल्ली के लिए गणना की गई हैं; कुछ क्षेत्रों में त्योहार एक दिन पहले या बाद में हो सकता है।",
  myBookings: "आपकी बुकिंग और प्रवेश पास “मेरी बुकिंग” में हैं। साइन इन करना पड़ सकता है।",
  actTemple: (temple) => `${temple} खोलें`,
  actBook: "दर्शन बुक करें",
  actOfficial: "आधिकारिक बुकिंग वेबसाइट",
  actDirections: "रास्ता देखें",
  actFestivals: "त्योहार कैलेंडर",
  actBookings: "मेरी बुकिंग",
  sTimings: (t) => `${t} आज का समय`,
  sCrowd: (t) => `${t} में अभी भीड़ कितनी है?`,
  sBest: (t) => `${t} जाने का सबसे अच्छा समय`,
  sAccess: (t) => `क्या ${t} बुज़ुर्गों के लिए आसान है?`,
  sDress: (t) => `${t} में क्या पहनें?`,
  sFestivals: (t) => `${t} के त्योहार`,
  sNextFestival: "अगला त्योहार कौन सा है?",
  sDiwali: "दिवाली कब है?",
  sExample1: "काशी विश्वनाथ आज का समय",
  sExample2: "क्या तिरुपति बुज़ुर्गों के लिए आसान है?",
  weekdays: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
  facilities: {
    parking: "पार्किंग",
    toilets: "शौचालय",
    drinking_water: "पीने का पानी",
    wheelchair_access: "व्हीलचेयर सुविधा",
    footwear_stand: "जूता घर",
    cloakroom: "क्लोकरूम / लॉकर",
    prasad_counter: "प्रसाद काउंटर",
    first_aid: "प्राथमिक चिकित्सा",
    annadanam: "निःशुल्क भोजन (अन्नदान)",
    accommodation: "ठहरने की व्यवस्था",
  },
  source: "स्रोत",
  levels: { LOW: "कम", MODERATE: "सामान्य", HIGH: "ज़्यादा", VERY_HIGH: "बहुत ज़्यादा" },
  overall: "पूरा मंदिर",
  minutesAgo: (m) => (m < 1 ? "अभी" : m < 60 ? `${m} मिनट पहले` : `${Math.floor(m / 60)} घंटे पहले`),
};

const ta: Phrases = {
  greeting:
    "வணக்கம்! நான் நாரதர். ஒரு கோயிலைப் பற்றிக் கேளுங்கள்: தரிசன நேரம், கூட்டம், முன்பதிவு, என்ன உடை அணிவது, முதியோருக்கான வசதிகள், அல்லது திருவிழாக்கள்.",
  help: "கோயிலின் தரிசன நேரம், இப்போது கூட்டம் எவ்வளவு, முன்பதிவு செய்வது எப்படி, என்ன உடை அணிவது, விதிமுறைகள், முதியோர் மற்றும் மாற்றுத்திறனாளிகளுக்கான வசதிகள், பிற வசதிகள், செல்லும் வழி, திருவிழாத் தேதிகள் ஆகியவற்றைச் சொல்ல முடியும்.",
  notUnderstood:
    "மன்னிக்கவும், எனக்குப் புரியவில்லை. இப்படிக் கேட்கலாம்: “மீனாட்சி அம்மன் கோயில் இன்றைய நேரம்” அல்லது “2027 தீபாவளி எப்போது?”",
  whichTemple: "எந்தக் கோயிலைப் பற்றிக் கேட்கிறீர்கள்? அதன் பெயரைச் சொல்லுங்கள்.",
  honesty: "கோயிலோ எங்கள் குழுவோ சரிபார்த்த தகவலை மட்டுமே சொல்வேன். தெரியாததை வெளிப்படையாகச் சொல்வேன்.",
  timingsTitle: (day) => `தரிசன நேரம் — ${day}`,
  timingsAnswer: (temple, day, rows) => `${temple}, ${day}: ${rows}.`,
  timingsClosed: (temple, day) => `${temple} கோயிலுக்கு ${day} அன்று தரிசன நேரம் எதுவும் குறிப்பிடப்படவில்லை.`,
  timingsNone: (temple) =>
    `${temple} இன்னும் தன் நேரங்களை எங்களுக்குத் தெரிவிக்கவில்லை. செல்வதற்கு முன் அதிகாரப்பூர்வ இணையதளத்தைப் பாருங்கள்.`,
  today: "இன்று",
  tomorrow: "நாளை",
  crowdTitle: "இப்போதைய கூட்டம்",
  crowdLevel: (level) => `கூட்டம்: ${level}.`,
  crowdWait: (min, max) =>
    min === max ? `காத்திருப்பு: சுமார் ${min} நிமிடங்கள்.` : `காத்திருப்பு: சுமார் ${min} முதல் ${max} நிமிடங்கள்.`,
  crowdReported: (ago) => `கோயில் ${ago} தெரிவித்தது.`,
  crowdEstimated: (ago, pct) => `இது ஒரு மதிப்பீடு (${pct}% நம்பகத்தன்மை), ${ago} கணக்கிடப்பட்டது.`,
  crowdSimulated: "இது உருவகப்படுத்தப்பட்ட மாதிரி (டெமோ) தரவு; உண்மையான கோயில் அல்ல.",
  crowdStale: "இந்தத் தகவல் பழையது; கூட்டம் மாறியிருக்கலாம்.",
  crowdNone: (temple) =>
    `${temple} கோயிலிலிருந்து சமீபத்தில் கூட்டம் பற்றிய தகவல் வரவில்லை, அதனால் இப்போதைய கூட்டத்தைச் சொல்ல முடியாது. ஊகித்துச் சொல்ல மாட்டேன்.`,
  crowdAnswer: (temple, what) => `${temple}: ${what}`,
  bestTitle: "கூட்டம் குறைவான நேரங்கள்",
  bestFromPattern: (temple, times) => `${temple} கோயிலில் வழக்கமாகக் குறைந்த காத்திருப்பு: ${times}.`,
  bestPatternBasis: (weeks, simulated) =>
    simulated
      ? `${weeks} வாரங்களின் உருவகப்படுத்தப்பட்ட மாதிரி (டெமோ) தரவிலிருந்து கணக்கிடப்பட்டது.`
      : `கடந்த ${weeks} வாரங்களின் கூட்டத் தகவலிலிருந்து கணக்கிடப்பட்டது. பழைய போக்கு ஒரு வழிகாட்டி மட்டுமே, உறுதிமொழி அல்ல.`,
  bestSlots: (times) => `பரிந்துரைக்கப்படும் தரிசன நேரம்: ${times}.`,
  bestNone: (temple) =>
    `${temple} கோயிலுக்குக் கூட்டம் குறைந்த நேரத்தைப் பரிந்துரைக்கப் போதுமான பழைய தகவல் என்னிடம் இல்லை. பெரும்பாலான கோயில்களில் வார நாட்களின் அதிகாலை அமைதியாக இருக்கும்; திருவிழா நாட்களில் எப்போதும் கூட்டம் அதிகம்.`,
  weekdayHour: (day, time) => `${day} ${time} அளவில்`,
  bestFromForecast: (temple, day, times) =>
    `${temple} கோயிலில் ${day} குறைந்த காத்திருப்பு எதிர்பார்க்கப்படும் நேரம்: ${times}.`,
  bestForecastBasis: (weeks, mae, simulated) =>
    simulated
      ? `${weeks} வாரங்களின் உருவகப்படுத்தப்பட்ட மாதிரி (டெமோ) தரவிலிருந்து முன்னறிவிப்பு.`
      : `${weeks} வாரங்களின் கூட்டத் தகவலிலிருந்து முன்னறிவிப்பு${mae === null ? "" : `; கடந்த வாரம் சராசரியாக சுமார் ${Math.max(1, Math.round(mae))} நிமிடம் வேறுபட்டது`}. முன்னறிவிப்பு ஒரு வழிகாட்டி மட்டுமே, உறுதிமொழி அல்ல.`,
  festivalDay: (name) => `அன்று ${name}: வழக்கத்தைவிட மிக அதிகக் கூட்டம் எதிர்பார்க்கப்படுகிறது.`,
  alertsTitle: "கூட்ட எச்சரிக்கைகள்",
  alertLine: (colour, what) => `${colour} — ${what}`,
  vigilance: {
    GREEN: "பச்சை (இயல்பு)",
    YELLOW: "மஞ்சள் (கூட்டம், கவனமாக இருங்கள்)",
    ORANGE: "ஆரஞ்சு (அதிக கூட்டம், கூடுதல் நேரம் ஒதுக்குங்கள்)",
    RED: "சிவப்பு (மிக அதிக கூட்டம், வேறு நேரத்தைப் பரிசீலியுங்கள்)",
  },
  alertKind: {
    CROWD_RISING: "இப்போது கூட்டம் அதிகரிக்கிறது",
    CROWD_EASING: "கூட்டம் குறைகிறது",
    FESTIVAL_PEAK: "திருவிழாக் கூட்டம் எதிர்பார்க்கப்படுகிறது",
    FORECAST_PEAK: "கூட்டமான நேரம் முன்னறிவிக்கப்பட்டுள்ளது",
  },
  bookingTitle: "தரிசன முன்பதிவு செய்வது எப்படி",
  bookingHere: (temple) =>
    `${temple} தரிசனத்தை இங்கேயே முன்பதிவு செய்யலாம். கோயில் பக்கத்தில் நாளையும் நேரத்தையும் தேர்ந்தெடுங்கள்.`,
  bookingDemo: "இது ஒரு மாதிரி (டெமோ) கோயில்: இங்கு செய்யும் முன்பதிவுகள் உண்மையானவை அல்ல.",
  bookingOfficial: (temple) =>
    `${temple} முன்பதிவுகளை அதன் அதிகாரப்பூர்வ இணையதளத்தில் மட்டுமே ஏற்கிறது. நாங்கள் இதற்கான டிக்கெட்டுகளை விற்பதில்லை.`,
  bookingInfoOnly: (temple) =>
    `${temple} கோயிலுக்கான ஆன்லைன் தரிசன முன்பதிவு பற்றி எங்களுக்குத் தெரியாது. கோயிலிடம் கேளுங்கள் அல்லது அதிகாரப்பூர்வ இணையதளத்தைப் பாருங்கள்.`,
  dressTitle: "என்ன உடை அணிவது",
  dressNone: (temple) =>
    `${temple} உடை விதிமுறையை எங்களுக்குத் தெரிவிக்கவில்லை. எளிய, பாரம்பரிய உடை அணிவது பாதுகாப்பானது.`,
  rulesTitle: "கோயில் விதிமுறைகள்",
  rulesNone: (temple) => `${temple} இன்னும் தன் விதிமுறைகளைத் தெரிவிக்கவில்லை. நுழைவாயிலில் கேட்டுக்கொள்ளுங்கள்.`,
  accessTitle: "முதியோர் மற்றும் மாற்றுத்திறனாளிகளுக்கு",
  accessNone: (temple) =>
    `${temple} சக்கர நாற்காலி வசதி அல்லது முதியோருக்கான உதவி பற்றி இன்னும் தெரிவிக்கவில்லை. செல்வதற்கு முன் கோயிலைத் தொலைபேசியில் தொடர்புகொள்ளுங்கள்.`,
  accessibleGates: (gates) => `எளிதாக நுழையக்கூடிய வாசல்கள்: ${gates}.`,
  wheelchair: (yes): string => (yes ? "சக்கர நாற்காலி வசதி: உள்ளது." : "சக்கர நாற்காலி வசதி: இல்லை."),
  facilitiesTitle: "வசதிகள்",
  facilitiesNone: (temple) => `${temple} இன்னும் தன் வசதிகளின் பட்டியலைத் தரவில்லை.`,
  available: "உள்ளது",
  notAvailable: "இல்லை",
  directionsTitle: "செல்லும் வழி",
  directionsAddress: (address) => `முகவரி: ${address}.`,
  aboutTitle: "கோயிலைப் பற்றி",
  festivalsTitle: "திருவிழாக்கள்",
  festivalNext: (name, date, days) =>
    days === 0
      ? `${name} இன்று, ${date}.`
      : days === 1
        ? `${name} நாளை, ${date}.`
        : `${name} ${date} அன்று, இன்னும் ${days} நாட்களில்.`,
  festivalPast: (name, date) => `${name} ${date} அன்று நடந்தது.`,
  festivalNone: "என்னிடம் 2026, 2027, 2028 ஆண்டுகளின் திருவிழாத் தேதிகள் மட்டுமே உள்ளன.",
  festivalBusy: "இந்நாளில் கோயில்களில் வழக்கமாக மிகுந்த கூட்டம் இருக்கும். முன்கூட்டியே திட்டமிடுங்கள்.",
  festivalTempleUpcoming: (temple) => `${temple} கோயிலின் வரவிருக்கும் திருவிழாக்கள்:`,
  festivalUpcoming: "வரவிருக்கும் திருவிழாக்கள்:",
  festivalMonth: (label) => `${label} திருவிழாக்கள்`,
  festivalMonthCount: (label, n) => `${label} இல் ${n} திருவிழாக்கள் உள்ளன.`,
  festivalMonthNone: (label) => `${label} க்கான திருவிழாக்கள் என்னிடம் இல்லை.`,
  festivalDateNote:
    "தேதிகள் புது டெல்லிக்குக் கணக்கிடப்பட்டவை; சில பகுதிகளில் திருவிழா ஒரு நாள் முன்னதாகவோ பின்னதாகவோ வரலாம்.",
  myBookings: "உங்கள் முன்பதிவுகளும் நுழைவுச் சீட்டுகளும் “என் முன்பதிவுகள்” பகுதியில் உள்ளன. உள்நுழைய வேண்டியிருக்கலாம்.",
  actTemple: (temple) => `${temple} திறக்க`,
  actBook: "தரிசனம் முன்பதிவு",
  actOfficial: "அதிகாரப்பூர்வ முன்பதிவு இணையதளம்",
  actDirections: "வழி காட்டு",
  actFestivals: "திருவிழா நாட்காட்டி",
  actBookings: "என் முன்பதிவுகள்",
  sTimings: (t) => `${t} இன்றைய நேரம்`,
  sCrowd: (t) => `${t} கோயிலில் இப்போது கூட்டம் எவ்வளவு?`,
  sBest: (t) => `${t} செல்ல சிறந்த நேரம்`,
  sAccess: (t) => `${t} முதியோருக்கு எளிதானதா?`,
  sDress: (t) => `${t} கோயிலில் என்ன உடை அணிவது?`,
  sFestivals: (t) => `${t} திருவிழாக்கள்`,
  sNextFestival: "அடுத்த திருவிழா எது?",
  sDiwali: "தீபாவளி எப்போது?",
  sExample1: "மீனாட்சி அம்மன் கோயில் இன்றைய நேரம்",
  sExample2: "ராமேஸ்வரம் முதியோருக்கு எளிதானதா?",
  weekdays: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"],
  facilities: {
    parking: "வாகன நிறுத்தம்",
    toilets: "கழிப்பறைகள்",
    drinking_water: "குடிநீர்",
    wheelchair_access: "சக்கர நாற்காலி வசதி",
    footwear_stand: "காலணி வைப்பிடம்",
    cloakroom: "பொருள் வைப்பறை / லாக்கர்",
    prasad_counter: "பிரசாத கவுண்டர்",
    first_aid: "முதலுதவி",
    annadanam: "இலவச உணவு (அன்னதானம்)",
    accommodation: "தங்கும் வசதி",
  },
  source: "ஆதாரம்",
  levels: { LOW: "குறைவு", MODERATE: "மிதமானது", HIGH: "அதிகம்", VERY_HIGH: "மிக அதிகம்" },
  overall: "முழுக் கோயில்",
  minutesAgo: (m) =>
    m < 1 ? "இப்போது" : m < 60 ? `${m} நிமிடங்களுக்கு முன்` : `${Math.floor(m / 60)} மணி நேரத்துக்கு முன்`,
};

const te: Phrases = {
  greeting:
    "నమస్కారం! నేను నారదుడిని. ఒక ఆలయం గురించి అడగండి: దర్శన సమయాలు, రద్దీ, బుకింగ్, ఏ దుస్తులు ధరించాలి, వృద్ధులకు సౌకర్యాలు, లేదా పండుగలు.",
  help: "ఆలయ దర్శన సమయాలు, ఇప్పుడు రద్దీ ఎంత ఉంది, బుకింగ్ ఎలా చేయాలి, ఏ దుస్తులు ధరించాలి, నియమాలు, వృద్ధులు మరియు దివ్యాంగుల సౌకర్యాలు, ఇతర సౌకర్యాలు, దారి, పండుగ తేదీలు చెప్పగలను.",
  notUnderstood: "క్షమించండి, నాకు అర్థం కాలేదు. ఇలా అడగవచ్చు: “తిరుమల ఈ రోజు దర్శన సమయాలు” లేదా “2027 దీపావళి ఎప్పుడు?”",
  whichTemple: "ఏ ఆలయం గురించి అడుగుతున్నారు? దాని పేరు చెప్పండి.",
  honesty: "ఆలయం లేదా మా బృందం ధృవీకరించిన సమాచారం మాత్రమే చెబుతాను. తెలియనిది తెలియదని స్పష్టంగా చెబుతాను.",
  timingsTitle: (day) => `దర్శన సమయాలు — ${day}`,
  timingsAnswer: (temple, day, rows) => `${temple}, ${day}: ${rows}.`,
  timingsClosed: (temple, day) => `${temple}కి ${day} రోజున దర్శన సమయాలు ఏవీ పేర్కొనలేదు.`,
  timingsNone: (temple) => `${temple} ఇంకా తన సమయాలను మాకు తెలియజేయలేదు. వెళ్లే ముందు అధికారిక వెబ్‌సైట్ చూడండి.`,
  today: "ఈ రోజు",
  tomorrow: "రేపు",
  crowdTitle: "ఇప్పటి రద్దీ",
  crowdLevel: (level) => `రద్దీ: ${level}.`,
  crowdWait: (min, max) =>
    min === max ? `వేచి ఉండే సమయం: సుమారు ${min} నిమిషాలు.` : `వేచి ఉండే సమయం: సుమారు ${min} నుంచి ${max} నిమిషాలు.`,
  crowdReported: (ago) => `ఆలయం ${ago} తెలియజేసింది.`,
  crowdEstimated: (ago, pct) => `ఇది ఒక అంచనా (${pct}% నమ్మకం), ${ago} లెక్కించబడింది.`,
  crowdSimulated: "ఇది అనుకరణ డెమో డేటా; నిజమైన ఆలయం కాదు.",
  crowdStale: "ఈ సమాచారం పాతది; రద్దీ మారి ఉండవచ్చు.",
  crowdNone: (temple) => `${temple} నుంచి ఇటీవల రద్దీ సమాచారం రాలేదు, కాబట్టి ఇప్పటి రద్దీ చెప్పలేను. ఊహించి చెప్పను.`,
  crowdAnswer: (temple, what) => `${temple}: ${what}`,
  bestTitle: "తక్కువ రద్దీ సమయాలు",
  bestFromPattern: (temple, times) => `${temple}లో సాధారణంగా తక్కువగా వేచి ఉండే సమయాలు: ${times}.`,
  bestPatternBasis: (weeks, simulated) =>
    simulated
      ? `${weeks} వారాల అనుకరణ డెమో డేటా నుంచి లెక్కించినది.`
      : `గత ${weeks} వారాల రద్దీ సమాచారం నుంచి లెక్కించినది. పాత ధోరణి ఒక మార్గదర్శి మాత్రమే, హామీ కాదు.`,
  bestSlots: (times) => `సూచించిన దర్శన సమయాలు: ${times}.`,
  bestNone: (temple) =>
    `${temple}కి తక్కువ రద్దీ సమయాన్ని సూచించడానికి తగినంత పాత సమాచారం నా దగ్గర లేదు. చాలా ఆలయాల్లో వారపు రోజుల తెల్లవారుజాము ప్రశాంతంగా ఉంటుంది; పండుగ రోజుల్లో ఎప్పుడూ రద్దీ ఎక్కువ.`,
  weekdayHour: (day, time) => `${day} ${time} ప్రాంతంలో`,
  bestFromForecast: (temple, day, times) => `${temple}లో ${day} తక్కువగా వేచి ఉండే అవకాశం ఉన్న సమయాలు: ${times}.`,
  bestForecastBasis: (weeks, mae, simulated) =>
    simulated
      ? `${weeks} వారాల అనుకరణ డెమో డేటా నుంచి అంచనా.`
      : `${weeks} వారాల రద్దీ సమాచారం నుంచి అంచనా${mae === null ? "" : `; గత వారం సగటున సుమారు ${Math.max(1, Math.round(mae))} నిమిషాలు తేడా వచ్చింది`}. అంచనా ఒక మార్గదర్శి మాత్రమే, హామీ కాదు.`,
  festivalDay: (name) => `ఆ రోజు ${name}: సాధారణం కంటే చాలా ఎక్కువ రద్దీ ఉండే అవకాశం ఉంది.`,
  alertsTitle: "రద్దీ హెచ్చరికలు",
  alertLine: (colour, what) => `${colour} — ${what}`,
  vigilance: {
    GREEN: "ఆకుపచ్చ (సాధారణం)",
    YELLOW: "పసుపు (రద్దీ, జాగ్రత్తగా ఉండండి)",
    ORANGE: "నారింజ (అధిక రద్దీ, అదనపు సమయం కేటాయించండి)",
    RED: "ఎరుపు (విపరీతమైన రద్దీ, వేరే సమయం ఆలోచించండి)",
  },
  alertKind: {
    CROWD_RISING: "ఇప్పుడు రద్దీ పెరుగుతోంది",
    CROWD_EASING: "రద్దీ తగ్గుతోంది",
    FESTIVAL_PEAK: "పండుగ రద్దీ ఉండే అవకాశం ఉంది",
    FORECAST_PEAK: "రద్దీ సమయం అంచనా వేయబడింది",
  },
  bookingTitle: "దర్శనం ఎలా బుక్ చేయాలి",
  bookingHere: (temple) => `${temple} దర్శనాన్ని ఇక్కడే బుక్ చేయవచ్చు. ఆలయ పేజీలో తేదీ, సమయం ఎంచుకోండి.`,
  bookingDemo: "ఇది ఒక డెమో ఆలయం: ఇక్కడ చేసే బుకింగ్‌లు నిజమైనవి కావు.",
  bookingOfficial: (temple) => `${temple} తన అధికారిక వెబ్‌సైట్‌లో మాత్రమే బుకింగ్‌లు తీసుకుంటుంది. మేము దీని టికెట్లు అమ్మము.`,
  bookingInfoOnly: (temple) =>
    `${temple}కి ఆన్‌లైన్ దర్శన బుకింగ్ గురించి మాకు తెలియదు. ఆలయాన్ని అడగండి లేదా అధికారిక వెబ్‌సైట్ చూడండి.`,
  dressTitle: "ఏ దుస్తులు ధరించాలి",
  dressNone: (temple) => `${temple} దుస్తుల నియమాన్ని మాకు తెలియజేయలేదు. సాదా, సంప్రదాయ దుస్తులు ధరించడం సురక్షితం.`,
  rulesTitle: "ఆలయ నియమాలు",
  rulesNone: (temple) => `${temple} ఇంకా తన నియమాలను తెలియజేయలేదు. ప్రవేశ ద్వారం వద్ద అడగండి.`,
  accessTitle: "వృద్ధులు మరియు దివ్యాంగుల కోసం",
  accessNone: (temple) =>
    `${temple} వీల్‌చైర్ సౌకర్యం లేదా వృద్ధులకు సహాయం గురించి ఇంకా తెలియజేయలేదు. వెళ్లే ముందు ఆలయానికి ఫోన్ చేయండి.`,
  accessibleGates: (gates) => `సులభంగా ప్రవేశించగల ద్వారాలు: ${gates}.`,
  wheelchair: (yes): string => (yes ? "వీల్‌చైర్ సౌకర్యం: ఉంది." : "వీల్‌చైర్ సౌకర్యం: లేదు."),
  facilitiesTitle: "సౌకర్యాలు",
  facilitiesNone: (temple) => `${temple} ఇంకా తన సౌకర్యాల జాబితా ఇవ్వలేదు.`,
  available: "ఉంది",
  notAvailable: "లేదు",
  directionsTitle: "దారి",
  directionsAddress: (address) => `చిరునామా: ${address}.`,
  aboutTitle: "ఆలయం గురించి",
  festivalsTitle: "పండుగలు",
  festivalNext: (name, date, days) =>
    days === 0
      ? `${name} ఈ రోజు, ${date}.`
      : days === 1
        ? `${name} రేపు, ${date}.`
        : `${name} ${date}న, ఇంకా ${days} రోజుల్లో.`,
  festivalPast: (name, date) => `${name} ${date}న జరిగింది.`,
  festivalNone: "నా దగ్గర 2026, 2027, 2028 సంవత్సరాల పండుగ తేదీలు మాత్రమే ఉన్నాయి.",
  festivalBusy: "ఈ రోజు ఆలయాల్లో సాధారణంగా భారీ రద్దీ ఉంటుంది. ముందుగానే ప్లాన్ చేసుకోండి.",
  festivalTempleUpcoming: (temple) => `${temple} రాబోయే పండుగలు:`,
  festivalUpcoming: "రాబోయే పండుగలు:",
  festivalMonth: (label) => `${label} పండుగలు`,
  festivalMonthCount: (label, n) => `${label}లో ${n} పండుగలు ఉన్నాయి.`,
  festivalMonthNone: (label) => `${label}కి పండుగలు నా దగ్గర లేవు.`,
  festivalDateNote: "తేదీలు న్యూఢిల్లీ కోసం లెక్కించినవి; కొన్ని ప్రాంతాల్లో పండుగ ఒక రోజు ముందు లేదా తర్వాత రావచ్చు.",
  myBookings: "మీ బుకింగ్‌లు, ప్రవేశ పాస్‌లు “నా బుకింగ్‌లు”లో ఉన్నాయి. సైన్ ఇన్ చేయాల్సి రావచ్చు.",
  actTemple: (temple) => `${temple} తెరవండి`,
  actBook: "దర్శనం బుక్ చేయండి",
  actOfficial: "అధికారిక బుకింగ్ వెబ్‌సైట్",
  actDirections: "దారి చూపించు",
  actFestivals: "పండుగల క్యాలెండర్",
  actBookings: "నా బుకింగ్‌లు",
  sTimings: (t) => `${t} ఈ రోజు సమయాలు`,
  sCrowd: (t) => `${t}లో ఇప్పుడు రద్దీ ఎంత?`,
  sBest: (t) => `${t} వెళ్లడానికి ఉత్తమ సమయం`,
  sAccess: (t) => `${t} వృద్ధులకు సులభమా?`,
  sDress: (t) => `${t}లో ఏ దుస్తులు ధరించాలి?`,
  sFestivals: (t) => `${t} పండుగలు`,
  sNextFestival: "తర్వాతి పండుగ ఏది?",
  sDiwali: "దీపావళి ఎప్పుడు?",
  sExample1: "తిరుమల ఈ రోజు సమయాలు",
  sExample2: "శ్రీశైలం వృద్ధులకు సులభమా?",
  weekdays: ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"],
  facilities: {
    parking: "పార్కింగ్",
    toilets: "మరుగుదొడ్లు",
    drinking_water: "తాగునీరు",
    wheelchair_access: "వీల్‌చైర్ సౌకర్యం",
    footwear_stand: "చెప్పుల స్టాండ్",
    cloakroom: "సామాను గది / లాకర్",
    prasad_counter: "ప్రసాదం కౌంటర్",
    first_aid: "ప్రథమ చికిత్స",
    annadanam: "ఉచిత భోజనం (అన్నదానం)",
    accommodation: "వసతి",
  },
  source: "ఆధారం",
  levels: { LOW: "తక్కువ", MODERATE: "మధ్యస్థం", HIGH: "ఎక్కువ", VERY_HIGH: "చాలా ఎక్కువ" },
  overall: "మొత్తం ఆలయం",
  minutesAgo: (m) => (m < 1 ? "ఇప్పుడే" : m < 60 ? `${m} నిమిషాల క్రితం` : `${Math.floor(m / 60)} గంటల క్రితం`),
};

export const PHRASES: Record<SupportedLocale, Phrases> = { en, hi, ta, te };
export type { Phrases };
