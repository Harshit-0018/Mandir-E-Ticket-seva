import type { DateBasis, FestivalKind, StateCode } from "@mds/contracts";
import { DATE_NOTES_TA } from "./festival-data-ta.js";
import { DATE_NOTES_TE } from "./festival-data-te.js";

/**
 * Festival dates for 2026–2028 (R3, ADR-039), researched on 5 Dec 2026.
 *
 * Dates: Drik Panchang's Hindu calendar computed for New Delhi (geoname 1261481), cross-checked against other
 * published calendars (CalendarLabs, Hindu Blog, public-holiday lists) for Holi, Maha Shivaratri,
 * Janmashtami, Navratri, Dussehra and Diwali in each year. Regional calendars can put a festival a day
 * earlier or later. Ambubachi Mela 2026 was announced by the Kamakhya temple; later years follow its usual
 * fixed dates until announced. Descriptions are our own words.
 */
export interface FestivalDef {
  key: string;
  nameEn: string;
  nameHi: string;
  kind: FestivalKind;
  regions: StateCode[];
  descriptionEn: string;
  descriptionHi: string;
  busy: boolean;
}

export interface FestivalDate {
  key: string;
  startsOn: string;
  endsOn?: string;
  dateBasis?: DateBasis;
  dateNoteEn?: string;
  dateNoteHi?: string;
  dateNoteTa?: string;
  dateNoteTe?: string;
  source?: { title: string; url: string };
}

export const VERIFIED_AT = "2026-12-05";

const drik = (year: number) => ({
  title: `Drik Panchang — Hindu calendar ${year} (New Delhi)`,
  url: `https://www.drikpanchang.com/calendars/hindu/hinducalendar.html?year=${year}&geoname-id=1261481`,
});

