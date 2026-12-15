import type { Locale } from "./locales";

/**
 * Deity names in Hindi, Tamil and Telugu (ADR-053), for display only: filters and links keep the English
 * name the catalogue stores. A name not listed here is shown as it is.
 */
const NAMES: Record<string, [hi: string, ta: string, te: string]> = {
  Shiva: ["शिव", "சிவன்", "శివుడు"],
  Venkateswara: ["वेंकटेश्वर", "வேங்கடேஸ்வரர்", "వేంకటేశ్వరుడు"],
  "Vaishno Devi": ["वैष्णो देवी", "வைஷ்ணோ தேவி", "వైష్ణో దేవి"],
  Ganesha: ["गणेश", "விநாயகர்", "గణేశుడు"],
  "Sai Baba": ["साईं बाबा", "சாய்பாபா", "సాయిబాబా"],
  Jagannath: ["जगन्नाथ", "ஜகந்நாதர்", "జగన్నాథుడు"],
  Balabhadra: ["बलभद्र", "பலபத்ரர்", "బలభద్రుడు"],
  Subhadra: ["सुभद्रा", "சுபத்திரை", "సుభద్ర"],
  Meenakshi: ["मीनाक्षी", "மீனாட்சி", "మీనాక్షి"],
  Sundareswarar: ["सुंदरेश्वरर", "சுந்தரேஸ்வரர்", "సుందరేశ్వరుడు"],
  Krishna: ["कृष्ण", "கிருஷ்ணர்", "కృష్ణుడు"],
  Ayyappa: ["अय्यप्पा", "ஐயப்பன்", "అయ్యప్ప"],
  Kamakhya: ["कामाख्या", "காமாக்யா", "కామాఖ్య"],
  Rama: ["राम", "ராமர்", "రాముడు"],
  Vishnu: ["विष्णु", "விஷ்ணு", "విష్ణువు"],
  Bhramaramba: ["भ्रमरांबा", "பிரமராம்பா", "భ్రమరాంబ"],
  Ranganayaki: ["रंगनायकी", "ரங்கநாயகி", "రంగనాయకి"],
  Durga: ["दुर्गा", "துர்கை", "దుర్గ"],
  Kali: ["काली", "காளி", "కాళి"],
  Bhavani: ["भवानी", "பவானி", "భవాని"],
  Swaminarayan: ["स्वामिनारायण", "சுவாமிநாராயண்", "స్వామినారాయణ్"],
  Amba: ["अंबा", "அம்பா", "అంబ"],
  Vitthal: ["विट्ठल", "விட்டலர்", "విఠలుడు"],
  Rukmini: ["रुक्मिणी", "ருக்மிணி", "రుక్మిణి"],
  Narasimha: ["नरसिंह", "நரசிம்மர்", "నరసింహుడు"],
  Lakshmi: ["लक्ष्मी", "லட்சுமி", "లక్ష్మి"],
  Murugan: ["मुरुगन", "முருகன்", "మురుగన్"],
};

const INDEX: Record<Exclude<Locale, "en">, number> = { hi: 0, ta: 1, te: 2 };

export function deityName(name: string, locale: Locale): string {
  if (locale === "en") return name;
  return NAMES[name]?.[INDEX[locale]] ?? name;
}
