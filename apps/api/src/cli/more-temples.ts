import { DIRECTORY_TEMPLES } from "./directory.js";
import type { ContentSection } from "@mds/contracts";
import { REAL_TEMPLES, type RealTemple } from "./real-temples.js";

/**
 * Second batch of real temples (18), chosen on 7 Dec 2026 from the founder's footfall spreadsheets: the busiest and
 * best-known temples that were not yet on the platform and whose official website could be identified. Content was
 * researched by the team from public sources — the temple's own website (as found through web search), government
 * tourism and district pages, and news — and written in our own words.
 *
 * Unlike the first 15, these have NOT been verified by the founder or by the temple. The "check" source says so on
 * every temple page, and the review comment records it. Timings are given only where an official page states them;
 * otherwise the page sends devotees to the official website. Coordinates are approximate (temple area).
 * Photos are not included yet: each needs a licensed photo checked by eye, as for the first batch.
 *
 * Booking: link-out only. EXTERNAL_OFFICIAL is used only where the temple's own site sells or issues darshan passes.
 */
const CHECKED_ON = "2026-12-07";
const DAILY_EXCEPT_MONDAY = [0, 2, 3, 4, 5, 6];
const REVIEW_COMMENT =
  "Team-researched content from public sources (7 Dec 2026); not yet verified by the founder or the temple";

function sources(official: { title: string; url: string }, extra: { title: string; url?: string }[] = []) {
  return [
    { key: "official", type: "OFFICIAL_SITE" as const, ...official, capturedAt: CHECKED_ON },
    ...extra.map((e, i) => ({
      key: `other-${i + 1}`,
      type: "PUBLICATION" as const,
      ...e,
      capturedAt: CHECKED_ON,
    })),
    {
      key: "check",
      type: "OTHER" as const,
      title:
        "Researched by the Mandir Darshan Seva team from public sources; not yet verified by the temple or the founder",
      capturedAt: CHECKED_ON,
    },
  ];
}

function prov(map: Partial<Record<ContentSection, string>>) {
  return Object.fromEntries(
    Object.entries(map).map(([section, sourceKey]) => [section, { sourceKey, verifiedAt: CHECKED_ON }]),
  );
}

const STD = { about: "check", location: "check", links: "official" } as const;

