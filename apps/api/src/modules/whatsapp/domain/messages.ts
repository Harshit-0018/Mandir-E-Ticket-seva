/** Chat text for WhatsApp (ADR-048). Hindi, Tamil and Telugu drafted by engineering; native-speaker review pending. */
export type WaLocale = "en" | "hi" | "ta" | "te";

const en = {
  welcome:
    "🙏 Namaste! I am the Mandir Darshan Seva assistant.\nBook darshan, see your bookings, or ask Narad ji anything about temples, timings, crowds and festivals.",
  menuBook: "Book darshan",
  menuBookings: "My bookings",
  menuAsk: "Ask Narad ji",
  askPrompt: "Ask your question, for example: “Somnath timings tomorrow” or “best time to visit Kashi”.",
  linkEmail: "To book, let's link this WhatsApp to your account (one time). Please type your email address.",
  linkBadEmail: "That does not look like an email address. Please type it again, e.g. name@example.com.",
  linkCodeSent: "We emailed a 6-digit code to {email}. Please type the code here.",
  linkBadCode:
    "That code did not work. Please check the email and type the 6 digits again, or type MENU to stop.",
  linked: "✅ Linked to {email}. Your WhatsApp bookings will also appear on the website and app.",
  pickTemple: "Which temple?",
  noTemples: "No temple takes online bookings here right now.",
  pickType: "Which darshan at {temple}?",
  noTypes: "{temple} has no darshan open for booking right now.",
  pickDate: "Which day?",
  noDates: "No open days in the booking window. Type MENU to start again.",
  pickSlot: "Which time on {date}?",
  noSlots: "No free time on {date}. Please choose another day.",
  pickPax: "How many people (including you)?",
  held: "⏳ {pax} place(s) held for {min} minutes: {temple}, {type}, {date} at {time}.\nPlease type the names, separated by commas (e.g. Sita, Ram).",
  badNames: "Please type exactly {pax} name(s), separated by commas.",
  confirmAsk: "Confirm booking for: {names}?",
  confirm: "Confirm",
  cancel: "Cancel",
  cancelled: "Cancelled. Your places were released.",
  booked:
    "✅ Booked! Reference {ref}\n{temple} · {type}\n{date} at {time} · {pax} person(s)\nShow the QR below at the gate. Details: {link}",
  demo: "Note: this is a DEMO temple; the booking is not real and admits no one.",
  paid: "This darshan has a fee ({price} per person). Please finish the booking and payment on the website: {link}",
  noBookings: "You have no upcoming bookings.",
  bookingsHead: "Your upcoming bookings:",
  holdExpired: "Your hold expired, so the places were released. Type BOOK to start again.",
  error: "Sorry, something went wrong. Please try again, or type MENU.",
  choose: "Choose",
  more: "Type MENU to start again, or ENGLISH / HINDI / TAMIL / TELUGU to change language.",
  sources: "Source",
};
type Key = keyof typeof en;

