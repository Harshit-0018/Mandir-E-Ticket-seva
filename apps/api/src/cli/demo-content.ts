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
