import type { SupportedLocale } from "@mds/contracts";

/** Emergency mode messages (ADR-049). The temple's own message is quoted as written by its staff. */
export interface EmergencyFacts {
  templeName: string;
  message: string;
  link: string;
  demo: boolean;
}

type Copy = {
  startTitle: string;
  startBody: string;
  endTitle: string;
  endBody: string;
  endDefault: string;
  emailFoot: string;
  demo: string;
};

const COPY: Record<SupportedLocale, Copy> = {
  en: {
    startTitle: "⚠️ Emergency at {temple}",
    startBody:
      "{message}\nNew bookings are stopped. Your booking is not cancelled; follow the temple staff's instructions.",
    endTitle: "{temple}: emergency over",
    endBody: "{message}\nBookings are open again.",
    endDefault: "The emergency is over.",
    emailFoot:
      "Latest updates: {link}\n\nYou are receiving this because you have a booking at this temple today.",
    demo: "[Demo] ",
  },
  hi: {
    startTitle: "⚠️ {temple} में आपात स्थिति",
    startBody: "{message}\nनई बुकिंग रोक दी गई है। आपकी बुकिंग रद्द नहीं हुई है; मंदिर कर्मचारियों के निर्देश मानें।",
    endTitle: "{temple}: आपात स्थिति समाप्त",
    endBody: "{message}\nबुकिंग फिर से खुल गई है।",
    endDefault: "आपात स्थिति समाप्त हो गई है।",
    emailFoot: "ताज़ा जानकारी: {link}\n\nयह संदेश इसलिए मिला क्योंकि आज इस मंदिर में आपकी बुकिंग है।",
    demo: "[डेमो] ",
  },
  ta: {
    startTitle: "⚠️ {temple} இல் அவசர நிலை",
    startBody:
      "{message}\nபுதிய முன்பதிவுகள் நிறுத்தப்பட்டுள்ளன. உங்கள் முன்பதிவு ரத்து செய்யப்படவில்லை; கோவில் பணியாளர்களின் வழிகாட்டுதலைப் பின்பற்றுங்கள்.",
    endTitle: "{temple}: அவசர நிலை முடிந்தது",
    endBody: "{message}\nமுன்பதிவுகள் மீண்டும் திறக்கப்பட்டுள்ளன.",
    endDefault: "அவசர நிலை முடிந்தது.",
    emailFoot: "சமீபத்திய தகவல்: {link}\n\nஇன்று இந்தக் கோவிலில் உங்களுக்கு முன்பதிவு உள்ளதால் இந்தச் செய்தி அனுப்பப்பட்டது.",
    demo: "[மாதிரி] ",
  },
  te: {
    startTitle: "⚠️ {temple}లో అత్యవసర పరిస్థితి",
    startBody: "{message}\nకొత్త బుకింగ్‌లు ఆపివేయబడ్డాయి. మీ బుకింగ్ రద్దు కాలేదు; ఆలయ సిబ్బంది సూచనలు పాటించండి.",
    endTitle: "{temple}: అత్యవసర పరిస్థితి ముగిసింది",
    endBody: "{message}\nబుకింగ్‌లు మళ్ళీ తెరిచారు.",
    endDefault: "అత్యవసర పరిస్థితి ముగిసింది.",
    emailFoot: "తాజా సమాచారం: {link}\n\nఈ రోజు ఈ ఆలయంలో మీకు బుకింగ్ ఉన్నందున ఈ సందేశం పంపబడింది.",
    demo: "[డెమో] ",
  },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** Short title and body for an app notification or a chat message. */
export function emergencyCopy(
  locale: SupportedLocale,
  f: EmergencyFacts,
  phase: "start" | "end",
): { title: string; body: string } {
  const c = COPY[locale] ?? COPY.en;
  const message = phase === "end" && !f.message.trim() ? c.endDefault : f.message.trim();
  const v = { temple: f.templeName, message };
  return {
    title: (f.demo ? c.demo : "") + fill(phase === "start" ? c.startTitle : c.endTitle, v),
    body: fill(phase === "start" ? c.startBody : c.endBody, v),
  };
}

export function emergencyEmail(
  locale: SupportedLocale,
  f: EmergencyFacts,
  phase: "start" | "end",
): { subject: string; text: string } {
  const c = COPY[locale] ?? COPY.en;
  const { title, body } = emergencyCopy(locale, f, phase);
  return { subject: title, text: `${body}\n\n${fill(c.emailFoot, { link: f.link })}\n` };
}
