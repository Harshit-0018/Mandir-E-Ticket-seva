import type { BookingMode, ContentSection, TempleContentInput } from "@mds/contracts";

/**
 * Real temples, published as INFO_ONLY or EXTERNAL_OFFICIAL (link-out only; no booking on this platform).
 * Content was researched on 3 Dec 2026, checked against each temple's official website where it loaded, and
 * verified by the founder the same day (the founder's 15-temple sheet). Every section names its real source:
 * "official" = the temple's own website page; "check" = facts the team checked against public sources (news,
 * government tourism, travel guides) that the official site does not state. Text is written in our own words.
 *
 * Re-verify before each festival season; timings change. To correct a temple, edit it in the console (Content)
 * rather than here: this list only seeds temples that do not exist yet.
 */
const VERIFIED_ON = "2026-12-03";
const DAILY = [0, 1, 2, 3, 4, 5, 6];

export interface RealTemple {
  slug: string;
  name: string;
  bookingMode: Extract<BookingMode, "INFO_ONLY" | "EXTERNAL_OFFICIAL">;
  content: TempleContentInput;
  /** Review comment recorded when the seeder approves it (defaults to the founder-verified note). */
  reviewComment?: string;
}

function sources(official: { title: string; url: string }, extra: { title: string; url?: string }[] = []) {
  return [
    { key: "official", type: "OFFICIAL_SITE" as const, ...official, capturedAt: VERIFIED_ON },
    ...extra.map((e, i) => ({
      key: `other-${i + 1}`,
      type: "PUBLICATION" as const,
      ...e,
      capturedAt: VERIFIED_ON,
    })),
    {
      key: "check",
      type: "OTHER" as const,
      title: "Checked by the Mandir Darshan Seva team against public sources and verified by the founder",
      capturedAt: VERIFIED_ON,
    },
  ];
}

/** Section → source key. */
function prov(map: Partial<Record<ContentSection, string>>) {
  return Object.fromEntries(
    Object.entries(map).map(([section, sourceKey]) => [section, { sourceKey, verifiedAt: VERIFIED_ON }]),
  );
}

