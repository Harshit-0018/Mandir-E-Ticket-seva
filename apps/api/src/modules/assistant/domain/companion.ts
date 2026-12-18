import type { NaradTrip, SupportedLocale } from "@mds/contracts";
import type { Understood } from "./understand.js";

export const prompts = {
  en: {
    group:
      "How many people are going? I’ve used one traveller for now. Reply with the group size to update the plan.",
    early: "Start earlier",
    relaxed: "Add rest breaks",
    calm: "Find quieter hours",
    invalid:
      "Please check the dates, group size (1–20) and start and finish times. Choose up to five temples and 14 days.",
    failed: "I couldn’t load this plan. Please try again.",
    arrival: "Suggested arrival",
    until: "Allow until",
    noFit: "No visit fits. Try a longer day.",
    rest: "30 min rest",
    access: "Accessibility",
    large: "Group exceeds the booking limit.",
  },
  hi: {
    group: "कितने लोग जाएंगे? अभी एक यात्री माना है। संख्या बताकर योजना बदलें।",
    early: "जल्दी शुरू करें",
    relaxed: "आराम जोड़ें",
    calm: "कम भीड़ वाला समय चुनें",
    invalid: "तारीख, यात्री संख्या (1–20) और समय जाँचें। अधिकतम पाँच मंदिर और 14 दिन चुनें।",
    failed: "योजना नहीं मिली। फिर कोशिश करें।",
    arrival: "आने का सुझाया समय",
    until: "यहाँ तक समय रखें",
    noFit: "समय कम है। अवधि बढ़ाएँ।",
    rest: "30 मिनट आराम",
    access: "सुगम्यता",
    large: "समूह बुकिंग सीमा से बड़ा है।",
  },
  ta: {
    group: "எத்தனை பேர் செல்கிறீர்கள்? இப்போது ஒரு பயணி என வைத்துள்ளேன். எண்ணிக்கையைச் சொல்லவும்.",
    early: "முன்னதாகத் தொடங்கு",
    relaxed: "ஓய்வு சேர்",
    calm: "கூட்டம் குறைந்த நேரம் தேர்வு",
    invalid: "தேதி, பயணிகள் (1–20), நேரம் சரிபார்க்கவும். அதிகபட்சம் ஐந்து கோயில்கள், 14 நாட்கள்.",
    failed: "திட்டத்தைப் பெற முடியவில்லை. மீண்டும் முயலவும்.",
    arrival: "பரிந்துரைத்த வருகை",
    until: "இதுவரை நேரம் ஒதுக்கவும்",
    noFit: "நேரம் போதவில்லை. நேரத்தை நீட்டிக்கவும்.",
    rest: "30 நிமிட ஓய்வு",
    access: "அணுகல் வசதி",
    large: "குழு முன்பதிவு வரம்பை மீறுகிறது.",
  },
  te: {
    group: "ఎంతమంది వెళ్తున్నారు? ప్రస్తుతానికి ఒక ప్రయాణికుడిగా తీసుకున్నాను. సంఖ్య చెప్పండి.",
    early: "ముందుగా ప్రారంభించండి",
    relaxed: "విరామాలు జోడించండి",
    calm: "రద్దీ తక్కువ సమయం ఎంచుకోండి",
    invalid: "తేదీలు, ప్రయాణికులు (1–20), సమయం తనిఖీ చేయండి. గరిష్ఠంగా ఐదు ఆలయాలు, 14 రోజులు.",
    failed: "ప్రణాళిక అందలేదు. మళ్లీ ప్రయత్నించండి.",
    arrival: "సూచించిన రాక",
    until: "ఇంతవరకు సమయం కేటాయించండి",
    noFit: "సమయం సరిపోదు. మరింత సమయం కేటాయించండి.",
    rest: "30 నిమిషాల విరామం",
    access: "అందుబాటు సౌకర్యాలు",
    large: "సమూహం బుకింగ్ పరిమితి మించింది.",
  },
} satisfies Record<SupportedLocale, Record<string, string>>;

export function preferences(question: string, active: boolean) {
  const q = question
    .toLowerCase()
    .trim()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406));
  const group =
    /(?:^|\s)(\d+)\s*(?:people|travell?ers?|adults?|persons?|members?|pilgrims?|log|jane|लोग|यात्री|பேர்|பயணிகள்|మంది)|(?:family of|party of|group of|we are|hum|ham|हम)\s*(\d+)/.exec(
      q,
    );
  const count = group?.[1] ?? group?.[2] ?? (active ? /^(\d+)(?:$|,|\s+aur\b)/.exec(q)?.[1] : undefined);
  const pace: NaradTrip["pace"] | undefined =
    /rest breaks?|extra rest|relax|parents?|mummy|papa|buzurg|aaram|aram se|आराम|माता.?पिता|बुजुर्ग|ஓய்வு|பெற்றோர்|విరామ|తల్లిదండ్ర/.test(
      q,
    )
      ? "relaxed"
      : /earl(y|ier)|jaldi|सुबह जल्दी|जल्दी|முன்னதாக|ముందుగా/.test(q)
        ? "early"
        : /quieter|less crowd|(?:bheed|bhid) kam|kam (?:bheed|bhid)|कम भीड़|கூட்டம் குறைந்த|రద్దీ తక్కువ/.test(q)
          ? "calm"
          : undefined;
  function clock(re: RegExp) {
    const m = re.exec(q);
    if (!m) return;
    let h = Number(m[1]);
    if (m[3]) {
      if (!h || h > 12) return "invalid";
      h = (h % 12) + (m[3] === "pm" ? 12 : 0);
    }
    return String(h).padStart(2, "0") + ":" + (m[2] ?? "00");
  }
  const start = clock(/(?:start(?: at)?|begin at|subah|शुरू)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/);
  const end =
    clock(/(?:finish by|end at|back by|free by|until|by|शाम)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/) ??
    (/(evening|shaam|sham|शाम) तक|(?:evening|shaam|sham) tak|by evening/.test(q) ? "18:00" : undefined);
  return {
    ...(pace ? { pace } : {}),
    ...(count !== undefined ? { party: Number(count) } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  };
}

export function weekdayOffset(u: Understood, today: string) {
  const names = [
    /sunday|ravivar|रविवार|ஞாயிறு|ఆదివారం/,
    /monday|somvaar|somvar|सोमवार|திங்கள்|సోమవారం/,
    /tuesday|mangalvar|मंगलवार|செவ்வாய்|మంగళవారం/,
    /wednesday|budhvar|बुधवार|புதன்|బుధవారం/,
    /thursday|guruwar|गुरुवार|வியாழன்|గురువారం/,
    /friday|shukravar|शुक्रवार|வெள்ளி|శుక్రవారం/,
    /saturday|shanivar|शनिवार|சனி|శనివారం/,
  ];
  const day = names.findIndex((re) => re.test(u.normalized));
  return day < 0 ? null : (day - new Date(today + "T00:00:00Z").getUTCDay() + 7) % 7 || 7;
}