export const MORE_TEMPLES: RealTemple[] = [
  {
    slug: "shri-ram-janmabhoomi-mandir-ayodhya",
    name: "Shri Ram Janmabhoomi Mandir",
    bookingMode: "EXTERNAL_OFFICIAL",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Ram Janmabhoomi Mandir",
          shortDescription: "The temple of Shri Ram Lalla at Ram Janmabhoomi, Ayodhya.",
          about:
            "Shri Ram Janmabhoomi Mandir in Ayodhya is dedicated to Bhagwan Shri Ram, worshipped here as Ram Lalla, his child form. The idol was consecrated on 22 January 2024. The temple is managed by the Shri Ram Janmabhoomi Teerth Kshetra Trust. Darshan passes are free and are issued only on the trust's official website; the trust has said there is no paid or VIP darshan and warns devotees not to pay anyone for passes.",
          rules:
            "The trust has asked devotees not to bring flowers, garlands or prasad into the temple. Book passes only on the trust's own website.",
          accessibility:
            "The trust provides wheelchairs inside the temple premises for elderly and specially abled devotees.",
          visitingTips:
            "In October 2026 the trust opened Sugam Darshan pass booking up to 90 days ahead, released in stages, plus a same-day quota. Festival days and weekends are very crowded.",
        },
      },
      location: {
        lat: 26.7956,
        lng: 82.1943,
        addressLine: "Shri Ram Janmabhoomi",
        city: "Ayodhya",
        district: "Ayodhya",
        stateCode: "UP",
        pincode: "224123",
      },
      deities: ["Rama"],
      links: {
        officialWebsite: "https://srjbtkshetra.org",
        officialBookingUrl: "https://online.srjbtkshetra.org",
      },
      sources: sources(
        { title: "Shri Ram Janmabhoomi Teerth Kshetra — official website", url: "https://srjbtkshetra.org" },
        [
          {
            title: "Organiser — Ram Mandir Trust overhauls pass system (19 Oct 2026)",
            url: "https://organiser.org/2026/10/19/415571/culture/ayodhya-ram-mandir-sugam-darshan-overhaul-90-day-window-7-stage-release-and-same-day-tatkal-passes-announced/",
          },
        ],
      ),
      provenance: prov({ ...STD, rules: "check", accessibility: "check" }),
    },
  },
  {
    slug: "baba-baidyanath-dham-deoghar",
    name: "Baba Baidyanath Dham",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Baba Baidyanath Dham",
          shortDescription: "One of the twelve Jyotirlingas of Lord Shiva, in Deoghar, Jharkhand.",
          about:
            "Baba Baidyanath Dham in Deoghar is one of the twelve Jyotirlingas of Lord Shiva. The complex has the main Baidyanath temple, the tallest at about 72 feet, and 21 other temples. It is run by the Baba Baidyanath Temple Management Board of the Government of Jharkhand.",
          visitingTips:
            "The Shravani Mela in the month of Shravan and Maha Shivaratri are the busiest times. The nearest railway station is Jasidih, about 7 km away; Deoghar also has an airport.",
        },
      },
      location: {
        lat: 24.4925,
        lng: 86.7,
        addressLine: "Baba Baidyanath Mandir",
        city: "Deoghar",
        district: "Deoghar",
        stateCode: "JH",
        pincode: "814112",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      links: { officialWebsite: "https://babadham.org" },
      sources: sources(
        { title: "Baba Baidyanath Temple Management Board — official website", url: "https://babadham.org" },
        [
          {
            title: "Deoghar district — Baidyanath Temple",
            url: "https://deoghar.nic.in/tourist-place/baidyanath-temple/",
          },
        ],
      ),
      provenance: prov(STD),
    },
  },
  {
    slug: "kedarnath-temple",
    name: "Shri Kedarnath Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Kedarnath Temple",
          shortDescription: "Himalayan Jyotirlinga of Lord Shiva and one of Uttarakhand's Char Dham.",
          about:
            "Shri Kedarnath Temple, high in the Garhwal Himalaya, is dedicated to Lord Shiva and is one of the twelve Jyotirlingas and one of the four shrines of Uttarakhand's Char Dham yatra. It is managed by the Shri Badarinath Kedarnath Temple Committee (BKTC). The temple opens only for the summer season, usually from late April or May until around Diwali; in 2026 its doors opened on 22 April.",
          rules:
            "Registration for the yatra on the Uttarakhand government's portal (registrationandtouristcare.uk.gov.in) is required. The temple committee announced in 2026 that entry to the temples it manages is restricted to followers of Sanatan Dharma.",
          visitingTips:
            "The temple is reached by a long uphill trek from Gaurikund or by helicopter. Follow the Uttarakhand health advisory, carry warm clothing and check the weather before you go.",
        },
      },
      location: {
        lat: 30.7352,
        lng: 79.0669,
        addressLine: "Kedarnath Dham",
        city: "Kedarnath",
        district: "Rudraprayag",
        stateCode: "UK",
        pincode: "246445",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga", "char-dham"],
      links: { officialWebsite: "https://badrinath-kedarnath.gov.in" },
      sources: sources(
        {
          title: "Shri Badarinath Kedarnath Temple Committee — official website",
          url: "https://badrinath-kedarnath.gov.in",
        },
        [
          {
            title: "The Wire — BKTC to bar entry of non-Sanatanis to temple premises",
            url: "https://m.thewire.in/article/religion/badrinath-kedarnath-temple-committee-to-bar-entry-of-non-sanatanis-to-temple-premises",
          },
        ],
      ),
      provenance: prov({ ...STD, rules: "official" }),
    },
  },
  {
    slug: "badrinath-temple",
    name: "Shri Badrinath Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Badrinath Temple",
          shortDescription: "Lord Vishnu as Badrinarayan, one of the Char Dham, on the Alaknanda river.",
          about:
            "Shri Badrinath Temple, at about 3,100 m in Chamoli district, is dedicated to Lord Vishnu as Badrinarayan and is one of the four Char Dham shrines. It is managed by the Shri Badarinath Kedarnath Temple Committee (BKTC). Like Kedarnath, it opens only for the summer season; in 2026 its doors opened on 23 April.",
          rules:
            "Registration for the yatra on the Uttarakhand government's portal (registrationandtouristcare.uk.gov.in) is required. The temple committee announced in 2026 that entry to the temples it manages is restricted to followers of Sanatan Dharma.",
          visitingTips:
            "Badrinath is reached by road through Joshimath. Mountain roads can close after landslides in the monsoon; check road and weather updates before travelling.",
        },
      },
      location: {
        lat: 30.7447,
        lng: 79.4912,
        addressLine: "Badrinath Dham",
        city: "Badrinath",
        district: "Chamoli",
        stateCode: "UK",
        pincode: "246422",
      },
      deities: ["Vishnu"],
      tags: ["char-dham"],
      links: { officialWebsite: "https://badrinath-kedarnath.gov.in" },
      sources: sources(
        {
          title: "Shri Badarinath Kedarnath Temple Committee — official website",
          url: "https://badrinath-kedarnath.gov.in",
        },
        [
          {
            title: "The Wire — BKTC to bar entry of non-Sanatanis to temple premises",
            url: "https://m.thewire.in/article/religion/badrinath-kedarnath-temple-committee-to-bar-entry-of-non-sanatanis-to-temple-premises",
          },
        ],
      ),
      provenance: prov({ ...STD, rules: "official" }),
    },
  },
  {
    slug: "omkareshwar-jyotirlinga",
    name: "Shri Omkareshwar Jyotirlinga",
    bookingMode: "EXTERNAL_OFFICIAL",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Omkareshwar Jyotirlinga",
          shortDescription: "Jyotirlinga of Lord Shiva on Mandhata island in the Narmada.",
          about:
            "Shri Omkareshwar is one of the twelve Jyotirlingas of Lord Shiva, on Mandhata island in the Narmada river in Khandwa district. The temple has five floors, each with its own deity. It is run by the Shri Omkareshwar Mandir Trust. Normal darshan is free and needs no booking; optional Shighra Darshan tickets are sold on the trust's website and are valid only for the chosen slot.",
          visitingTips:
            "The trust issues free darshan slot tokens on its website for Saturdays and Sundays; on weekdays darshan is in the regular queue. The Omkar Parvat parikrama around the island is about 7 km.",
        },
      },
      location: {
        lat: 22.2457,
        lng: 76.151,
        addressLine: "Mandhata Island",
        city: "Omkareshwar",
        district: "Khandwa",
        stateCode: "MP",
        pincode: "451115",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      timingsNote:
        "Mangal aarti is at 4:30 AM and darshan starts at 5 AM, with short breaks for bhog and shringar. The full timetable is on the temple's website.",
      links: {
        officialWebsite: "https://shriomkareshwar.org",
        officialBookingUrl: "https://shriomkareshwar.org",
      },
      sources: sources({
        title: "Shri Omkareshwar — FAQ and timetable",
        url: "https://shriomkareshwar.org/FAQ.aspx",
      }),
      provenance: prov({ about: "official", location: "check", timings: "official", links: "official" }),
    },
  },
  {
    slug: "trimbakeshwar-jyotirlinga-nashik",
    name: "Shri Trimbakeshwar Jyotirlinga",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Trimbakeshwar Jyotirlinga",
          shortDescription: "Jyotirlinga of Lord Shiva near the source of the Godavari, Nashik.",
          about:
            "Shri Trimbakeshwar in Trimbak, about 28 km from Nashik, is one of the twelve Jyotirlingas of Lord Shiva. It stands at the foot of the Brahmagiri hill near the source of the Godavari river. The present temple was built by Peshwa Balaji Bajirao in the 18th century. It is run by the Shri Trimbakeshwar Devasthan Trust, registered in 1954.",
          visitingTips:
            "The trust has announced that the temple will close to visitors for about two months before the Simhastha Kumbh in Nashik, with online darshan continuing. Check the trust's website for dates and current arrangements before travelling.",
        },
      },
      location: {
        lat: 19.9322,
        lng: 73.5308,
        addressLine: "Trimbakeshwar Mandir",
        city: "Trimbak",
        district: "Nashik",
        stateCode: "MH",
        pincode: "422212",
      },
      deities: ["Shiva"],
      tags: ["jyotirlinga"],
      links: { officialWebsite: "https://trimbakeshwartrust.com" },
      sources: sources(
        { title: "Shri Trimbakeshwar Devasthan Trust — About", url: "https://trimbakeshwartrust.com/about" },
        [
          {
            title:
              "Free Press Journal — Trimbakeshwar Temple to shut for two months ahead of Simhastha Kumbh",
            url: "https://www.freepressjournal.in/pune/nashik-trimbakeshwar-temple-to-shut-for-two-months-ahead-of-simhastha-kumbh-online-darshan-to-continue",
          },
        ],
      ),
      provenance: prov({ about: "official", location: "check", links: "official" }),
    },
  },
  {
    slug: "srisailam-mallikarjuna-temple",
    name: "Sri Bhramaramba Mallikarjuna Swamy Temple",
    bookingMode: "EXTERNAL_OFFICIAL",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Sri Bhramaramba Mallikarjuna Swamy Temple",
          shortDescription:
            "A Jyotirlinga and a Shakti Peetha together, in the Nallamala hills at Srisailam.",
          about:
            "The Sri Bhramaramba Mallikarjuna Swamy Varla Devasthanam at Srisailam, above the Krishna river in the Nallamala hills, is both one of the twelve Jyotirlingas (Mallikarjuna) and a Shakti Peetha (Goddess Bhramaramba). It is run by the Andhra Pradesh Endowments Department.",
          rules:
            "Darshan tickets, sevas and rooms are booked only on the devasthanam's website or the Endowments Department site (aptemples.ap.gov.in). The temple says staff will never ask you to pay into a personal account by UPI.",
        },
      },
      location: {
        lat: 16.0742,
        lng: 78.8681,
        addressLine: "Srisaila Devasthanam",
        city: "Srisailam",
        district: "Nandyal",
        stateCode: "AP",
        pincode: "518101",
      },
      deities: ["Shiva", "Bhramaramba"],
      tags: ["jyotirlinga", "shakti-peetha"],
      links: {
        officialWebsite: "https://www.srisailadevasthanam.org",
        officialBookingUrl: "https://www.srisailadevasthanam.org",
      },
      sources: sources(
        { title: "Srisaila Devasthanam — official website", url: "https://www.srisailadevasthanam.org" },
        [
          {
            title: "Deccan Chronicle — Srisailam temple introduces online seva booking",
            url: "https://www.deccanchronicle.com/southern-states/andhra-pradesh/srisailam-temple-introduces-online-seva-booking-1924569",
          },
        ],
      ),
      provenance: prov({ ...STD, rules: "check" }),
    },
  },
  {
    slug: "sree-padmanabhaswamy-temple-thiruvananthapuram",
    name: "Sree Padmanabhaswamy Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Sree Padmanabhaswamy Temple",
          shortDescription: "Lord Vishnu reclining on Anantha, in the heart of Thiruvananthapuram.",
          about:
            "Sree Padmanabhaswamy Temple in Thiruvananthapuram is dedicated to Lord Vishnu as Padmanabha, reclining on the serpent Anantha; the city's name means the land of Sree Anantha Padmanabha. The temple blends Kerala and Tamil architecture.",
          rules:
            "Only Hindus are allowed inside. Photography is not allowed in the temple. Worship timings change on festival days.",
          dressCode:
            "Strict dress code: men wear a dhoti (mundu), with or without an upper cloth; women wear a saree, set-mundu (mundum neriyathum) or a long skirt.",
        },
      },
      location: {
        lat: 8.4828,
        lng: 76.9436,
        addressLine: "West Nada, East Fort",
        city: "Thiruvananthapuram",
        district: "Thiruvananthapuram",
        stateCode: "KL",
        pincode: "695023",
      },
      deities: ["Vishnu"],
      tags: ["divya-desam"],
      links: { officialWebsite: "https://spst.in" },
      sources: sources({ title: "Sree Padmanabhaswamy Temple — official website", url: "https://spst.in" }, [
        {
          title: "Kerala Tourism — Sree Padmanabhaswamy Temple",
          url: "https://www.keralatourism.org/destination/padmanabha-swamy-temple-thiruvananthapuram/13/",
        },
      ]),
      provenance: prov({ ...STD, rules: "check" }),
    },
  },
  {
    slug: "sri-ranganathaswamy-temple-srirangam",
    name: "Sri Ranganathaswamy Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Sri Ranganathaswamy Temple",
          shortDescription: "The first of the 108 Divya Desams, on an island in the Kaveri at Srirangam.",
          about:
            "Sri Ranganathaswamy Temple at Srirangam, Tiruchirappalli, is dedicated to Lord Ranganatha, a reclining form of Vishnu, and Goddess Ranganayaki. It is counted first among the 108 Divya Desams. Spread over about 156 acres with seven concentric enclosures, it is described as the largest functioning Hindu temple in the world. It stands on an island between the Kaveri and the Kollidam.",
          visitingTips: "Vaikunta Ekadasi (December–January) draws the largest crowds of the year.",
        },
      },
      location: {
        lat: 10.8628,
        lng: 78.6881,
        addressLine: "Srirangam",
        city: "Tiruchirappalli",
        district: "Tiruchirappalli",
        stateCode: "TN",
        pincode: "620006",
      },
      deities: ["Vishnu", "Ranganayaki"],
      tags: ["divya-desam"],
      links: { officialWebsite: "https://www.srirangam.org" },
      sources: sources({ title: "Srirangam temple — official website", url: "https://www.srirangam.org" }, [
        {
          title: "Incredible India — Sri Ranganathaswamy Temple",
          url: "https://www.incredibleindia.gov.in/en/tamil-nadu/tiruchirappalli/sri-ranganathaswamy-temple",
        },
      ]),
      provenance: prov(STD),
    },
  },
  {
    slug: "kanaka-durga-temple-vijayawada",
    name: "Sri Kanaka Durga Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Sri Kanaka Durga Temple",
          shortDescription: "Goddess Kanaka Durga on Indrakeeladri hill above the Krishna, Vijayawada.",
          about:
            "Sri Kanaka Durga Temple, officially Sri Durga Malleswara Swamyvarla Devasthanam, stands on Indrakeeladri hill on the banks of the Krishna river in Vijayawada. The goddess is worshipped as self-manifested (swayambhu). Devotees can climb the steps or go up by road.",
          visitingTips:
            "Dasara Navaratri, when the goddess is decorated in a different form each day, is the busiest time of the year.",
        },
      },
      location: {
        lat: 16.519,
        lng: 80.6215,
        addressLine: "Indrakeeladri",
        city: "Vijayawada",
        district: "NTR",
        stateCode: "AP",
        pincode: "520001",
      },
      deities: ["Durga"],
      links: { officialWebsite: "https://kanakadurgamma.org" },
      sources: sources(
        {
          title: "Sri Durga Malleswara Swamyvarla Devasthanam — official website",
          url: "https://kanakadurgamma.org",
        },
        [
          {
            title: "NTR district — Kanaka Durga Temple, Vijayawada",
            url: "https://ntr.ap.gov.in/tourist-place/kanaka-durga-temple-vijayawada/",
          },
        ],
      ),
      provenance: prov(STD),
    },
  },
  {
    slug: "dakshineswar-kali-temple-kolkata",
    name: "Dakshineswar Kali Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Dakshineswar Kali Temple",
          shortDescription: "Goddess Bhavatarini Kali on the Hooghly, linked with Sri Ramakrishna.",
          about:
            "Dakshineswar Kali Temple, on the east bank of the Hooghly near Kolkata, is dedicated to Goddess Kali as Bhavatarini. Rani Rashmoni built it in 1855 in the nine-spired navaratna style. The complex also has twelve Shiva temples and a Radha-Krishna temple. It is closely associated with Sri Ramakrishna Paramahamsa and Sri Sarada Devi.",
          visitingTips: "Kali Puja, on the night of Diwali, is the biggest festival here.",
        },
      },
      location: {
        lat: 22.6549,
        lng: 88.3576,
        addressLine: "Rani Rashmoni Road, Dakshineswar",
        city: "Kolkata",
        district: "North 24 Parganas",
        stateCode: "WB",
        pincode: "700076",
      },
      deities: ["Kali"],
      links: { officialWebsite: "https://www.dakshineswarkalitemple.org" },
      sources: sources({
        title: "Dakshineswar Kali Temple — official website",
        url: "https://www.dakshineswarkalitemple.org",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "tulja-bhavani-temple-tuljapur",
    name: "Shri Tulja Bhavani Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Tulja Bhavani Temple",
          shortDescription: "Goddess Bhavani of Tuljapur, a Shakti Peetha and kuldevi of Maharashtra.",
          about:
            "Shri Tulja Bhavani Temple in Tuljapur, Dharashiv district, is dedicated to Goddess Bhavani and is counted among the Shakti Peethas. The goddess is the family deity of many Maharashtrian families and is linked in tradition with Chhatrapati Shivaji Maharaj. The temple dates to about the 12th century and is run by the Shri Tulja Bhavani Temple Trust.",
          visitingTips:
            "Navaratri is the busiest time. The trust's website carries live darshan. The nearest large railway station is Solapur, about 45 km away.",
        },
      },
      location: {
        lat: 18.0115,
        lng: 76.0705,
        addressLine: "Raje Shahaji Mahadwar Road",
        city: "Tuljapur",
        district: "Dharashiv",
        stateCode: "MH",
        pincode: "413601",
      },
      deities: ["Bhavani"],
      tags: ["shakti-peetha"],
      links: { officialWebsite: "https://www.shrituljabhavani.org" },
      sources: sources({
        title: "Shri Tulja Bhavani Temple Trust — official website",
        url: "https://www.shrituljabhavani.org",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "swaminarayan-akshardham-delhi",
    name: "Swaminarayan Akshardham, New Delhi",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Swaminarayan Akshardham, New Delhi",
          shortDescription: "BAPS mandir and cultural campus on the Yamuna, New Delhi. Closed on Mondays.",
          about:
            "Swaminarayan Akshardham in New Delhi is a large stone mandir and cultural campus built by BAPS Swaminarayan Sanstha and opened in 2005. Entry to the campus and mandir is free; the exhibitions and the evening water show are ticketed.",
          rules: "The whole campus is closed every Monday. Photography is not allowed inside.",
          visitingTips:
            "Akshardham metro station on the Blue Line is about 350 m from Gate 1. Arti is at 10:30 AM and 6 PM.",
        },
      },
      location: {
        lat: 28.6127,
        lng: 77.2773,
        addressLine: "NH 24, Pramukh Swami Maharaj Marg",
        city: "New Delhi",
        district: "East Delhi",
        stateCode: "DL",
        pincode: "110092",
      },
      deities: ["Swaminarayan"],
      timings: [
        {
          days: DAILY_EXCEPT_MONDAY,
          opens: "10:00",
          closes: "20:00",
          label: "Mandir darshan (last entry to the campus 6:30 PM)",
        },
      ],
      links: { officialWebsite: "https://akshardham.com" },
      sources: sources({ title: "Akshardham — Visitor information", url: "https://akshardham.com/?p=9" }, [
        {
          title: "Delhi Tourism — Akshardham Temple",
          url: "https://delhitourism.gov.in/tourist_place/akshardham_temple.html",
        },
      ]),
      provenance: prov({ ...STD, timings: "official", rules: "check" }),
    },
  },
  {
    slug: "ambaji-mata-temple",
    name: "Shri Arasuri Ambaji Mata Temple",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Arasuri Ambaji Mata Temple",
          shortDescription: "Shakti Peetha of Maa Amba in the Aravalli hills of north Gujarat.",
          about:
            "Shri Arasuri Ambaji Mata Temple in Ambaji, Banaskantha district, is one of the major Shakti Peethas. There is no idol in the inner shrine: the goddess is worshipped through a sacred yantra. The temple is run by the Shri Arasuri Ambaji Mata Devasthan Trust, a public trust set up in 1960 and chaired by the District Collector.",
          visitingTips:
            "Gabbar hill nearby has a parikrama path with replicas of the 51 Shakti Peethas. Navratri and the Bhadarvi Poonam fair bring very large crowds. The trust runs a dining hall (bhojanalaya).",
        },
      },
      location: {
        lat: 24.3337,
        lng: 72.8496,
        addressLine: "Ambaji Temple, State Highway 9",
        city: "Ambaji",
        district: "Banaskantha",
        stateCode: "GJ",
        pincode: "385110",
      },
      deities: ["Amba"],
      tags: ["shakti-peetha"],
      links: { officialWebsite: "https://www.ambajitemple.in" },
      sources: sources({
        title: "Shri Arasuri Ambaji Mata Devasthan Trust — About",
        url: "https://www.ambajitemple.in/about",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "shrinathji-temple-nathdwara",
    name: "Shrinathji Temple, Nathdwara",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shrinathji Temple, Nathdwara",
          shortDescription: "Shrinathji, the child Krishna lifting Govardhan, near Udaipur.",
          about:
            "Shrinathji Temple in Nathdwara, about 48 km north-east of Udaipur, is dedicated to Shrinathji, Krishna as a seven-year-old child lifting the Govardhan hill. It is the principal shrine of the Pushtimarg tradition; the image was installed here in 1672. Since 1959 the temple has been run by the Nathdwara Temple Board under the Nathdwara Temple Act.",
          visitingTips:
            "Darshan happens in several short sessions (jhankis) through the day, and their times change with the season and festivals. Check the temple board's website on the day you visit.",
        },
      },
      location: {
        lat: 24.93,
        lng: 73.821,
        addressLine: "Shrinathji Mandir",
        city: "Nathdwara",
        district: "Rajsamand",
        stateCode: "RJ",
        pincode: "313301",
      },
      deities: ["Krishna"],
      links: { officialWebsite: "https://www.nathdwaratemple.org" },
      sources: sources({
        title: "Nathdwara Temple Board — official website",
        url: "https://www.nathdwaratemple.org",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "vitthal-rukmini-mandir-pandharpur",
    name: "Shri Vitthal Rukmini Mandir",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Shri Vitthal Rukmini Mandir",
          shortDescription: "Lord Vitthal and Rukmini at Pandharpur, goal of the Wari pilgrimage.",
          about:
            "Shri Vitthal Rukmini Mandir in Pandharpur, on the banks of the Chandrabhaga (Bhima) river, is the main shrine of Lord Vitthal (Vithoba), a form of Krishna, and his consort Rukmini. It is run by the Shri Vitthal Rukmini Mandir Samiti set up under a Maharashtra law.",
          visitingTips:
            "Ashadhi Ekadashi (June–July), when the Wari foot pilgrimage arrives, and Kartiki Ekadashi bring very large crowds; darshan timings change on these days.",
        },
      },
      location: {
        lat: 17.6669,
        lng: 75.3263,
        addressLine: "Shri Vitthal Mandir",
        city: "Pandharpur",
        district: "Solapur",
        stateCode: "MH",
        pincode: "413304",
      },
      deities: ["Vitthal", "Rukmini"],
      links: { officialWebsite: "https://vitthalrukminimandir.org" },
      sources: sources({
        title: "Shri Vitthal Rukmini Mandir Samiti — official website",
        url: "https://vitthalrukminimandir.org",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "yadadri-lakshmi-narasimha-temple",
    name: "Sri Lakshmi Narasimha Swamy Temple, Yadadri",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Sri Lakshmi Narasimha Swamy Temple, Yadadri",
          shortDescription: "Hill temple of Lord Narasimha at Yadagirigutta, near Hyderabad.",
          about:
            "Sri Lakshmi Narasimha Swamy Temple at Yadagirigutta (Yadadri) is a hill-top temple of Lord Narasimha, an avatar of Vishnu, about 65 km from Hyderabad. Tradition holds that Narasimha appeared here in five forms, so it is also called Pancha Narasimha Kshetram. The rebuilt stone temple reopened on 28 March 2022.",
          visitingTips: "The annual Brahmotsavam is the main festival.",
        },
      },
      location: {
        lat: 17.588,
        lng: 78.9449,
        addressLine: "Yadagirigutta Devasthanam",
        city: "Yadagirigutta",
        district: "Yadadri Bhuvanagiri",
        stateCode: "TS",
        pincode: "508115",
      },
      deities: ["Narasimha", "Lakshmi"],
      links: { officialWebsite: "https://yadadritemple.telangana.gov.in" },
      sources: sources({
        title: "Yadadri temple — official website",
        url: "https://yadadritemple.telangana.gov.in",
      }),
      provenance: prov(STD),
    },
  },
  {
    slug: "palani-murugan-temple",
    name: "Arulmigu Dhandayuthapani Swamy Temple, Palani",
    bookingMode: "INFO_ONLY",
    reviewComment: REVIEW_COMMENT,
    content: {
      texts: {
        en: {
          name: "Arulmigu Dhandayuthapani Swamy Temple, Palani",
          shortDescription: "Lord Murugan on Palani hill, third of the six abodes (Arupadai Veedu).",
          about:
            "Arulmigu Dhandayuthapani Swamy Temple in Palani, Dindigul district, is a hill-top temple of Lord Murugan and the third of his six abodes (Arupadai Veedu). It is managed by the Hindu Religious and Charitable Endowments Department of Tamil Nadu and is known for its panchamritham prasadam.",
          visitingTips:
            "The hill can be climbed by the steps or reached by the winch and rope car. Thaipusam and Panguni Uthiram are the busiest festivals.",
        },
      },
      location: {
        lat: 10.4388,
        lng: 77.5203,
        addressLine: "North Giri Street",
        city: "Palani",
        district: "Dindigul",
        stateCode: "TN",
        pincode: "624601",
      },
      deities: ["Murugan"],
      links: { officialWebsite: "https://palanimurugan.hrce.tn.gov.in" },
      sources: sources({
        title: "Arulmigu Dhandayuthapani Swamy Temple — official website (TN HR&CE)",
        url: "https://palanimurugan.hrce.tn.gov.in",
      }),
      provenance: prov(STD),
    },
  },
];

/** Every real temple the seeder publishes: the founder-verified 15 first, then the team-researched batch. */
export const ALL_REAL_TEMPLES: RealTemple[] = [...REAL_TEMPLES, ...MORE_TEMPLES, ...DIRECTORY_TEMPLES];