export const REAL_TEMPLES: RealTemple[] = [
  {
    slug: "kashi-vishwanath-temple-varanasi",
    name: "Shri Kashi Vishwanath Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Shri Kashi Vishwanath Temple",
          shortDescription: "One of the twelve Jyotirlingas of Lord Shiva, near the Ganga in Varanasi.",
          about:
            "Shri Kashi Vishwanath Temple in Varanasi is dedicated to Lord Shiva as Vishwanath, Lord of the Universe, and is one of the twelve Jyotirlingas. It is run by the Shri Kashi Vishwanath Temple Trust. General darshan is free; Sugam darshan, aarti and Rudrabhishek tickets are sold only on the temple's official website.",
          rules:
            "Mobile phones and cameras are not allowed inside. Expect security checks along the corridor. Aarti bookings cannot be cancelled.",
          visitingTips: "Timings change during the month of Shravan and on Mahashivratri.",
        },
      },
      location: {
        lat: 25.3109,
        lng: 83.0107,
        addressLine: "Vishwanath Gali, near Dashashwamedh Ghat",
        city: "Varanasi",
        district: "Varanasi",
        stateCode: "UP",
        pincode: "221001",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      timings: [
        { days: DAILY, opens: "03:00", closes: "04:00", label: "Mangala aarti (ticket holders)" },
        { days: DAILY, opens: "04:00", closes: "11:00", label: "General darshan" },
        { days: DAILY, opens: "12:00", closes: "19:00", label: "General darshan" },
        { days: DAILY, opens: "19:00", closes: "21:00", label: "Sapta Rishi aarti, darshan until 9 PM" },
      ],
      timingsNote:
        "The temple opens at 2:30 AM and closes at 11 PM. Bhog aarti 11:30 AM; Shringar/Bhog aarti 9 PM; Shayan aarti 10:30 PM.",
      links: {
        officialWebsite: "https://shrikashivishwanath.org",
        officialBookingUrl: "https://shrikashivishwanath.org",
      },
      sources: sources({
        title: "Shri Kashi Vishwanath Temple Trust — Rituals",
        url: "https://shrikashivishwanath.org/general/rituals",
      }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "tirumala-venkateswara-temple",
    name: "Sri Venkateswara Swamy Temple, Tirumala",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Sri Venkateswara Swamy Temple, Tirumala",
          shortDescription:
            "The hill temple of Lord Venkateswara at Tirumala, run by Tirumala Tirupati Devasthanams.",
          about:
            "The temple of Lord Venkateswara (Balaji) stands on the Tirumala hills above Tirupati and is managed by Tirumala Tirupati Devasthanams (TTD). Sarva darshan is free. Special Entry darshan, sevas and accommodation are booked only on TTD's official portal, where tickets are released in advance.",
          dressCode: "Traditional Indian dress is required for darshan.",
          visitingTips: "Brahmotsavam and Vaikuntha Ekadasi are the busiest periods.",
        },
      },
      location: {
        lat: 13.6833,
        lng: 79.3474,
        addressLine: "Tirumala hills",
        city: "Tirumala",
        district: "Tirupati",
        stateCode: "AP",
        pincode: "517504",
      },
      deities: ["Venkateswara"],
      tags: ["vishnu"],
      timingsNote:
        "Darshan hours change from day to day. TTD publishes each day's schedule on tirumala.org; check it before you travel.",
      links: {
        officialWebsite: "https://www.tirumala.org",
        officialBookingUrl: "https://ttdevasthanams.ap.gov.in",
      },
      sources: sources({ title: "Tirumala Tirupati Devasthanams", url: "https://www.tirumala.org" }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "vaishno-devi-shrine-katra",
    name: "Shri Mata Vaishno Devi Shrine",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Shri Mata Vaishno Devi Shrine",
          shortDescription:
            "The cave shrine of Mata Vaishno Devi in the Trikuta hills, reached on foot from Katra.",
          about:
            "The holy cave of Mata Vaishno Devi lies in the Trikuta hills above Katra. The Shri Mata Vaishno Devi Shrine Board is the only authority allowed to register pilgrims for the yatra; registration is free.",
          rules:
            "Registration is compulsory before starting the yatra. Each pilgrim is photographed and receives an RFID Yatra Access Card at the registration counters in Katra; without it you will be turned back at the Banganga check post. Start within the time allowed on your card — ask at the counter, as the Shrine Board updates this rule.",
          visitingTips:
            "Registration is suspended during bad weather and very heavy rush, for example around New Year and Navratri.",
        },
      },
      location: {
        lat: 33.0308,
        lng: 74.949,
        addressLine: "Trikuta hills (yatra base camp at Katra)",
        city: "Katra",
        district: "Reasi",
        stateCode: "JK",
        pincode: "182301",
      },
      deities: ["Vaishno Devi"],
      tags: ["shakti"],
      timingsNote: "The yatra runs all year.",
      links: {
        officialWebsite: "https://www.maavaishnodevi.org",
        officialBookingUrl: "https://www.maavaishnodevi.org",
      },
      sources: sources({
        title: "Shri Mata Vaishno Devi Shrine Board — Yatra registration",
        url: "https://www.maavaishnodevi.org/blog/yatra-registration",
      }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "official",
        rules: "official",
        links: "official",
      }),
    },
  },
  {
    slug: "siddhivinayak-temple-mumbai",
    name: "Shree Siddhivinayak Ganapati Temple",
    bookingMode: "INFO_ONLY",
    content: {
      texts: {
        en: {
          name: "Shree Siddhivinayak Ganapati Temple",
          shortDescription: "Mumbai's best-known Ganesh temple, at Prabhadevi.",
          about:
            "Shree Siddhivinayak Ganapati Temple at Prabhadevi is one of Mumbai's most visited temples. Darshan is in person; the temple's own website offers online pooja and a personalised video darshan, but no entry slots.",
          rules: "Photography is not allowed inside.",
          visitingTips: "Tuesdays and Sankashti Chaturthi are the busiest days.",
        },
      },
      location: {
        lat: 19.0169,
        lng: 72.8302,
        addressLine: "S.K. Bole Marg, Prabhadevi",
        city: "Mumbai",
        district: "Mumbai",
        stateCode: "MH",
        pincode: "400028",
      },
      deities: ["Ganesha"],
      timings: [
        { days: [0, 1, 3, 4, 5, 6], opens: "06:00", closes: "12:00", label: "Darshan" },
        { days: [0, 1, 3, 4, 5, 6], opens: "12:30", closes: "19:00", label: "Darshan" },
        { days: [0, 1, 3, 4, 5, 6], opens: "20:00", closes: "21:50", label: "Darshan" },
        { days: [2], opens: "03:15", closes: "04:45", label: "Early darshan (Tuesday)" },
        { days: [2], opens: "05:30", closes: "12:00", label: "Darshan (Tuesday)" },
        { days: [2], opens: "12:30", closes: "19:00", label: "Darshan (Tuesday)" },
        { days: [2], opens: "22:10", closes: "23:30", label: "Late darshan (Tuesday)" },
      ],
      timingsNote:
        "Kakad aarti 5:30 AM (Tuesday 5 AM); evening aarti 7:30 PM; Shej aarti 9:50 PM (Tuesday 11:45 PM). Doors close briefly for aarti and naivedya.",
      links: { officialWebsite: "https://www.siddhivinayak.org" },
      sources: sources({
        title: "Shree Siddhivinayak Temple Trust — Temple schedule",
        url: "https://www.siddhivinayak.org/temple-schedule",
      }),
      provenance: prov({
        about: "check",
        location: "official",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "shirdi-sai-baba-samadhi-mandir",
    name: "Shri Saibaba Samadhi Mandir, Shirdi",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Shri Saibaba Samadhi Mandir, Shirdi",
          shortDescription:
            "The samadhi shrine of Sai Baba in Shirdi, run by the Shri Saibaba Sansthan Trust.",
          about:
            "The Samadhi Mandir in Shirdi is the resting place of Sai Baba. It is administered by the Shri Saibaba Sansthan Trust, which sells darshan and aarti passes on its official website and app, or in person at the PRO office in Shirdi.",
          rules:
            "Buy passes and rooms only on sai.org.in, online.sai.org.in or the Sansthan app. No outside agent may sell passes or rooms or collect donations for the Sansthan. Lockers are available for a small charge.",
          visitingTips:
            "Thursdays, weekends and festivals bring long waits. A darshan pass does not include aarti.",
        },
      },
      location: {
        lat: 19.7667,
        lng: 74.4771,
        addressLine: "Shri Saibaba Sansthan Trust, Shirdi",
        city: "Shirdi",
        district: "Ahilyanagar",
        stateCode: "MH",
        pincode: "423109",
      },
      deities: ["Sai Baba"],
      timings: [{ days: DAILY, opens: "06:00", closes: "21:30", label: "Darshan queue" }],
      timingsNote: "Aartis: Kakad 5:15 AM, Madhyan 12 noon, Dhoop at sunset, Shej 10 PM.",
      links: { officialWebsite: "https://www.sai.org.in", officialBookingUrl: "https://online.sai.org.in" },
      sources: sources({ title: "Shri Saibaba Sansthan Trust — FAQ", url: "https://www.sai.org.in/en/faq" }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "official",
        rules: "official",
        links: "official",
      }),
    },
  },
  {
    slug: "jagannath-temple-puri",
    name: "Shree Jagannath Temple, Puri",
    bookingMode: "INFO_ONLY",
    content: {
      texts: {
        en: {
          name: "Shree Jagannath Temple, Puri",
          shortDescription: "The 12th-century temple of Lord Jagannath, one of the Char Dhams, in Puri.",
          about:
            "The Shree Jagannath Temple in Puri is home to Lord Jagannath with Balabhadra and Subhadra and is one of the four Char Dham shrines. It is run by the Shree Jagannath Temple Administration, which says it never accepts online puja offerings; beware of websites that ask for them. There is no online darshan booking.",
          rules:
            "Only Hindus may enter the temple. A dress code is enforced. Mobile phones, cameras, leather items, footwear, umbrellas and bags are not allowed inside.",
          visitingTips:
            "During the Rath Yatra season the deities leave the temple and darshan arrangements change completely.",
        },
      },
      location: {
        lat: 19.8048,
        lng: 85.818,
        addressLine: "Grand Road (Bada Danda)",
        city: "Puri",
        district: "Puri",
        stateCode: "OD",
        pincode: "752001",
      },
      deities: ["Jagannath", "Balabhadra", "Subhadra"],
      tags: ["char-dham"],
      timingsNote:
        "The temple opens around 5 AM and closes around 10:30–11 PM; darshan happens between rituals and changes on festival days.",
      links: { officialWebsite: "https://www.shreejagannatha.in" },
      sources: sources({
        title: "Shree Jagannath Temple Administration, Puri",
        url: "https://www.shreejagannatha.in",
      }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "check",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "meenakshi-amman-temple-madurai",
    name: "Arulmigu Meenakshi Sundareswarar Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Arulmigu Meenakshi Sundareswarar Temple",
          shortDescription:
            "The great temple of Goddess Meenakshi and Lord Sundareswarar at the heart of Madurai.",
          about:
            "The Meenakshi Sundareswarar Temple is dedicated to Goddess Meenakshi (Parvati) and Lord Sundareswarar (Shiva). It is administered by the Tamil Nadu Hindu Religious and Charitable Endowments Department, whose website offers online booking services for devotees.",
          dressCode: "Traditional dress is expected.",
          visitingTips: "The Chithirai festival (April–May) draws the largest crowds.",
        },
      },
      location: {
        lat: 9.9195,
        lng: 78.1193,
        addressLine: "Arulmigu Meenakshi Sundareswarar Temple",
        city: "Madurai",
        district: "Madurai",
        stateCode: "TN",
        pincode: "625001",
      },
      deities: ["Meenakshi", "Sundareswarar"],
      timings: [
        { days: DAILY, opens: "05:00", closes: "12:30", label: "Morning" },
        { days: DAILY, opens: "16:00", closes: "22:00", label: "Evening" },
      ],
      timingsNote: "Closed 12:30–4 PM. Pooja timings change during festivals.",
      links: {
        officialWebsite: "https://maduraimeenakshi.hrce.tn.gov.in",
        officialBookingUrl: "https://maduraimeenakshi.hrce.tn.gov.in",
      },
      sources: sources({
        title: "Arulmigu Meenakshi Sundareswarar Temple (TN HR&CE)",
        url: "https://maduraimeenakshi.hrce.tn.gov.in",
      }),
      provenance: prov({
        about: "check",
        location: "official",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "somnath-temple-prabhas-patan",
    name: "Shree Somnath Jyotirlinga Temple",
    bookingMode: "INFO_ONLY",
    content: {
      texts: {
        en: {
          name: "Shree Somnath Jyotirlinga Temple",
          shortDescription:
            "The first of the twelve Jyotirlingas, on the Arabian Sea coast at Prabhas Patan.",
          about:
            "Shree Somnath is revered as the first of the twelve Jyotirlingas of Lord Shiva. It is run by the Shree Somnath Trust. Entry is free; the Trust's guest houses can be booked on its website.",
          dressCode: "Modest clothing is expected.",
          visitingTips: "The month of Shravan and Mahashivratri are the busiest times.",
        },
      },
      location: {
        lat: 20.888,
        lng: 70.4012,
        addressLine: "Somnath, Prabhas Patan",
        city: "Somnath",
        district: "Gir Somnath",
        stateCode: "GJ",
        pincode: "362268",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      timings: [{ days: DAILY, opens: "06:00", closes: "22:00", label: "Darshan" }],
      timingsNote:
        'Aarti at 7 AM, 12 noon and 7 PM. The "Jay Somnath" sound and light show starts at 7:45 PM.',
      links: { officialWebsite: "https://somnath.org" },
      sources: sources({
        title: "Shree Somnath Trust — Pilgrim facilities",
        url: "https://somnath.org/pilgrim-facilities",
      }),
      provenance: prov({
        about: "check",
        location: "official",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "mahakaleshwar-jyotirlinga-ujjain",
    name: "Shri Mahakaleshwar Jyotirlinga Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Shri Mahakaleshwar Jyotirlinga Temple",
          shortDescription: "The Jyotirlinga of Lord Mahakal in Ujjain, known for its dawn Bhasma aarti.",
          about:
            "Shri Mahakaleshwar in Ujjain is one of the twelve Jyotirlingas of Lord Shiva. Its Bhasma aarti before dawn needs a booking made on the temple's official website, ideally about a month ahead; quick (Sheeghra) darshan is booked there too.",
          rules:
            "Mobile phones and cameras must be left in the lockers. The garbhagriha is not entered; the rituals are shown on screens inside the temple.",
          dressCode: "To pray at the inner sanctum, men wear a dhoti and women a saree.",
          visitingTips:
            "Arrive an hour or more before the Bhasma aarti; queues are long. Online Bhasma aarti booking may close in the New Year week.",
        },
      },
      location: {
        lat: 23.1828,
        lng: 75.7682,
        addressLine: "Jaisinghpura",
        city: "Ujjain",
        district: "Ujjain",
        stateCode: "MP",
        pincode: "456006",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      timings: [{ days: DAILY, opens: "04:00", closes: "06:00", label: "Bhasma aarti (booking required)" }],
      timingsNote: "The temple is open from about 4 AM to 11 PM.",
      links: {
        officialWebsite: "https://shrimahakaleshwar.com",
        officialBookingUrl: "https://shrimahakaleshwar.com/bhasmarti",
      },
      sources: sources(
        { title: "Shri Mahakaleshwar Temple Management Committee", url: "https://shrimahakaleshwar.com" },
        [
          {
            title: "Madhya Pradesh Tourism — Bhasm Aarti at Mahakaleshwar",
            url: "https://www.mptourism.com/bhasm-aarti-at-mahakaleshwar-and-ujjain.html",
          },
        ],
      ),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "check",
        rules: "other-1",
        links: "other-1",
      }),
    },
  },
  {
    slug: "guruvayur-sree-krishna-temple",
    name: "Guruvayur Sree Krishna Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Guruvayur Sree Krishna Temple",
          shortDescription: "The temple of Guruvayurappan, one of Kerala's most important Krishna temples.",
          about:
            "Guruvayur temple is dedicated to Guruvayurappan, a four-armed form of Vishnu worshipped as Krishna, and is run by the Guruvayur Devaswom. Special darshan and offerings (vazhipadu) can be booked on the Devaswom's website.",
          dressCode:
            "Men wear a mundu without a shirt (a small upper cloth is allowed); women wear a saree or salwar kameez.",
          visitingTips: "Special darshans are suspended on peak days such as Ashtami Rohini.",
        },
      },
      location: {
        lat: 10.5945,
        lng: 76.0411,
        addressLine: "East Nada, Guruvayur",
        city: "Guruvayur",
        district: "Thrissur",
        stateCode: "KL",
        pincode: "680101",
      },
      deities: ["Krishna"],
      timings: [
        { days: DAILY, opens: "03:00", closes: "12:30", label: "Morning" },
        { days: DAILY, opens: "16:30", closes: "21:15", label: "Evening" },
      ],
      links: {
        officialWebsite: "https://guruvayurdevaswom.in",
        officialBookingUrl: "https://guruvayurdevaswom.in",
      },
      sources: sources({ title: "Guruvayur Devaswom", url: "https://guruvayurdevaswom.in" }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "check",
        rules: "check",
        links: "check",
      }),
    },
  },
  {
    slug: "sabarimala-sree-dharma-sastha-temple",
    name: "Sabarimala Sree Dharma Sastha Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Sabarimala Sree Dharma Sastha Temple",
          shortDescription: "The hill shrine of Lord Ayyappa in the Western Ghats, open in seasons.",
          about:
            "Sabarimala is the forest shrine of Lord Ayyappa (Dharma Sastha), managed by the Travancore Devaswom Board. It is not open all year: it opens for the Mandala–Makaravilakku season (mid-November to January), the first days of each Malayalam month and special poojas.",
          rules:
            "Online Virtual-Q booking is mandatory for every pilgrim. Carry the government ID used for booking; children under five do not need a booking. Arrive about three hours before your slot.",
          visitingTips: "Daily online slots are capped during the season; book as soon as booking opens.",
        },
      },
      location: {
        lat: 9.4346,
        lng: 77.0815,
        addressLine: "Sannidhanam, Sabarimala",
        city: "Sabarimala",
        district: "Pathanamthitta",
        stateCode: "KL",
        pincode: "689713",
      },
      deities: ["Ayyappa"],
      timingsNote:
        "Open only in pilgrim seasons and on set days each month; check the Devaswom's dates before planning.",
      links: {
        officialWebsite: "https://travancoredevaswomboard.org",
        officialBookingUrl: "https://sabarimalaonline.org",
      },
      sources: sources({ title: "Travancore Devaswom Board", url: "https://travancoredevaswomboard.org" }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "check",
        rules: "check",
        links: "check",
      }),
    },
  },
  {
    slug: "ramanathaswamy-temple-rameswaram",
    name: "Arulmigu Ramanathaswamy Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Arulmigu Ramanathaswamy Temple",
          shortDescription: "The Jyotirlinga temple on Rameswaram island, famous for its 22 holy wells.",
          about:
            "Ramanathaswamy Temple on Rameswaram island is one of the twelve Jyotirlingas and one of the Char Dhams. It is administered by the Tamil Nadu HR&CE Department, whose website offers online booking services. General darshan is free.",
          dressCode: "Traditional clothing is expected.",
          visitingTips:
            "Many pilgrims bathe in the 22 theerthams (holy wells) inside the temple before darshan.",
        },
      },
      location: {
        lat: 9.2881,
        lng: 79.3174,
        addressLine: "Arulmigu Ramanathaswamy Temple",
        city: "Rameswaram",
        district: "Ramanathapuram",
        stateCode: "TN",
        pincode: "623526",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga", "char-dham"],
      timings: [
        { days: DAILY, opens: "04:00", closes: "13:00", label: "Morning" },
        { days: DAILY, opens: "15:00", closes: "20:00", label: "Evening" },
        { days: DAILY, opens: "05:00", closes: "06:00", label: "Spatika linga darshan" },
      ],
      timingsNote:
        "The temple closes by 9 PM; evening darshan begins at 3:15 PM. Bathing in the theerthams: 5:30 AM–12:30 PM and 3–7 PM.",
      links: {
        officialWebsite: "https://rameswaramramanathar.hrce.tn.gov.in",
        officialBookingUrl: "https://rameswaramramanathar.hrce.tn.gov.in",
      },
      sources: sources({
        title: "Arulmigu Ramanathaswamy Temple (TN HR&CE)",
        url: "https://rameswaramramanathar.hrce.tn.gov.in",
      }),
      provenance: prov({
        about: "check",
        location: "official",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "dwarkadhish-temple-dwarka",
    name: "Shree Dwarkadhish Temple (Jagat Mandir)",
    bookingMode: "INFO_ONLY",
    content: {
      texts: {
        en: {
          name: "Shree Dwarkadhish Temple (Jagat Mandir)",
          shortDescription: "The temple of Lord Krishna as King of Dwarka, one of the Char Dhams.",
          about:
            "The Dwarkadhish Temple, also called Jagat Mandir, is dedicated to Lord Krishna as Dwarkadhish, the King of Dwarka, and is one of the four Char Dham shrines. It is run by the Dwarkadhish Devasthan Samiti, chaired by the District Collector of Devbhumi Dwarka.",
          rules: "Photography is not allowed inside.",
          visitingTips: "Janmashtami is the biggest festival; timings change on festival days.",
        },
      },
      location: {
        lat: 22.2377,
        lng: 68.9674,
        addressLine: "Jagat Mandir, near Gomti Ghat",
        city: "Dwarka",
        district: "Devbhumi Dwarka",
        stateCode: "GJ",
        pincode: "361335",
      },
      deities: ["Krishna"],
      tags: ["char-dham"],
      timings: [
        { days: DAILY, opens: "06:30", closes: "13:00", label: "Morning darshan" },
        { days: DAILY, opens: "17:00", closes: "21:30", label: "Evening darshan" },
      ],
      timingsNote:
        "Mangla aarti 6:30 AM, Shringar aarti 10:30 AM, Sandhya aarti 7:30 PM, Shayan aarti 8:30 PM. Darshan pauses briefly for each bhog.",
      links: { officialWebsite: "https://www.dwarkadhish.org" },
      sources: sources({
        title: "Dwarkadhish Devasthan Samiti — Time table",
        url: "https://www.dwarkadhish.org/jagad-mandir/time-table/",
      }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "official",
        rules: "check",
        links: "official",
      }),
    },
  },
  {
    slug: "kamakhya-temple-guwahati",
    name: "Maa Kamakhya Devalaya",
    bookingMode: "EXTERNAL_OFFICIAL",
    content: {
      texts: {
        en: {
          name: "Maa Kamakhya Devalaya",
          shortDescription: "The Shakti Peetha of Maa Kamakhya on Nilachal Hill, Guwahati.",
          about:
            "Maa Kamakhya Devalaya on Nilachal Hill is one of the most revered Shakti Peethas. General queue darshan is free; special darshan is booked online on the temple's official booking portal.",
          rules:
            "Leave footwear at the camps on the approach road; no footwear is allowed past the main entrance.",
          visitingTips:
            "The temple closes for about three days during the Ambubachi Mela each June (in 2026: 23–25 June).",
        },
      },
      location: {
        lat: 26.1664,
        lng: 91.7055,
        addressLine: "Nilachal Hill, Kamakhya",
        city: "Guwahati",
        district: "Kamrup Metropolitan",
        stateCode: "AS",
        pincode: "781010",
      },
      deities: ["Kamakhya"],
      tags: ["shakti-peetha"],
      timings: [
        { days: DAILY, opens: "08:00", closes: "13:00", label: "General darshan" },
        { days: DAILY, opens: "14:30", closes: "17:30", label: "General darshan" },
      ],
      links: { officialWebsite: "https://maakamakhya.org", officialBookingUrl: "https://mkdonline.co.in" },
      sources: sources({
        title: "Maa Kamakhya Devalaya — How to reach",
        url: "https://www.maakamakhya.org/reach",
      }),
      provenance: prov({
        about: "check",
        location: "official",
        timings: "check",
        rules: "official",
        links: "official",
      }),
    },
  },
  {
    slug: "banke-bihari-temple-vrindavan",
    name: "Shri Banke Bihari Temple",
    bookingMode: "INFO_ONLY",
    content: {
      texts: {
        en: {
          name: "Shri Banke Bihari Temple",
          shortDescription:
            "The beloved Krishna temple of Vrindavan, where darshan is given behind a curtain.",
          about:
            "Shri Banke Bihari Temple in Vrindavan is dedicated to Lord Krishna as Banke Bihari. During darshan a curtain is drawn across the deity at intervals. The temple says there is no VIP darshan; free assistance is offered by token when available.",
          rules:
            "Entry is allowed only during darshan hours. There is no VIP darshan — do not pay anyone who offers it.",
          visitingTips: "Janmashtami, Holi and weekends are extremely crowded.",
        },
      },
      location: {
        lat: 27.5809,
        lng: 77.696,
        addressLine: "Bihari Pura, Raman Reti",
        city: "Vrindavan",
        district: "Mathura",
        stateCode: "UP",
        pincode: "281121",
      },
      deities: ["Krishna"],
      timingsNote:
        "Hours differ by season. Summer (after Holi): about 7:45 AM–12 noon and 5:30–9:30 PM. Winter (after Diwali): about 8:45 AM–1 PM and 4:30–8:30 PM. Check the temple website for changes.",
      links: { officialWebsite: "https://www.bihariji.org" },
      sources: sources({
        title: "Shri Banke Bihari Mandir — Darshan",
        url: "https://www.bihariji.org/public/darshan.aspx",
      }),
      provenance: prov({
        about: "check",
        location: "check",
        timings: "check",
        rules: "official",
        links: "official",
      }),
    },
  },
];
