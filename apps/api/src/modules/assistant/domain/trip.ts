import type {
  BestTimeToVisit,
  NaradAction,
  NaradSection,
  SupportedLocale,
  TripPlan,
  TripStop,
} from "@mds/contracts";
import { prompts } from "./companion.js";
import { friendlyHour, friendlyTime, joinList, longDate } from "./format.js";

/**
 * Narad ji's trip planning and "best time to visit" wording (ADR-044). Pure: the plan and the best-time facts come
 * from the planning module; this only words them. Distances and travel times are always called approximate,
 * crowd hours always carry their basis and data class, and unknown things are said to be unknown.
 */
const en = {
  tripAsk:
    "Tell me which temples (up to 5) and your dates, and I will plan the days for you. For example: “Plan a trip to Kashi Vishwanath and Ayodhya from 10 to 14 March”.",
  tripAnswer: (n: number, temples: string, from: string) =>
    `Here is a ${n}-day plan for ${temples}, starting ${from}.`,
  tripTooShort: (need: number, have: number) =>
    `This trip needs about ${need} days, but your dates give ${have}. I have added the extra days.`,
  tripSpare: (n: number) => `You have ${n} spare day${n === 1 ? "" : "s"} for rest or travel delays.`,
  dayTitle: (i: number, date: string) => `Day ${i} — ${date}`,
  travelDay: (from: string, to: string, km: number, h: number) =>
    `Travel from ${from} to ${to}: about ${km} km by road, about ${h} hours (rough estimate). A train or flight is usually better.`,
  travelLeg: (from: string, km: number, h: number) =>
    `From ${from}: about ${km} km, about ${h} hours by road (rough estimate).`,
  open: (rows: string) => `Open: ${rows}.`,
  openUnknown: "Timings not given yet — check the official website before you go.",
  closedMoved: "Moved to this day because the temple is closed on the earlier day.",
  calmer: (times: string) => `Calmer around ${times}.`,
  basisForecast: (sim: boolean): string =>
    sim ? "From our forecast — SIMULATED DEMO data." : "From our forecast.",
  basisPattern: (sim: boolean): string =>
    sim ? "From usual waits on this weekday — SIMULATED DEMO data." : "From usual waits on this weekday.",
  noCrowd: "No crowd data for this temple yet, so I cannot say which hours are calmer.",
  festival: (name: string) => `${name} on this day — expect very large crowds.`,
  bookSlots: (times: string) => `Book on Mandir Darshan Seva: ${times}.`,
  bookNoSlots: "No open slots on this day yet.",
  bookOfficial: "Book on the temple's official website.",
  bookInfo: "No online booking: you can go for darshan directly.",
  demo: "This is a fictional DEMO temple.",
  actPlan: "Open the full plan",
  actPlanner: "Open the trip planner",
  actBookAt: (name: string, time: string) => `Book ${name} ${time}`,
  actOfficialAt: (name: string) => `${name}: official website`,
  actBestTime: (name: string) => `Best time to visit ${name}`,
  busyDaysTitle: "Very busy days ahead",
  busyDay: (name: string, date: string) => `${name}: ${date}`,
  tip: (s: string) => `Tip from the temple: ${s}`,
  bestNoData: (temple: string) =>
    `I have no crowd data for ${temple} yet, so I cannot name the calmest hours. Here is what I do know.`,
};
type TripPhrases = typeof en;