export const FESTIVALS: FestivalDef[] = [
  {
    key: "makar-sankranti",
    nameEn: "Makar Sankranti",
    nameHi: "मकर संक्रांति",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The sun enters Capricorn: holy dips, til-gud sweets and kite flying across India.",
    descriptionHi: "सूर्य का मकर राशि में प्रवेश: पवित्र स्नान, तिल-गुड़ और पतंगबाज़ी।",
    busy: true,
  },
  {
    key: "pongal",
    nameEn: "Pongal",
    nameHi: "पोंगल",
    kind: "REGIONAL",
    regions: ["TN", "PY"],
    descriptionEn:
      "Tamil harvest festival of thanksgiving, with the first rice of the season cooked as pongal.",
    descriptionHi: "तमिल फसल उत्सव, जिसमें नई फसल के चावल से पोंगल बनाया जाता है।",
    busy: false,
  },
  {
    key: "vasant-panchami",
    nameEn: "Vasant Panchami",
    nameHi: "वसंत पंचमी",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Welcomes spring and honours Goddess Saraswati, the goddess of learning.",
    descriptionHi: "वसंत का स्वागत और विद्या की देवी सरस्वती की पूजा।",
    busy: false,
  },
  {
    key: "maha-shivaratri",
    nameEn: "Maha Shivaratri",
    nameHi: "महाशिवरात्रि",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The great night of Lord Shiva: fasting and worship through the night.",
    descriptionHi: "भगवान शिव की महान रात्रि: उपवास और रात भर पूजा।",
    busy: true,
  },
  {
    key: "holika-dahan",
    nameEn: "Holika Dahan",
    nameHi: "होलिका दहन",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The bonfire on the eve of Holi, marking the victory of good over evil.",
    descriptionHi: "होली की पूर्व संध्या पर होलिका दहन, बुराई पर अच्छाई की जीत।",
    busy: false,
  },
  {
    key: "holi",
    nameEn: "Holi",
    nameHi: "होली",
    kind: "NATIONAL",
    regions: [],
    descriptionEn:
      "The festival of colours, celebrated with special fervour in Braj (Mathura and Vrindavan).",
    descriptionHi: "रंगों का त्योहार, जो ब्रज (मथुरा-वृंदावन) में विशेष धूमधाम से मनाया जाता है।",
    busy: true,
  },
  {
    key: "ugadi",
    nameEn: "Ugadi",
    nameHi: "उगादि",
    kind: "REGIONAL",
    regions: ["AP", "TS", "KA"],
    descriptionEn: "New Year's day for Telugu and Kannada speakers.",
    descriptionHi: "तेलुगु और कन्नड़ भाषियों का नव वर्ष।",
    busy: false,
  },
  {
    key: "gudi-padwa",
    nameEn: "Gudi Padwa",
    nameHi: "गुड़ी पड़वा",
    kind: "REGIONAL",
    regions: ["MH", "GA"],
    descriptionEn: "Marathi New Year, when a gudi (decorated pole) is raised at homes.",
    descriptionHi: "मराठी नव वर्ष, जब घरों पर गुड़ी फहराई जाती है।",
    busy: false,
  },
  {
    key: "chaitra-navratri",
    nameEn: "Chaitra Navratri",
    nameHi: "चैत्र नवरात्रि",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Nine nights of worship of the Goddess in spring, ending on Ram Navami.",
    descriptionHi: "वसंत में देवी की नौ रात्रियों की उपासना, जो राम नवमी पर पूरी होती है।",
    busy: true,
  },
  {
    key: "ram-navami",
    nameEn: "Ram Navami",
    nameHi: "राम नवमी",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Birthday of Lord Rama.",
    descriptionHi: "भगवान राम का जन्मोत्सव।",
    busy: true,
  },
  {
    key: "hanuman-jayanti",
    nameEn: "Hanuman Jayanti",
    nameHi: "हनुमान जयंती",
    kind: "NATIONAL",
    regions: [],
    descriptionEn:
      "Birthday of Lord Hanuman (observed on this day in North India; some regions observe it later).",
    descriptionHi: "हनुमान जी का जन्मोत्सव (उत्तर भारत में इस दिन; कुछ क्षेत्रों में बाद में)।",
    busy: false,
  },
  {
    key: "akshaya-tritiya",
    nameEn: "Akshaya Tritiya",
    nameHi: "अक्षय तृतीया",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "An auspicious day for new beginnings, charity and worship.",
    descriptionHi: "नए कार्य, दान और पूजा के लिए शुभ दिन।",
    busy: false,
  },
  {
    key: "ambubachi-mela",
    nameEn: "Ambubachi Mela",
    nameHi: "अम्बुबाची मेला",
    kind: "TEMPLE",
    regions: ["AS"],
    descriptionEn:
      "Kamakhya's annual festival. The sanctum stays closed for three days and reopens on the last day.",
    descriptionHi: "कामाख्या का वार्षिक उत्सव। गर्भगृह तीन दिन बंद रहता है और अंतिम दिन खुलता है।",
    busy: true,
  },
  {
    key: "rath-yatra",
    nameEn: "Jagannath Rath Yatra",
    nameHi: "जगन्नाथ रथ यात्रा",
    kind: "REGIONAL",
    regions: ["OD"],
    descriptionEn: "Lord Jagannath, Balabhadra and Subhadra ride their chariots through Puri.",
    descriptionHi: "भगवान जगन्नाथ, बलभद्र और सुभद्रा पुरी में रथ पर विराजते हैं।",
    busy: true,
  },
  {
    key: "guru-purnima",
    nameEn: "Guru Purnima",
    nameHi: "गुरु पूर्णिमा",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "A day to honour one's guru and teachers.",
    descriptionHi: "गुरु और शिक्षकों के सम्मान का दिन।",
    busy: true,
  },
  {
    key: "raksha-bandhan",
    nameEn: "Raksha Bandhan",
    nameHi: "रक्षा बंधन",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Sisters tie a rakhi on their brothers' wrists.",
    descriptionHi: "बहनें भाइयों की कलाई पर राखी बांधती हैं।",
    busy: false,
  },
  {
    key: "janmashtami",
    nameEn: "Krishna Janmashtami",
    nameHi: "कृष्ण जन्माष्टमी",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Birth of Lord Krishna, celebrated at midnight.",
    descriptionHi: "भगवान कृष्ण का जन्मोत्सव, जो मध्यरात्रि को मनाया जाता है।",
    busy: true,
  },
  {
    key: "ganesh-chaturthi",
    nameEn: "Ganesh Chaturthi",
    nameHi: "गणेश चतुर्थी",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Birth of Lord Ganesha; the festival continues for ten days in Maharashtra.",
    descriptionHi: "भगवान गणेश का जन्मोत्सव; महाराष्ट्र में यह दस दिन तक चलता है।",
    busy: true,
  },
  {
    key: "onam",
    nameEn: "Onam (Thiruvonam)",
    nameHi: "ओणम (तिरुवोणम)",
    kind: "REGIONAL",
    regions: ["KL"],
    descriptionEn: "Kerala's harvest festival, welcoming King Mahabali.",
    descriptionHi: "केरल का फसल उत्सव, राजा महाबली के स्वागत में।",
    busy: false,
  },
  {
    key: "sharad-navratri",
    nameEn: "Sharad Navratri",
    nameHi: "शारदीय नवरात्रि",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Nine nights of worship of Goddess Durga in autumn.",
    descriptionHi: "शरद ऋतु में मां दुर्गा की नौ रात्रियों की उपासना।",
    busy: true,
  },
  {
    key: "durga-ashtami",
    nameEn: "Durga Ashtami",
    nameHi: "दुर्गा अष्टमी",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The eighth day of Navratri, the high point of Durga Puja.",
    descriptionHi: "नवरात्रि का आठवां दिन, दुर्गा पूजा का मुख्य दिन।",
    busy: true,
  },
  {
    key: "dussehra",
    nameEn: "Dussehra (Vijayadashami)",
    nameHi: "दशहरा (विजयादशमी)",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Victory of good over evil, the day after Navratri ends.",
    descriptionHi: "बुराई पर अच्छाई की जीत, नवरात्रि के बाद का दिन।",
    busy: true,
  },
  {
    key: "dhanteras",
    nameEn: "Dhanteras",
    nameHi: "धनतेरस",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The first day of the Diwali festivities.",
    descriptionHi: "दीपावली उत्सव का पहला दिन।",
    busy: false,
  },
  {
    key: "diwali",
    nameEn: "Diwali (Lakshmi Puja)",
    nameHi: "दीपावली (लक्ष्मी पूजा)",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "The festival of lights and the worship of Goddess Lakshmi.",
    descriptionHi: "दीपों का त्योहार और मां लक्ष्मी की पूजा।",
    busy: true,
  },
  {
    key: "govardhan-puja",
    nameEn: "Govardhan Puja",
    nameHi: "गोवर्धन पूजा",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Honours Lord Krishna lifting the Govardhan hill; annakut offerings in temples.",
    descriptionHi: "श्रीकृष्ण के गोवर्धन पर्वत उठाने की स्मृति; मंदिरों में अन्नकूट।",
    busy: true,
  },
  {
    key: "bhai-dooj",
    nameEn: "Bhai Dooj",
    nameHi: "भाई दूज",
    kind: "NATIONAL",
    regions: [],
    descriptionEn: "Sisters pray for their brothers' well-being; the last day of Diwali.",
    descriptionHi: "बहनें भाइयों की मंगलकामना करती हैं; दीपावली का अंतिम दिन।",
    busy: false,
  },
  {
    key: "chhath-puja",
    nameEn: "Chhath Puja",
    nameHi: "छठ पूजा",
    kind: "REGIONAL",
    regions: ["BR", "JH", "UP"],
    descriptionEn: "Worship of the Sun God at rivers and ponds at sunset and sunrise.",
    descriptionHi: "नदी-तालाबों पर सूर्यास्त और सूर्योदय के समय सूर्य देव की उपासना।",
    busy: false,
  },
  {
    key: "kartik-purnima",
    nameEn: "Kartik Purnima (Dev Deepawali)",
    nameHi: "कार्तिक पूर्णिमा (देव दीपावली)",
    kind: "NATIONAL",
    regions: [],
    descriptionEn:
      "Full moon of Kartik: holy dips, and the ghats of Varanasi lit with lamps for Dev Deepawali.",
    descriptionHi: "कार्तिक पूर्णिमा: पवित्र स्नान, और देव दीपावली पर वाराणसी के घाट दीपों से जगमगाते हैं।",
    busy: true,
  },
  {
    key: "vaikuntha-ekadashi",
    nameEn: "Vaikuntha Ekadashi",
    nameHi: "वैकुंठ एकादशी",
    kind: "REGIONAL",
    regions: ["AP", "TS", "TN", "KA"],
    descriptionEn:
      "The Vaikuntha Dwaram (northern gate) opens at Vishnu temples such as Tirumala and Srirangam.",
    descriptionHi: "तिरुमला और श्रीरंगम जैसे विष्णु मंदिरों में वैकुंठ द्वार खुलता है।",
    busy: true,
  },
];

