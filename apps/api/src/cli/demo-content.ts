import type { CreateTemplatesBodyRaw, DarshanTypeInputRaw } from "@mds/contracts";
import type { TempleContentInput } from "@mds/contracts";

/**
 * Fictional demonstration temples (booking mode DEMO). Names, addresses, timings and facilities are
 * invented and labelled as such; they must never be presented as real temples.
 */
const today = new Date().toISOString().slice(0, 10);
const demoSource = {
  key: "demo",
  type: "OTHER" as const,
  title: "Fictional demonstration content created by the Mandir Darshan Seva team",
  capturedAt: today,
};
const allSections = (sections: string[]) =>
  Object.fromEntries(sections.map((s) => [s, { sourceKey: "demo", verifiedAt: today }]));

export interface DemoTemple {
  slug: string;
  name: string;
  content: TempleContentInput;
}

export const DEMO_TEMPLES: DemoTemple[] = [
  {
    slug: "demo-ganesh-mandir-pune",
    name: "Demo Ganesh Mandir, Pune",
    content: {
      texts: {
        en: {
          name: "Demo Ganesh Mandir, Pune",
          shortDescription:
            "A fictional neighbourhood Ganesh temple used to demonstrate Mandir Darshan Seva.",
          about:
            "This temple does not exist. It is demonstration content showing how a temple profile looks: verified timings, rules, facilities and entry gates, each with its source and the date it was last checked.",
          rules: "Photography is not allowed inside the sanctum. Mobile phones must be on silent.",
          dressCode: "Modest, traditional clothing is recommended.",
          accessibility: "Step-free entry through Gate B. Wheelchairs are available at the information desk.",
          visitingTips: "Weekday mornings are usually calmer. Tuesdays are busier.",
        },
        hi: {
          name: "डेमो गणेश मंदिर, पुणे",
          shortDescription: "मंदिर दर्शन सेवा का प्रदर्शन करने के लिए एक काल्पनिक गणेश मंदिर।",
          about: "यह मंदिर वास्तविक नहीं है। यह केवल प्रदर्शन के लिए बनाई गई सामग्री है।",
        },
      },
      location: {
        lat: 18.5167,
        lng: 73.8563,
        addressLine: "Demo Road (fictional address)",
        city: "Pune",
        district: "Pune",
        stateCode: "MH",
        pincode: "411002",
      },
      deities: ["Ganesha"],
      tags: ["demo"],
      timings: [
        { days: [0, 1, 2, 3, 4, 5, 6], opens: "05:30", closes: "12:00", label: "Morning darshan" },
        { days: [0, 1, 2, 3, 4, 5, 6], opens: "16:00", closes: "21:30", label: "Evening darshan" },
      ],
      timingsNote: "Fictional timings for demonstration.",
      facilities: [
        { type: "footwear_stand", available: true },
        { type: "drinking_water", available: true },
        { type: "toilets", available: true },
        { type: "wheelchair_access", available: true, note: "Via Gate B" },
        { type: "parking", available: false, note: "Use public parking nearby" },
      ],
      gates: [
        { key: "gate-a", name: "Gate A (main entrance)", accessible: false },
        { key: "gate-b", name: "Gate B (step-free)", accessible: true },
      ],
      sources: [demoSource],
      provenance: allSections([
        "about",
        "location",
        "timings",
        "rules",
        "facilities",
        "accessibility",
        "gates",
      ]),
    },
  },
  {
    slug: "demo-shiva-temple-varanasi",
    name: "Demo Shiva Temple, Varanasi",
    content: {
      texts: {
        en: {
          name: "Demo Shiva Temple, Varanasi",
          shortDescription: "A fictional riverside Shiva temple for demonstrations and testing.",
          about: "This temple does not exist. It demonstrates a larger temple with several entry gates.",
          rules: "Bags are checked at the entrance. Leather items are not allowed inside.",
          accessibility: "Some steps at the riverside entrance; the north gate is step-free.",
        },
      },
      location: {
        lat: 25.3109,
        lng: 83.0107,
        addressLine: "Demo Ghat Lane (fictional address)",
        city: "Varanasi",
        district: "Varanasi",
        stateCode: "UP",
        pincode: "221001",
      },
      deities: ["Shiva"],
      tags: ["demo"],
      timings: [{ days: [0, 1, 2, 3, 4, 5, 6], opens: "04:00", closes: "23:00", label: "Darshan" }],
      facilities: [
        { type: "cloakroom", available: true },
        { type: "locker", available: true },
        { type: "first_aid", available: true },
      ],
      gates: [
        { key: "north", name: "North Gate (step-free)", accessible: true },
        { key: "ghat", name: "Ghat Gate", accessible: false },
      ],
      sources: [demoSource],
      provenance: allSections([
        "about",
        "location",
        "timings",
        "rules",
        "facilities",
        "accessibility",
        "gates",
      ]),
    },
  },
  {
    slug: "demo-krishna-temple-kochi",
    name: "Demo Krishna Temple, Kochi",
    content: {
      texts: {
        en: {
          name: "Demo Krishna Temple, Kochi",
          shortDescription: "A fictional Krishna temple in Kochi used for demonstrations.",
          about: "This temple does not exist. It demonstrates a temple with a traditional dress code.",
          dressCode: "Men: mundu or dhoti, upper body uncovered inside. Women: saree or churidar.",
        },
      },
      location: {
        lat: 9.9312,
        lng: 76.2673,
        addressLine: "Demo Temple Street (fictional address)",
        city: "Kochi",
        district: "Ernakulam",
        stateCode: "KL",
        pincode: "682001",
      },
      deities: ["Krishna"],
      tags: ["demo"],
      timings: [
        { days: [0, 1, 2, 3, 4, 5, 6], opens: "04:30", closes: "11:00", label: "Morning" },
        { days: [0, 1, 2, 3, 4, 5, 6], opens: "17:00", closes: "20:30", label: "Evening" },
      ],
      facilities: [{ type: "footwear_stand", available: true }],
      sources: [demoSource],
      provenance: allSections(["about", "location", "timings", "rules", "facilities"]),
    },
  },
];