const hi: Record<Key, string> = {
  welcome:
    "🙏 नमस्ते! मैं मंदिर दर्शन सेवा का सहायक हूँ।\nदर्शन बुक करें, अपनी बुकिंग देखें, या मंदिर, समय, भीड़ और त्योहारों के बारे में नारद जी से कुछ भी पूछें।",
  menuBook: "दर्शन बुक करें",
  menuBookings: "मेरी बुकिंग",
  menuAsk: "नारद जी से पूछें",
  askPrompt: "अपना सवाल लिखें, जैसे: “कल सोमनाथ का समय” या “काशी जाने का सबसे अच्छा समय”।",
  linkEmail: "बुकिंग के लिए इस WhatsApp को अपने खाते से जोड़ें (एक बार)। कृपया अपना ईमेल पता लिखें।",
  linkBadEmail: "यह ईमेल पता नहीं लगता। कृपया फिर से लिखें, जैसे name@example.com।",
  linkCodeSent: "हमने {email} पर 6 अंकों का कोड भेजा है। कृपया कोड यहाँ लिखें।",
  linkBadCode: "यह कोड काम नहीं किया। ईमेल देखकर 6 अंक फिर लिखें, या रोकने के लिए MENU लिखें।",
  linked: "✅ {email} से जुड़ गया। आपकी WhatsApp बुकिंग वेबसाइट और ऐप पर भी दिखेंगी।",
  pickTemple: "कौन सा मंदिर?",
  noTemples: "अभी कोई मंदिर यहाँ ऑनलाइन बुकिंग नहीं लेता।",
  pickType: "{temple} में कौन सा दर्शन?",
  noTypes: "{temple} में अभी कोई दर्शन बुकिंग के लिए खुला नहीं है।",
  pickDate: "कौन सा दिन?",
  noDates: "बुकिंग अवधि में कोई दिन खुला नहीं है। फिर से शुरू करने के लिए MENU लिखें।",
  pickSlot: "{date} को कौन सा समय?",
  noSlots: "{date} को कोई समय खाली नहीं है। कृपया दूसरा दिन चुनें।",
  pickPax: "कितने लोग (आप सहित)?",
  held: "⏳ {pax} जगह {min} मिनट के लिए रोकी गई: {temple}, {type}, {date}, {time}।\nकृपया नाम लिखें, कॉमा से अलग (जैसे सीता, राम)।",
  badNames: "कृपया ठीक {pax} नाम लिखें, कॉमा से अलग।",
  confirmAsk: "इनके लिए बुकिंग पक्की करें: {names}?",
  confirm: "पक्का करें",
  cancel: "रद्द करें",
  cancelled: "रद्द किया गया। आपकी जगहें छोड़ दी गईं।",
  booked:
    "✅ बुक हो गया! संदर्भ {ref}\n{temple} · {type}\n{date}, {time} · {pax} व्यक्ति\nगेट पर नीचे दिया QR दिखाएँ। विवरण: {link}",
  demo: "ध्यान दें: यह डेमो मंदिर है; बुकिंग असली नहीं है और इससे प्रवेश नहीं मिलता।",
  paid: "इस दर्शन का शुल्क है ({price} प्रति व्यक्ति)। कृपया बुकिंग और भुगतान वेबसाइट पर पूरा करें: {link}",
  noBookings: "आपकी कोई आने वाली बुकिंग नहीं है।",
  bookingsHead: "आपकी आने वाली बुकिंग:",
  holdExpired: "आपकी रोक समाप्त हो गई, जगहें छोड़ दी गईं। फिर शुरू करने के लिए BOOK लिखें।",
  error: "क्षमा करें, कुछ गड़बड़ हुई। फिर कोशिश करें, या MENU लिखें।",
  choose: "चुनें",
  more: "फिर से शुरू करने के लिए MENU लिखें, भाषा बदलने के लिए ENGLISH / HINDI / TAMIL / TELUGU लिखें।",
  sources: "स्रोत",
};