const hi: TripPhrases = {
  tripAsk:
    "मुझे बताइए कौन-से मंदिर (5 तक) और किन तारीखों में जाना है, मैं दिन-प्रतिदिन की योजना बना दूँगा। जैसे: “10 से 14 मार्च काशी विश्वनाथ और अयोध्या की यात्रा”।",
  tripAnswer: (n, temples, from) => `${temples} की ${n} दिन की योजना, ${from} से।`,
  tripTooShort: (need, have) =>
    `इस यात्रा में लगभग ${need} दिन लगेंगे, आपकी तारीखों में ${have} दिन हैं। मैंने बाकी दिन जोड़ दिए हैं।`,
  tripSpare: (n) => `आराम या देरी के लिए ${n} दिन खाली हैं।`,
  dayTitle: (i, date) => `दिन ${i} — ${date}`,
  travelDay: (from, to, km, h) =>
    `${from} से ${to} की यात्रा: सड़क से लगभग ${km} किमी, लगभग ${h} घंटे (मोटा अनुमान)। ट्रेन या हवाई जहाज़ अक्सर बेहतर रहता है।`,
  travelLeg: (from, km, h) => `${from} से: लगभग ${km} किमी, सड़क से लगभग ${h} घंटे (मोटा अनुमान)।`,
  open: (rows) => `खुलने का समय: ${rows}।`,
  openUnknown: "समय अभी नहीं मिला — जाने से पहले आधिकारिक वेबसाइट देखें।",
  closedMoved: "पहले वाले दिन मंदिर बंद रहता है, इसलिए इस दिन रखा है।",
  calmer: (times) => `कम भीड़ लगभग ${times}।`,
  basisForecast: (sim) => (sim ? "हमारे पूर्वानुमान से — नकली (डेमो) डेटा।" : "हमारे पूर्वानुमान से।"),
  basisPattern: (sim) => (sim ? "इस वार के सामान्य इंतज़ार से — नकली (डेमो) डेटा।" : "इस वार के सामान्य इंतज़ार से।"),
  noCrowd: "इस मंदिर की भीड़ का डेटा अभी नहीं है, इसलिए कम भीड़ का समय नहीं बता सकता।",
  festival: (name) => `इस दिन ${name} है — बहुत ज़्यादा भीड़ की संभावना।`,
  bookSlots: (times) => `मंदिर दर्शन सेवा पर बुक करें: ${times}।`,
  bookNoSlots: "इस दिन अभी कोई खुला स्लॉट नहीं है।",
  bookOfficial: "मंदिर की आधिकारिक वेबसाइट पर बुक करें।",
  bookInfo: "ऑनलाइन बुकिंग नहीं है: सीधे दर्शन के लिए जा सकते हैं।",
  demo: "यह एक काल्पनिक डेमो मंदिर है।",
  actPlan: "पूरी योजना खोलें",
  actPlanner: "यात्रा योजना खोलें",
  actBookAt: (name, time) => `${name} बुक करें ${time}`,
  actOfficialAt: (name) => `${name}: आधिकारिक वेबसाइट`,
  actBestTime: (name) => `${name} जाने का सबसे अच्छा समय`,
  busyDaysTitle: "आगे बहुत भीड़ वाले दिन",
  busyDay: (name, date) => `${name}: ${date}`,
  tip: (s) => `मंदिर की सलाह: ${s}`,
  bestNoData: (temple) =>
    `${temple} की भीड़ का डेटा अभी नहीं है, इसलिए सबसे कम भीड़ का समय नहीं बता सकता। जो पता है, वह यह है।`,
};

