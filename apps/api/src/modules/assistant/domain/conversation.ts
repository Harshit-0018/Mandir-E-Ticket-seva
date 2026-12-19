import type { NaradTrip, SupportedLocale, TripPlan } from "@mds/contracts";
import { friendlyTime, longDate } from "./format.js";

// The model writes a short greeting and chooses how to introduce the verified answer.
// Only these non-factual clauses and a single insertion point can cross the trust boundary.
export function renderOpening(template: unknown, answer: string, language: SupportedLocale | "hinglish") {
  if (typeof template !== "string" || template.length > 120) return answer;
  const grammar = {
    en: /^(?:Namaste|Welcome|Of course|Happy to help)[!, .]+(?:Let’s plan this together\. |Here’s what I found\. )?\{answer\}$/u,
    hinglish:
      /^(?:Namaste|Bilkul|Ji zaroor|Har Har Mahadev)[!, .]+(?:Chaliye, milkar plan banate hain\. |Zaroor\. )?\{answer\}$/u,
    hi: /^(?:नमस्ते|बिल्कुल|ज़रूर|जी ज़रूर)[!,। .]+\{answer\}$/u,
    ta: /^(?:வணக்கம்|நிச்சயமாக)[!, .]+\{answer\}$/u,
    te: /^(?:నమస్కారం|తప్పకుండా)[!, .]+\{answer\}$/u,
  };
  return grammar[language].test(template) ? template.replace("{answer}", () => answer) : answer;
}

export function preferencesForChat(q: string, previous?: NaradTrip) {
  return {
    hinglish:
      previous?.hinglish ||
      /\b(?:log hain|hum|mujhe|aaj|kaise|kitni|kya hai|kitne|mandir mein|mummy papa|jaana|jana hai|bheed|baje|darshan kar|bana do|chaar|shaam|kal|parso)\b/.test(
        q,
      ) ||
      undefined,
    family:
      previous?.family ||
      /\b(?:mummy|papa|parents?|mammi|mata pita)\b|माता.?पिता|பெற்றோர்|తల్లిదండ్ర/.test(q) ||
      undefined,
    quiet:
      previous?.quiet ||
      /quieter|less crowd|avoid crowds|bheed|bhid|कम भीड़|கூட்டம் குறை|రద్దీ తక్కువ/.test(q) ||
      undefined,
  };
}

export function askDate(trip: NaradTrip, locale: SupportedLocale, names: string, known: boolean) {
  const n = trip.party;
  const group = known ? " (" + n + ")" : "";
  if (trip.hinglish && locale === "en")
    return (
      (known ? "Aap " + n + " logon ke liye " : "Aapke liye ") +
      names +
      " ka plan banate hain." +
      (trip.family && trip.pace === "relaxed"
        ? " Parivaar ke saath aaram se darshan ke liye thoda extra waqt rakhenge."
        : "") +
      (trip.quiet ? " Bheed ka andaaza mila toh kam bheed wale samay bhi dekhenge." : "") +
      (known ? " Aap kis din jaana chahenge?" : " Aap kis din jaana chahenge aur kitne log honge?")
    );
  return {
    en:
      "Let’s plan your visit to " +
      names +
      (known ? " for " + n + (n === 1 ? " person" : " people") : "") +
      "." +
      (trip.family && trip.pace === "relaxed" ? " I’ll allow time for breaks between stops." : "") +
      (known
        ? " What day would you like to go?"
        : " When are you going, and how many people will be travelling?"),
    hi: names + group + " के दर्शन की योजना बनाते हैं। आप किस दिन जाना चाहेंगे?" + (known ? "" : " कितने लोग होंगे?"),
    ta:
      names +
      group +
      " தரிசனத்தைத் திட்டமிடலாம். எந்த நாளில் செல்ல விரும்புகிறீர்கள்?" +
      (known ? "" : " எத்தனை பேர் வருவீர்கள்?"),
    te: names + group + " దర్శనం కోసం ప్రణాళిక చేద్దాం. ఏ రోజు వెళ్లాలనుకుంటున్నారు?" + (known ? "" : " ఎంతమంది వెళ్తున్నారు?"),
  }[locale];
}

// Fill only a validated sentence with the planner's own times. A missing arrival never becomes advice.
export function visitLine(
  template: string | undefined,
  name: string,
  time: string | null,
  hinglish: boolean,
) {
  if (!time || !template) return "";
  const grammar = hinglish
    ? /^\{temple\} (?:ke liye|mein) \{time\} (?:par|tak) pahunchne ki koshish (?:karein|kijiye)\.$/
    : /^For \{temple\}, (?:aim|try) to arrive (?:at|by) \{time\}\.$/;
  if (!grammar.test(template)) return "";
  return " " + template.replace(/\{temple\}|\{time\}/g, (k) => (k === "{temple}" ? name : time + " IST"));
}
export function personalise(
  answer: string,
  trip: NaradTrip,
  plan: TripPlan,
  locale: SupportedLocale,
  visit?: string,
) {
  const first = plan.days.flatMap((d) => d.stops)[0];
  if (!first) return answer;
  const time = first.visit?.arrive ? friendlyTime(first.visit.arrive, locale) : null;
  const noData = trip.quiet && first.calmer.hours.length === 0;
  const n = trip.party;
  const name = first.temple.name;
  if (trip.hinglish && locale === "en") {
    const summary =
      (n > 1 ? "Aap " + n + " logon" : "Aap") +
      (n > 1 ? " ke liye " : "ke liye ") +
      longDate(plan.from, locale) +
      " se " +
      (plan.days.length + plan.spareDays) +
      " din ka plan hai." +
      (plan.spareDays ? " Ismein " + plan.spareDays + " din aaram ya safar ke liye khaali hain." : "");
    const arrival =
      visitLine(visit, name, time, true) ||
      (time ? " " + name + " ke liye " + time + " IST ka sujhaav hai." : "");
    const caution = noData
      ? " " + name + " mein bheed ka bharosemand andaaza nahi hai, isliye kam bheed ka vaada nahi kar sakta."
      : "";
    return (
      summary +
      arrival +
      caution +
      (plan.warnings.some((w) => w.code === "NOT_ENOUGH_DAYS") ? " " + answer : "")
    );
  }
  if (n === 1 && !trip.family && !trip.quiet) return answer;
  const extra = {
    en:
      (n > 1 ? " I’ve planned for " + n + " people." : "") +
      (visitLine(visit, name, time, false) ||
        (time ? " For " + name + ", aim to arrive at " + time + " IST." : "")) +
      (noData ? " I can’t confirm a quieter hour there with the data available." : ""),
    hi:
      (n > 1 ? " यह योजना " + n + " लोगों के लिए है।" : "") +
      (time ? " " + name + " के लिए सुझाया समय " + time + " IST है।" : "") +
      (noData ? " कम भीड़ वाले समय की पुष्टि नहीं कर सकता।" : ""),
    ta:
      (n > 1 ? " இது " + n + " பேருக்கான திட்டம்." : "") +
      (time ? " " + name + " வருகைக்கான பரிந்துரை " + time + " IST." : "") +
      (noData ? " கூட்டம் குறைவாக இருக்கும் நேரத்தை உறுதிப்படுத்த முடியவில்லை." : ""),
    te:
      (n > 1 ? " ఇది " + n + " మంది కోసం." : "") +
      (time ? " " + name + " వద్దకు " + time + " ISTకి చేరుకోవాలని సూచిస్తున్నాను." : "") +
      (noData ? " రద్దీ తక్కువగా ఉండే సమయాన్ని నిర్ధారించలేను." : ""),
  };
  return answer + extra[locale];
}