const D = (key: string, startsOn: string, endsOn?: string): FestivalDate => ({ key, startsOn, endsOn });

const AMBUBACHI_EXPECTED = {
  dateBasis: "EXPECTED" as const,
  dateNoteEn:
    "Held on these dates every year; the temple announces exact closing and reopening times in June.",
  dateNoteHi: "हर वर्ष इन्हीं तारीखों पर; मंदिर जून में बंद होने और खुलने का सही समय घोषित करता है।",
  dateNoteTa: DATE_NOTES_TA.ambubachiExpected,
  dateNoteTe: DATE_NOTES_TE.ambubachiExpected,
};

export const FESTIVAL_DATES: Record<2026 | 2027 | 2028, FestivalDate[]> = {
  2026: [
    D("makar-sankranti", "2026-01-14"),
    D("pongal", "2026-01-14"),
    D("vasant-panchami", "2026-01-23"),
    D("maha-shivaratri", "2026-02-15"),
    D("holika-dahan", "2026-03-03"),
    D("holi", "2026-03-04"),
    D("ugadi", "2026-03-19"),
    D("gudi-padwa", "2026-03-19"),
    D("chaitra-navratri", "2026-03-19", "2026-03-26"),
    D("ram-navami", "2026-03-26"),
    D("hanuman-jayanti", "2026-04-02"),
    D("akshaya-tritiya", "2026-04-19"),
    {
      key: "ambubachi-mela",
      startsOn: "2026-06-22",
      endsOn: "2026-06-26",
      dateBasis: "ANNOUNCED",
      dateNoteEn: "The sanctum closed on 22 June and reopened for darshan on 26 June 2026.",
      dateNoteHi: "गर्भगृह 22 जून को बंद हुआ और 26 जून 2026 को दर्शन के लिए खुला।",
      dateNoteTa: DATE_NOTES_TA.ambubachi2026,
      dateNoteTe: DATE_NOTES_TE.ambubachi2026,
      source: {
        title: "India Today NE — Dates announced for Ambubachi Mela 2026 (20 May 2026)",
        url: "https://www.indiatodayne.in/assam/story/dates-announced-for-ambubachi-mela-2026-kamakhya-temple-begins-preparations-1394628-2026-05-20",
      },
    },
    D("rath-yatra", "2026-07-16"),
    D("guru-purnima", "2026-07-29"),
    D("onam", "2026-08-26"),
    D("raksha-bandhan", "2026-08-28"),
    D("janmashtami", "2026-09-04"),
    D("ganesh-chaturthi", "2026-09-14"),
    D("sharad-navratri", "2026-10-11", "2026-10-19"),
    D("durga-ashtami", "2026-10-19"),
    D("dussehra", "2026-10-20"),
    D("dhanteras", "2026-11-06"),
    D("diwali", "2026-11-08"),
    D("govardhan-puja", "2026-11-10"),
    D("bhai-dooj", "2026-11-11"),
    D("chhath-puja", "2026-11-15"),
    D("kartik-purnima", "2026-11-24"),
    {
      ...D("vaikuntha-ekadashi", "2026-12-20"),
      source: {
        title: "Drik Panchang — Vaikuntha Ekadashi 2026 (New Delhi)",
        url: "https://www.drikpanchang.com/ekadashis/vaikuntha/vaikuntha-ekadashi-date-time.html?year=2026&geoname-id=1261481",
      },
    },
  ],
  2027: [
    D("makar-sankranti", "2027-01-15"),
    D("pongal", "2027-01-15"),
    D("vasant-panchami", "2027-02-11"),
    D("maha-shivaratri", "2027-03-06"),
    D("holika-dahan", "2027-03-21"),
    D("holi", "2027-03-22"),
    D("ugadi", "2027-04-07"),
    D("gudi-padwa", "2027-04-07"),
    D("chaitra-navratri", "2027-04-07", "2027-04-15"),
    D("ram-navami", "2027-04-15"),
    D("hanuman-jayanti", "2027-04-20"),
    D("akshaya-tritiya", "2027-05-09"),
    {
      key: "ambubachi-mela",
      startsOn: "2027-06-22",
      endsOn: "2027-06-26",
      ...AMBUBACHI_EXPECTED,
      source: {
        title: "Bhakti Bharat — Ambubachi Mela (usual dates)",
        url: "https://www.bhaktibharat.com/en/festival/ambubachi-mela",
      },
    },
    D("rath-yatra", "2027-07-05"),
    D("guru-purnima", "2027-07-18"),
    D("raksha-bandhan", "2027-08-17"),
    D("janmashtami", "2027-08-25"),
    D("ganesh-chaturthi", "2027-09-04"),
    D("onam", "2027-09-12"),
    D("sharad-navratri", "2027-09-30", "2027-10-08"),
    D("durga-ashtami", "2027-10-07"),
    D("dussehra", "2027-10-09"),
    D("dhanteras", "2027-10-27"),
    D("diwali", "2027-10-29"),
    D("govardhan-puja", "2027-10-30"),
    D("bhai-dooj", "2027-10-31"),
    D("chhath-puja", "2027-11-04"),
    D("kartik-purnima", "2027-11-14"),
  ],
  2028: [
    {
      ...D("vaikuntha-ekadashi", "2028-01-08"),
      source: {
        title: "Drik Panchang — Vaikuntha Ekadashi 2028 (New Delhi)",
        url: "https://www.drikpanchang.com/ekadashis/vaikuntha/vaikuntha-ekadashi-date-time.html?year=2028&geoname-id=1261481",
      },
    },
    D("makar-sankranti", "2028-01-15"),
    D("pongal", "2028-01-15"),
    D("vasant-panchami", "2028-01-31"),
    D("maha-shivaratri", "2028-02-23"),
    D("holika-dahan", "2028-03-10"),
    D("holi", "2028-03-11"),
    D("ugadi", "2028-03-27"),
    D("gudi-padwa", "2028-03-27"),
    D("chaitra-navratri", "2028-03-27", "2028-04-03"),
    D("ram-navami", "2028-04-03"),
    D("hanuman-jayanti", "2028-04-09"),
    D("akshaya-tritiya", "2028-04-27"),
    {
      key: "ambubachi-mela",
      startsOn: "2028-06-22",
      endsOn: "2028-06-26",
      ...AMBUBACHI_EXPECTED,
      source: {
        title: "Bhakti Bharat — Ambubachi Mela (usual dates)",
        url: "https://www.bhaktibharat.com/en/festival/ambubachi-mela",
      },
    },
    D("rath-yatra", "2028-06-24"),
    D("guru-purnima", "2028-07-06"),
    D("raksha-bandhan", "2028-08-05"),
    D("janmashtami", "2028-08-13"),
    D("ganesh-chaturthi", "2028-08-23"),
    D("onam", "2028-09-01"),
    D("sharad-navratri", "2028-09-19", "2028-09-26"),
    D("durga-ashtami", "2028-09-26"),
    D("dussehra", "2028-09-27"),
    D("dhanteras", "2028-10-15"),
    D("diwali", "2028-10-17"),
    D("govardhan-puja", "2028-10-18"),
    D("bhai-dooj", "2028-10-19"),
    D("chhath-puja", "2028-10-23"),
    D("kartik-purnima", "2028-11-02"),
    {
      ...D("vaikuntha-ekadashi", "2028-12-27"),
      source: {
        title: "Drik Panchang — Vaikuntha Ekadashi 2028 (New Delhi)",
        url: "https://www.drikpanchang.com/ekadashis/vaikuntha/vaikuntha-ekadashi-date-time.html?year=2028&geoname-id=1261481",
      },
    },
  ],
};