const ta: TripPhrases = {
  tripAsk:
    "எந்தக் கோயில்கள் (5 வரை), எந்தத் தேதிகள் என்று சொல்லுங்கள், நாள்வாரியாகத் திட்டமிட்டுத் தருகிறேன். உதாரணம்: “மார்ச் 10 முதல் 14 காசி விஸ்வநாதர் மற்றும் அயோத்தி பயணம்”.",
  tripAnswer: (n, temples, from) => `${temples} — ${n} நாள் பயணத் திட்டம், ${from} முதல்.`,
  tripTooShort: (need, have) =>
    `இந்தப் பயணத்துக்கு சுமார் ${need} நாட்கள் தேவை, உங்கள் தேதிகளில் ${have} நாட்கள் உள்ளன. கூடுதல் நாட்களைச் சேர்த்துள்ளேன்.`,
  tripSpare: (n) => `ஓய்வு அல்லது தாமதத்துக்கு ${n} நாள் மீதம் உள்ளது.`,
  dayTitle: (i, date) => `நாள் ${i} — ${date}`,
  travelDay: (from, to, km, h) =>
    `${from} இலிருந்து ${to}: சாலை வழியாக சுமார் ${km} கி.மீ., சுமார் ${h} மணி நேரம் (தோராயம்). ரயில் அல்லது விமானம் பொதுவாக நல்லது.`,
  travelLeg: (from, km, h) =>
    `${from} இலிருந்து: சுமார் ${km} கி.மீ., சாலை வழியாக சுமார் ${h} மணி நேரம் (தோராயம்).`,
  open: (rows) => `திறந்திருக்கும் நேரம்: ${rows}.`,
  openUnknown: "நேரம் இன்னும் தெரியவில்லை — செல்லும் முன் அதிகாரப்பூர்வ இணையதளத்தைப் பாருங்கள்.",
  closedMoved: "முந்தைய நாள் கோயில் மூடியிருப்பதால் இந்த நாளுக்கு மாற்றப்பட்டது.",
  calmer: (times) => `கூட்டம் குறைவு: சுமார் ${times}.`,
  basisForecast: (sim) => (sim ? "எங்கள் முன்கணிப்பிலிருந்து — போலி (டெமோ) தரவு." : "எங்கள் முன்கணிப்பிலிருந்து."),
  basisPattern: (sim) =>
    sim
      ? "இந்தக் கிழமையின் வழக்கமான காத்திருப்பிலிருந்து — போலி (டெமோ) தரவு."
      : "இந்தக் கிழமையின் வழக்கமான காத்திருப்பிலிருந்து.",
  noCrowd: "இந்தக் கோயிலின் கூட்டத் தரவு இன்னும் இல்லை, எனவே கூட்டம் குறைந்த நேரத்தைச் சொல்ல முடியாது.",
  festival: (name) => `இந்த நாளில் ${name} — மிகப் பெரிய கூட்டம் எதிர்பார்க்கலாம்.`,
  bookSlots: (times) => `மந்திர் தர்ஷன் சேவாவில் முன்பதிவு: ${times}.`,
  bookNoSlots: "இந்த நாளில் இன்னும் திறந்த நேரம் இல்லை.",
  bookOfficial: "கோயிலின் அதிகாரப்பூர்வ இணையதளத்தில் முன்பதிவு செய்யுங்கள்.",
  bookInfo: "இணைய முன்பதிவு இல்லை: நேரடியாக தரிசனத்துக்குச் செல்லலாம்.",
  demo: "இது ஒரு கற்பனை டெமோ கோயில்.",
  actPlan: "முழுத் திட்டத்தைத் திற",
  actPlanner: "பயணத் திட்டமிடலைத் திற",
  actBookAt: (name, time) => `${name} முன்பதிவு ${time}`,
  actOfficialAt: (name) => `${name}: அதிகாரப்பூர்வ இணையதளம்`,
  actBestTime: (name) => `${name} செல்ல சிறந்த நேரம்`,
  busyDaysTitle: "வரவிருக்கும் அதிக கூட்ட நாட்கள்",
  busyDay: (name, date) => `${name}: ${date}`,
  tip: (s) => `கோயிலின் குறிப்பு: ${s}`,
  bestNoData: (temple) =>
    `${temple} கூட்டத் தரவு இன்னும் இல்லை, எனவே கூட்டம் குறைந்த நேரத்தைச் சொல்ல முடியாது. தெரிந்தவை இதோ.`,
};