const ta: Record<Key, string> = {
  welcome:
    "🙏 வணக்கம்! நான் மந்திர் தர்ஷன் சேவா உதவியாளர்.\nதரிசனம் முன்பதிவு செய்யலாம், உங்கள் முன்பதிவுகளைப் பார்க்கலாம், அல்லது கோவில்கள், நேரங்கள், கூட்டம், திருவிழாக்கள் பற்றி நாரதரிடம் கேட்கலாம்.",
  menuBook: "தரிசனம் முன்பதிவு",
  menuBookings: "என் முன்பதிவுகள்",
  menuAsk: "நாரதரிடம் கேள்",
  askPrompt: "உங்கள் கேள்வியை எழுதுங்கள், உதாரணமாக: “நாளை மீனாட்சி நேரம்”.",
  linkEmail: "முன்பதிவுக்கு இந்த WhatsApp-ஐ உங்கள் கணக்குடன் இணைப்போம் (ஒருமுறை). உங்கள் மின்னஞ்சல் முகவரியை எழுதுங்கள்.",
  linkBadEmail: "இது மின்னஞ்சல் முகவரி போல இல்லை. மீண்டும் எழுதுங்கள், உதா. name@example.com.",
  linkCodeSent: "{email} க்கு 6 இலக்கக் குறியீட்டை அனுப்பியுள்ளோம். அதை இங்கே எழுதுங்கள்.",
  linkBadCode:
    "குறியீடு வேலை செய்யவில்லை. மின்னஞ்சலைப் பார்த்து 6 இலக்கங்களை மீண்டும் எழுதுங்கள், அல்லது MENU என்று எழுதுங்கள்.",
  linked: "✅ {email} உடன் இணைக்கப்பட்டது. உங்கள் WhatsApp முன்பதிவுகள் இணையதளத்திலும் செயலியிலும் தெரியும்.",
  pickTemple: "எந்தக் கோவில்?",
  noTemples: "இப்போது எந்தக் கோவிலும் இங்கே ஆன்லைன் முன்பதிவு எடுக்கவில்லை.",
  pickType: "{temple} இல் எந்தத் தரிசனம்?",
  noTypes: "{temple} இல் இப்போது முன்பதிவுக்குத் தரிசனம் இல்லை.",
  pickDate: "எந்த நாள்?",
  noDates: "முன்பதிவுக் காலத்தில் திறந்த நாள் இல்லை. மீண்டும் தொடங்க MENU என்று எழுதுங்கள்.",
  pickSlot: "{date} அன்று எந்த நேரம்?",
  noSlots: "{date} அன்று நேரம் இல்லை. வேறு நாளைத் தேர்ந்தெடுங்கள்.",
  pickPax: "எத்தனை பேர் (நீங்கள் உட்பட)?",
  held: "⏳ {pax} இடம் {min} நிமிடம் வைக்கப்பட்டுள்ளது: {temple}, {type}, {date}, {time}.\nபெயர்களைக் காற்புள்ளியால் பிரித்து எழுதுங்கள் (உதா. சீதா, ராம்).",
  badNames: "சரியாக {pax} பெயர்களைக் காற்புள்ளியால் பிரித்து எழுதுங்கள்.",
  confirmAsk: "இவர்களுக்கு முன்பதிவை உறுதிசெய்யவா: {names}?",
  confirm: "உறுதிசெய்",
  cancel: "ரத்து",
  cancelled: "ரத்து செய்யப்பட்டது. இடங்கள் விடுவிக்கப்பட்டன.",
  booked:
    "✅ முன்பதிவு ஆனது! குறிப்பு {ref}\n{temple} · {type}\n{date}, {time} · {pax} பேர்\nவாசலில் கீழே உள்ள QR-ஐக் காட்டுங்கள். விவரம்: {link}",
  demo: "குறிப்பு: இது டெமோ கோவில்; முன்பதிவு உண்மையானதல்ல, யாரையும் அனுமதிக்காது.",
  paid: "இந்தத் தரிசனத்திற்குக் கட்டணம் உண்டு (ஒருவருக்கு {price}). முன்பதிவையும் கட்டணத்தையும் இணையதளத்தில் முடியுங்கள்: {link}",
  noBookings: "வரவிருக்கும் முன்பதிவுகள் இல்லை.",
  bookingsHead: "உங்கள் வரவிருக்கும் முன்பதிவுகள்:",
  holdExpired: "நேரம் முடிந்ததால் இடங்கள் விடுவிக்கப்பட்டன. மீண்டும் தொடங்க BOOK என்று எழுதுங்கள்.",
  error: "மன்னிக்கவும், ஏதோ தவறு நடந்தது. மீண்டும் முயலுங்கள், அல்லது MENU என்று எழுதுங்கள்.",
  choose: "தேர்ந்தெடு",
  more: "மீண்டும் தொடங்க MENU, மொழியை மாற்ற ENGLISH / HINDI / TAMIL / TELUGU என்று எழுதுங்கள்.",
  sources: "ஆதாரம்",
};