/** Where each festival is a major occasion at one of our real temples. */
export const FESTIVAL_TEMPLES: { festivalKey: string; templeSlug: string; noteEn: string; noteHi: string }[] =
  [
    ...[
      "kashi-vishwanath-temple-varanasi",
      "mahakaleshwar-jyotirlinga-ujjain",
      "somnath-temple-prabhas-patan",
      "ramanathaswamy-temple-rameswaram",
    ].map((templeSlug) => ({
      festivalKey: "maha-shivaratri",
      templeSlug,
      noteEn:
        "A Jyotirlinga shrine: worship continues through the night and it is among the busiest days of the year.",
      noteHi: "ज्योतिर्लिंग धाम: रात भर पूजा होती है और यह वर्ष के सबसे व्यस्त दिनों में से है।",
    })),
    {
      festivalKey: "kartik-purnima",
      templeSlug: "kashi-vishwanath-temple-varanasi",
      noteEn: "Dev Deepawali: the ghats of Varanasi are lit with lamps; the city is very crowded.",
      noteHi: "देव दीपावली: वाराणसी के घाट दीपों से जगमगाते हैं; शहर में बहुत भीड़ रहती है।",
    },
    ...["dwarkadhish-temple-dwarka", "banke-bihari-temple-vrindavan"].map((templeSlug) => ({
      festivalKey: "janmashtami",
      templeSlug,
      noteEn: "Lord Krishna's birthday is this temple's biggest celebration, with midnight worship.",
      noteHi: "श्रीकृष्ण जन्मोत्सव इस मंदिर का सबसे बड़ा उत्सव है, मध्यरात्रि पूजा के साथ।",
    })),
    ...["dwarkadhish-temple-dwarka", "banke-bihari-temple-vrindavan"].map((templeSlug) => ({
      festivalKey: "holi",
      templeSlug,
      noteEn: "Holi is celebrated with great fervour here; expect very large crowds.",
      noteHi: "यहां होली बड़े उत्साह से मनाई जाती है; बहुत भीड़ की अपेक्षा करें।",
    })),
    {
      festivalKey: "ganesh-chaturthi",
      templeSlug: "siddhivinayak-temple-mumbai",
      noteEn: "Mumbai's Ganesh festival: very long queues at Siddhivinayak.",
      noteHi: "मुंबई का गणेशोत्सव: सिद्धिविनायक में बहुत लंबी कतारें।",
    },
    ...["ram-navami", "guru-purnima", "dussehra"].map((festivalKey) => ({
      festivalKey,
      templeSlug: "shirdi-sai-baba-samadhi-mandir",
      noteEn: "One of Shirdi's three main festivals, with special programmes and very large crowds.",
      noteHi: "शिरडी के तीन मुख्य उत्सवों में से एक, विशेष कार्यक्रमों और बहुत भीड़ के साथ।",
    })),
    ...["chaitra-navratri", "sharad-navratri"].map((festivalKey) => ({
      festivalKey,
      templeSlug: "vaishno-devi-shrine-katra",
      noteEn: "Navratri is the Mata's festival: the yatra is at its busiest. Register early.",
      noteHi: "नवरात्रि माता का पर्व है: यात्रा में सबसे अधिक भीड़। जल्दी पंजीकरण कराएं।",
    })),
    {
      festivalKey: "rath-yatra",
      templeSlug: "jagannath-temple-puri",
      noteEn: "The chariot festival of Puri itself: lakhs of devotees gather on the Bada Danda.",
      noteHi: "पुरी का अपना रथ उत्सव: बड़दांड पर लाखों भक्त एकत्र होते हैं।",
    },
    {
      festivalKey: "ambubachi-mela",
      templeSlug: "kamakhya-temple-guwahati",
      noteEn:
        "The temple's own festival. Darshan is closed for three days; very large crowds when it reopens.",
      noteHi: "मंदिर का अपना उत्सव। तीन दिन दर्शन बंद; दोबारा खुलने पर बहुत भीड़।",
    },
    {
      festivalKey: "vaikuntha-ekadashi",
      templeSlug: "tirumala-venkateswara-temple",
      noteEn:
        "Vaikuntha Dwara darshan is usually held for ten days from this day; TTD announces tokens and rules each year.",
      noteHi: "आम तौर पर इस दिन से दस दिन वैकुंठ द्वार दर्शन होता है; टीटीडी हर वर्ष टोकन और नियम घोषित करता है।",
    },
    {
      festivalKey: "makar-sankranti",
      templeSlug: "sabarimala-sree-dharma-sastha-temple",
      noteEn:
        "Makaravilakku is held at Makara Sankranti (Kerala's date can differ by a day); the Travancore Devaswom Board announces it.",
      noteHi:
        "मकरविलक्कु मकर संक्रांति पर होता है (केरल में तारीख एक दिन अलग हो सकती है); त्रावणकोर देवस्वम बोर्ड घोषित करता है।",
    },
  ];

export const PANCHANG_NOTE = {
  en: "Calculated for New Delhi; in some regions it may fall a day earlier or later.",
  hi: "नई दिल्ली के लिए गणना; कुछ क्षेत्रों में यह एक दिन पहले या बाद में हो सकता है।",
};

export { drik };