const te: TripPhrases = {
  tripAsk:
    "ఏ ఆలయాలు (5 వరకు), ఏ తేదీలు అని చెప్పండి, రోజువారీ ప్రణాళిక ఇస్తాను. ఉదాహరణ: “మార్చి 10 నుంచి 14 వరకు కాశీ విశ్వనాథ్ మరియు అయోధ్య యాత్ర”.",
  tripAnswer: (n, temples, from) => `${temples} — ${n} రోజుల యాత్రా ప్రణాళిక, ${from} నుంచి.`,
  tripTooShort: (need, have) =>
    `ఈ యాత్రకు సుమారు ${need} రోజులు కావాలి, మీ తేదీల్లో ${have} రోజులు ఉన్నాయి. అదనపు రోజులు జోడించాను.`,
  tripSpare: (n) => `విశ్రాంతి లేదా ఆలస్యం కోసం ${n} రోజులు మిగిలి ఉన్నాయి.`,
  dayTitle: (i, date) => `రోజు ${i} — ${date}`,
  travelDay: (from, to, km, h) =>
    `${from} నుంచి ${to}: రోడ్డు మార్గంలో సుమారు ${km} కి.మీ., సుమారు ${h} గంటలు (అంచనా). రైలు లేదా విమానం సాధారణంగా మంచిది.`,
  travelLeg: (from, km, h) => `${from} నుంచి: సుమారు ${km} కి.మీ., రోడ్డు మార్గంలో సుమారు ${h} గంటలు (అంచనా).`,
  open: (rows) => `తెరిచి ఉండే సమయం: ${rows}.`,
  openUnknown: "సమయాలు ఇంకా తెలియవు — వెళ్లే ముందు అధికారిక వెబ్‌సైట్ చూడండి.",
  closedMoved: "ముందు రోజు ఆలయం మూసి ఉన్నందున ఈ రోజుకు మార్చాము.",
  calmer: (times) => `రద్దీ తక్కువ: సుమారు ${times}.`,
  basisForecast: (sim) => (sim ? "మా అంచనా నుంచి — అనుకరణ (డెమో) డేటా." : "మా అంచనా నుంచి."),
  basisPattern: (sim) =>
    sim ? "ఈ వారపు రోజు సాధారణ నిరీక్షణ నుంచి — అనుకరణ (డెమో) డేటా." : "ఈ వారపు రోజు సాధారణ నిరీక్షణ నుంచి.",
  noCrowd: "ఈ ఆలయపు రద్దీ డేటా ఇంకా లేదు, కాబట్టి తక్కువ రద్దీ సమయం చెప్పలేను.",
  festival: (name) => `ఈ రోజు ${name} — చాలా భారీ రద్దీ ఉండవచ్చు.`,
  bookSlots: (times) => `మందిర్ దర్శన్ సేవలో బుకింగ్: ${times}.`,
  bookNoSlots: "ఈ రోజు ఇంకా తెరిచిన సమయాలు లేవు.",
  bookOfficial: "ఆలయ అధికారిక వెబ్‌సైట్‌లో బుక్ చేయండి.",
  bookInfo: "ఆన్‌లైన్ బుకింగ్ లేదు: నేరుగా దర్శనానికి వెళ్లవచ్చు.",
  demo: "ఇది ఒక కల్పిత డెమో ఆలయం.",
  actPlan: "పూర్తి ప్రణాళిక తెరవండి",
  actPlanner: "యాత్రా ప్లానర్ తెరవండి",
  actBookAt: (name, time) => `${name} బుక్ చేయండి ${time}`,
  actOfficialAt: (name) => `${name}: అధికారిక వెబ్‌సైట్`,
  actBestTime: (name) => `${name} వెళ్లడానికి ఉత్తమ సమయం`,
  busyDaysTitle: "రాబోయే అధిక రద్దీ రోజులు",
  busyDay: (name, date) => `${name}: ${date}`,
  tip: (s) => `ఆలయ సూచన: ${s}`,
  bestNoData: (temple) => `${temple} రద్దీ డేటా ఇంకా లేదు, కాబట్టి తక్కువ రద్దీ సమయం చెప్పలేను. తెలిసినవి ఇవిగో.`,
};

const TRIP: Record<SupportedLocale, TripPhrases> = { en, hi, ta, te };

export function tripAsk(locale: SupportedLocale): { answer: string; action: NaradAction } {
  const P = TRIP[locale];
  return { answer: P.tripAsk, action: { kind: "trip", label: P.actPlanner, href: "/trip-planner" } };
}

export function tripPlanHref(plan: TripPlan): string {
  const slugs = plan.days.flatMap((d) => d.stops.map((s) => s.temple.slug));
  return `/trip-planner?temples=${slugs.join(",")}&from=${plan.from}&to=${plan.requestedTo ?? plan.to}`;
}

/** Words a trip plan: an answer, one section per day, and booking / open-plan buttons. */
export function tripReply(
  plan: TripPlan,
  locale: SupportedLocale,
): { answers: string[]; sections: NaradSection[]; actions: NaradAction[] } {
  const P = TRIP[locale];
  const names = plan.days.flatMap((d) => d.stops.map((s) => s.temple.name));
  const answers = [P.tripAnswer(plan.days.length, joinList(names, locale), longDate(plan.from, locale))];
  if (plan.warnings.some((w) => w.code === "NOT_ENOUGH_DAYS") && plan.requestedTo)
    answers.push(P.tripTooShort(plan.daysNeeded, plan.days.filter((d) => !d.beyondRequested).length));
  else if (plan.spareDays > 0) answers.push(P.tripSpare(plan.spareDays));

  const sections: NaradSection[] = [];
  const actions: NaradAction[] = [{ kind: "trip", label: P.actPlan, href: tripPlanHref(plan) }];
  plan.days.forEach((d, i) => {
    const lines: string[] = [];
    let notice = false;
    if (d.travel) {
      const to = d.stops[0]?.temple.name ?? plan.days[i + 1]?.stops[0]?.temple.name ?? "";
      lines.push(P.travelDay(d.travel.fromName, to, d.travel.roadKmApprox, d.travel.hoursApprox));
    }
    for (const s of d.stops) {
      lines.push(`${s.temple.name} (${s.temple.city})`);
      lines.push(...stopLines(s, P, locale, plan, d.date));
      if (s.festivals.some((f) => f.busy || f.atTemple) || s.temple.bookingMode === "DEMO") notice = true;
      const slot = s.booking.slots[0];
      if (slot)
        actions.push({
          kind: "book",
          label: P.actBookAt(s.temple.name, friendlyTime(slot.localStart, locale)),
          href: `/book?slot=${slot.slotId}`,
        });
      else if (s.booking.mode === "EXTERNAL_OFFICIAL" && s.booking.officialUrl)
        actions.push({
          kind: "official",
          label: P.actOfficialAt(s.temple.name),
          href: s.booking.officialUrl,
        });
    }
    sections.push({
      title: P.dayTitle(i + 1, longDate(d.date, locale)),
      lines,
      tone: notice ? "notice" : "normal",
      source: null,
    });
  });
  return { answers, sections, actions };
}