/** Fictional darshan schedules for the demo temples (M3). Times are IST. */
export interface DemoSchedule {
  type: DarshanTypeInputRaw;
  windows: CreateTemplatesBodyRaw[];
  /** A demonstration date exception this many days from today. */
  exception?: { inDays: number; kind: "CLOSED" | "CAPACITY"; capacityPercent?: number; reason: string };
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export const DEMO_SCHEDULES: Record<string, DemoSchedule[]> = {
  "demo-ganesh-mandir-pune": [
    {
      type: {
        code: "general",
        nameEn: "General Darshan",
        nameHi: "सामान्य दर्शन",
        nameTa: "பொது தரிசனம்",
        nameTe: "సాధారణ దర్శనం",
        descriptionEn: "Darshan in the main queue. Demonstration schedule.",
        durationMinutes: 40,
        maxGroupSize: 6,
        bookingWindowDays: 30,
        cancellationCutoffMinutes: 120,
      },
      windows: [
        {
          weekdays: EVERY_DAY,
          startTime: "06:00",
          endTime: "12:00",
          slotMinutes: 30,
          capacity: 120,
          validFrom: "2026-01-01",
        },
        {
          weekdays: EVERY_DAY,
          startTime: "16:00",
          endTime: "21:00",
          slotMinutes: 30,
          capacity: 120,
          validFrom: "2026-01-01",
        },
      ],
      exception: {
        inDays: 9,
        kind: "CAPACITY",
        capacityPercent: 150,
        reason: "Demonstration festival day: extra capacity",
      },
    },
    {
      type: {
        code: "aarti",
        nameEn: "Evening Aarti",
        nameHi: "संध्या आरती",
        nameTa: "மாலை ஆரத்தி",
        nameTe: "సాయంత్రం హారతి",
        descriptionEn: "Attend the evening aarti in the main hall. Demonstration schedule.",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 14,
        cancellationCutoffMinutes: 240,
        sortOrder: 1,
      },
      windows: [
        {
          weekdays: EVERY_DAY,
          startTime: "19:00",
          endTime: "19:45",
          slotMinutes: 45,
          capacity: 60,
          validFrom: "2026-01-01",
        },
      ],
    },
    {
      // Paid darshan for trying Razorpay test payments (ADR-047): no real money moves.
      type: {
        code: "special",
        nameEn: "Special Darshan (paid)",
        nameHi: "विशेष दर्शन (शुल्क)",
        nameTa: "சிறப்பு தரிசனம் (கட்டணம்)",
        nameTe: "ప్రత్యేక దర్శనం (రుసుము)",
        descriptionEn:
          "Shorter queue with a fee. Demonstration: payments are in Razorpay TEST mode; no real money moves.",
        durationMinutes: 20,
        maxGroupSize: 4,
        bookingWindowDays: 14,
        cancellationCutoffMinutes: 120,
        sortOrder: 2,
        pricePaise: 10_000,
      },
      windows: [
        {
          weekdays: EVERY_DAY,
          startTime: "07:00",
          endTime: "11:00",
          slotMinutes: 60,
          capacity: 30,
          validFrom: "2026-01-01",
        },
      ],
    },
  ],
  "demo-shiva-temple-varanasi": [
    {
      type: {
        code: "general",
        nameEn: "General Darshan",
        nameHi: "सामान्य दर्शन",
        nameTa: "பொது தரிசனம்",
        nameTe: "సాధారణ దర్శనం",
        descriptionEn: "Darshan in the main queue. Demonstration schedule.",
        durationMinutes: 60,
        maxGroupSize: 6,
        bookingWindowDays: 30,
        cancellationCutoffMinutes: 180,
      },
      windows: [
        {
          weekdays: EVERY_DAY,
          startTime: "04:00",
          endTime: "11:00",
          slotMinutes: 60,
          capacity: 300,
          validFrom: "2026-01-01",
        },
        {
          weekdays: EVERY_DAY,
          startTime: "12:00",
          endTime: "22:00",
          slotMinutes: 60,
          capacity: 300,
          validFrom: "2026-01-01",
        },
      ],
      exception: { inDays: 12, kind: "CLOSED", reason: "Demonstration closure: temple cleaning day" },
    },
  ],
  "demo-krishna-temple-kochi": [
    {
      type: {
        code: "general",
        nameEn: "General Darshan",
        descriptionEn: "Darshan in the main queue. Demonstration schedule.",
        durationMinutes: 30,
        maxGroupSize: 8,
        bookingWindowDays: 21,
        cancellationCutoffMinutes: 60,
      },
      windows: [
        {
          weekdays: [1, 2, 3, 4, 5, 6],
          startTime: "05:00",
          endTime: "12:00",
          slotMinutes: 60,
          capacity: 80,
          validFrom: "2026-01-01",
        },
        {
          weekdays: [0],
          startTime: "05:00",
          endTime: "13:00",
          slotMinutes: 60,
          capacity: 120,
          validFrom: "2026-01-01",
        },
      ],
    },
  ],
};