const te: Record<Key, string> = {
  welcome:
    "🙏 నమస్కారం! నేను మందిర్ దర్శన్ సేవ సహాయకుడిని.\nదర్శనం బుక్ చేయండి, మీ బుకింగ్‌లు చూడండి, లేదా ఆలయాలు, సమయాలు, రద్దీ, పండుగల గురించి నారదుడిని ఏదైనా అడగండి.",
  menuBook: "దర్శనం బుక్",
  menuBookings: "నా బుకింగ్‌లు",
  menuAsk: "నారదుడిని అడగండి",
  askPrompt: "మీ ప్రశ్న రాయండి, ఉదాహరణకు: “రేపు తిరుమల సమయాలు” లేదా “శ్రీశైలం వెళ్లడానికి ఉత్తమ సమయం”.",
  linkEmail: "బుకింగ్ కోసం ఈ WhatsAppని మీ ఖాతాకు లింక్ చేద్దాం (ఒక్కసారే). దయచేసి మీ ఈమెయిల్ చిరునామా రాయండి.",
  linkBadEmail: "ఇది ఈమెయిల్ చిరునామాలా లేదు. దయచేసి మళ్ళీ రాయండి, ఉదా. name@example.com.",
  linkCodeSent: "{email}కి 6 అంకెల కోడ్ పంపాము. దయచేసి ఆ కోడ్‌ను ఇక్కడ రాయండి.",
  linkBadCode: "ఆ కోడ్ పని చేయలేదు. ఈమెయిల్ చూసి 6 అంకెలు మళ్ళీ రాయండి, లేదా ఆపడానికి MENU అని రాయండి.",
  linked: "✅ {email}కి లింక్ అయింది. మీ WhatsApp బుకింగ్‌లు వెబ్‌సైట్, యాప్‌లో కూడా కనిపిస్తాయి.",
  pickTemple: "ఏ ఆలయం?",
  noTemples: "ప్రస్తుతం ఏ ఆలయమూ ఇక్కడ ఆన్‌లైన్ బుకింగ్ తీసుకోవడం లేదు.",
  pickType: "{temple}లో ఏ దర్శనం?",
  noTypes: "{temple}లో ప్రస్తుతం బుకింగ్‌కు దర్శనం అందుబాటులో లేదు.",
  pickDate: "ఏ రోజు?",
  noDates: "బుకింగ్ వ్యవధిలో తెరిచిన రోజులు లేవు. మళ్ళీ మొదలుపెట్టడానికి MENU అని రాయండి.",
  pickSlot: "{date}న ఏ సమయం?",
  noSlots: "{date}న ఖాళీ సమయం లేదు. దయచేసి వేరే రోజు ఎంచుకోండి.",
  pickPax: "ఎంత మంది (మీతో కలిపి)?",
  held: "⏳ {pax} స్థలం(లు) {min} నిమిషాలు ఉంచాము: {temple}, {type}, {date}, {time}.\nదయచేసి పేర్లు కామాలతో వేరు చేసి రాయండి (ఉదా. సీత, రామ్).",
  badNames: "దయచేసి సరిగ్గా {pax} పేరు(లు) కామాలతో వేరు చేసి రాయండి.",
  confirmAsk: "వీరి కోసం బుకింగ్ నిర్ధారించాలా: {names}?",
  confirm: "నిర్ధారించు",
  cancel: "రద్దు చేయి",
  cancelled: "రద్దు చేశాము. మీ స్థలాలు విడుదల చేయబడ్డాయి.",
  booked:
    "✅ బుక్ అయింది! రిఫరెన్స్ {ref}\n{temple} · {type}\n{date}, {time} · {pax} వ్యక్తి(లు)\nగేట్ వద్ద కింది QR చూపించండి. వివరాలు: {link}",
  demo: "గమనిక: ఇది డెమో ఆలయం; బుకింగ్ నిజమైనది కాదు, దీనితో ప్రవేశం ఉండదు.",
  paid: "ఈ దర్శనానికి రుసుము ఉంది (ఒక్కరికి {price}). దయచేసి బుకింగ్, చెల్లింపును వెబ్‌సైట్‌లో పూర్తి చేయండి: {link}",
  noBookings: "మీకు రాబోయే బుకింగ్‌లు లేవు.",
  bookingsHead: "మీ రాబోయే బుకింగ్‌లు:",
  holdExpired: "సమయం ముగిసినందున స్థలాలు విడుదల చేయబడ్డాయి. మళ్ళీ మొదలుపెట్టడానికి BOOK అని రాయండి.",
  error: "క్షమించండి, ఏదో తప్పు జరిగింది. మళ్ళీ ప్రయత్నించండి, లేదా MENU అని రాయండి.",
  choose: "ఎంచుకోండి",
  more: "మళ్ళీ మొదలుపెట్టడానికి MENU, భాష మార్చడానికి ENGLISH / HINDI / TAMIL / TELUGU అని రాయండి.",
  sources: "ఆధారం",
};

const catalogues: Record<WaLocale, Record<Key, string>> = { en, hi, ta, te };

export function wa(locale: WaLocale, key: Key, vars: Record<string, string | number> = {}): string {
  return catalogues[locale][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** Words that only switch the chat's language. */
export const LANGUAGE_WORD = /^(english|eng|hindi|हिंदी|tamil|தமிழ்|telugu|తెలుగు)$/i;

/** Language of a message from its script; otherwise keep the chat's current language. */
export function detectLocale(text: string, current: WaLocale): WaLocale {
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  if (/[஀-௿]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/^(english|eng)$/i.test(text.trim())) return "en";
  if (/^(hindi|हिंदी)$/i.test(text.trim())) return "hi";
  if (/^(tamil|தமிழ்)$/i.test(text.trim())) return "ta";
  if (/^(telugu|తెలుగు)$/i.test(text.trim())) return "te";
  return current;
}

/** WhatsApp limits: list row titles 24, descriptions 72, button titles 20 characters. */
export const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