function stopLines(
  s: TripStop,
  P: TripPhrases,
  locale: SupportedLocale,
  plan: TripPlan,
  date: string,
): string[] {
  const out: string[] = [];
  const v = s.visit;
  if (v) {
    const text = prompts[locale];
    if (v.arrive && v.leaveBy)
      out.push(
        text.arrival +
          " · " +
          friendlyTime(v.arrive, locale) +
          " · " +
          text.until +
          " " +
          friendlyTime(v.leaveBy, locale) +
          " IST",
      );
    if (v.basis === "NO_FIT") out.push(text.noFit);
    if (v.restMinutes) out.push(text.rest);
    if (v.groupTooLarge) out.push(text.large);
    if (v.accessibility) out.push(text.access + " · " + v.accessibility);
  }
  if (s.travel) out.push(P.travelLeg(s.travel.fromName, s.travel.roadKmApprox, s.travel.hoursApprox));
  if (plan.warnings.some((w) => w.code === "CLOSED_MOVED" && w.temple === s.temple.slug && w.date === date))
    out.push(P.closedMoved);
  if (s.opening.length)
    out.push(
      P.open(
        s.opening.map((o) => `${friendlyTime(o.opens, locale)}–${friendlyTime(o.closes, locale)}`).join(", "),
      ),
    );
  else if (!s.timingsKnown) out.push(P.openUnknown);
  if (s.calmer.basis === "NONE" || !s.calmer.hours.length) out.push(P.noCrowd);
  else {
    const sim = s.calmer.dataClass === "SIMULATED";
    out.push(
      `${P.calmer(
        joinList(
          s.calmer.hours.map((h) => friendlyHour(h.hour, locale)),
          locale,
        ),
      )} ${s.calmer.basis === "FORECAST" ? P.basisForecast(sim) : P.basisPattern(sim)}`,
    );
  }
  for (const f of s.festivals.filter((f) => f.busy || f.atTemple)) out.push(P.festival(f.name));
  if (s.booking.mode === "NATIVE" || s.booking.mode === "DEMO") {
    out.push(
      s.booking.slots.length
        ? P.bookSlots(s.booking.slots.map((x) => friendlyTime(x.localStart, locale)).join(", "))
        : P.bookNoSlots,
    );
    if (s.booking.mode === "DEMO") out.push(P.demo);
  } else out.push(s.booking.mode === "EXTERNAL_OFFICIAL" ? P.bookOfficial : P.bookInfo);
  return out;
}

/**
 * Extra "best time" facts for a temple question: busy festival days ahead and the temple's own tip, plus a link to
 * the best-time page. `hadCrowd` says whether the crowd answer already named calmer hours.
 */
export function bestTimeExtras(
  b: BestTimeToVisit,
  locale: SupportedLocale,
  hadCrowd: boolean,
): { answer: string | null; sections: NaradSection[]; action: NaradAction } {
  const P = TRIP[locale];
  const sections: NaradSection[] = [];
  const busy = b.festivals.filter((f) => f.busy).slice(0, 4);
  if (busy.length)
    sections.push({
      title: P.busyDaysTitle,
      lines: busy.map((f) => P.busyDay(f.name, longDate(f.startsOn, locale))),
      tone: "notice",
      source: null,
    });
  if (b.visitingTips)
    sections.push({
      title: P.actBestTime(b.temple.name),
      lines: [P.tip(b.visitingTips.split(/(?<=[.!?।])\s+/)[0]!)],
      tone: "normal",
      source: null,
    });
  return {
    answer: hadCrowd ? null : P.bestNoData(b.temple.name),
    sections,
    action: {
      kind: "best-time",
      label: P.actBestTime(b.temple.name),
      href: `/temples/${b.temple.slug}/best-time-to-visit`,
    },
  };
}
