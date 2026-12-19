import {
  TempleContentDocument,
  type CrowdForecast,
  type CrowdOutlookBrief,
  type CrowdPattern,
  type CurrentCrowd,
  type PublicCrowdAlert,
} from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { compose, type ComposeInput, type TempleFacts } from "./compose.js";
import { friendlyTime, istDay, longDate } from "./format.js";
import { findTemple, understand } from "./understand.js";

describe("understand", () => {
  it("recognises belongings storage and short-queue visit questions without a model", () => {
    expect(understand("Mandir ke paas samaan kahan rakh sakte hain?", "en").intents).toContain("FACILITIES");
    expect(understand("Is there a cloakroom?", "en").intents).toContain("FACILITIES");
    expect(understand("सामान कहाँ रखें?", "hi").intents).toContain("FACILITIES");
    expect(understand("கோயிலுக்கு எப்போது செல்வது நல்லது?", "ta").intents).toEqual(["BEST_TIME"]);
    expect(understand("வரிசையில் நிற்காமல் தரிசிக்க என்ன நேரம்?", "ta").intents).toContain("BEST_TIME");
  });
  it("reads English, Hinglish and Hindi questions", () => {
    expect(understand("Kashi Vishwanath timings today?", "en").intents).toEqual(["TIMINGS"]);
    expect(understand("Kashi Vishwanath timings today?", "en").dayOffset).toBe(0);
    expect(understand("tirupati mein kitni bheed hai abhi", "en").intents).toEqual(["CROWD"]);
    const hi = understand("क्या तिरुपति बुज़ुर्गों के लिए आसान है?", "en");
    expect(hi.locale).toBe("hi");
    expect(hi.intents).toContain("ACCESSIBILITY");
    expect(understand("कल सोमनाथ मंदिर कब खुलेगा", "en").dayOffset).toBe(1);
  });

  it("reads Tamil questions and answers in Tamil", () => {
    const q = understand("மீனாட்சி அம்மன் கோயில் இன்றைய நேரம்", "en");
    expect(q).toMatchObject({ intents: ["TIMINGS"], locale: "ta", dayOffset: 0 });
    expect(understand("திருப்பதி முதியோருக்கு எளிதானதா?", "en").intents).toContain("ACCESSIBILITY");
    expect(understand("2027 தீபாவளி எப்போது?", "en")).toMatchObject({ intents: ["FESTIVALS"], year: 2027 });
    expect(understand("ராமேஸ்வரம் கோயிலில் இப்போது கூட்டம் எவ்வளவு?", "en").intents).toEqual(["CROWD"]);
    expect(understand("நாளை சிறந்த நேரம்", "en")).toMatchObject({ intents: ["BEST_TIME"], dayOffset: 1 });
    const names = new Map([["meenakshi-amman-temple-madurai", "Arulmigu Meenakshi Sundareswarar Temple"]]);
    expect(findTemple(understand("மதுரை மீனாட்சி தரிசனம்", "en").normalized, names)).toBe(
      "meenakshi-amman-temple-madurai",
    );
  });

  it("reads Telugu questions and answers in Telugu", () => {
    const q = understand("తిరుమల ఈ రోజు దర్శన సమయాలు", "en");
    expect(q).toMatchObject({ intents: ["TIMINGS"], locale: "te", dayOffset: 0 });
    expect(understand("శ్రీశైలం వృద్ధులకు సులభమా?", "en").intents).toContain("ACCESSIBILITY");
    expect(understand("2027 దీపావళి ఎప్పుడు?", "en")).toMatchObject({ intents: ["FESTIVALS"], year: 2027 });
    expect(understand("యాదాద్రిలో ఇప్పుడు రద్దీ ఎంత?", "en").intents).toEqual(["CROWD"]);
    expect(understand("రేపు ఉత్తమ సమయం", "en")).toMatchObject({ intents: ["BEST_TIME"], dayOffset: 1 });
    expect(understand("అక్టోబర్ పండుగలు", "en").month).toEqual({ index: 9 });
    const names = new Map([["tirumala-venkateswara-temple", "Sri Venkateswara Temple, Tirumala"]]);
    expect(findTemple(understand("తిరుపతి వెంకటేశ్వర దర్శనం", "en").normalized, names)).toBe(
      "tirumala-venkateswara-temple",
    );
  });

  it("finds a month in the question (English, Hindi, Tamil), but not the word 'may'", () => {
    expect(understand("festivals in January 2027", "en")).toMatchObject({
      intents: ["FESTIVALS"],
      month: { index: 0 },
      year: 2027,
    });
    expect(understand("अगले महीने के त्योहार", "en").month).toEqual({ offset: 1 });
    expect(understand("இந்த மாதம் திருவிழாக்கள்", "en").month).toEqual({ offset: 0 });
    expect(understand("what is in october", "en").month).toEqual({ index: 9 });
    expect(understand("may I take my phone inside", "en").month).toBeNull();
    expect(understand("festivals in may", "en").month).toEqual({ index: 4 });
  });

  it("treats 'best time' as one question, not crowd + timings", () => {
    expect(understand("best time to visit Somnath", "en").intents).toEqual(["BEST_TIME"]);
    expect(understand("When is Diwali 2027?", "en")).toMatchObject({ intents: ["FESTIVALS"], year: 2027 });
    expect(understand("Namaste", "hi").intents).toEqual(["GREETING"]);
    expect(understand("xyz qwerty", "en").intents).toEqual([]);
  });

  it("finds the temple by everyday names", () => {
    const names = new Map([
      ["kashi-vishwanath-temple-varanasi", "Shri Kashi Vishwanath Temple"],
      ["tirumala-venkateswara-temple", "Sri Venkateswara Swamy Temple, Tirumala"],
      ["demo-ganesh-mandir-pune", "Shree Ganesh Mandir (Demo)"],
    ]);
    expect(findTemple(understand("balaji darshan kab", "en").normalized, names)).toBe(
      "tirumala-venkateswara-temple",
    );
    expect(findTemple(understand("बनारस मंदिर का समय", "en").normalized, names)).toBe(
      "kashi-vishwanath-temple-varanasi",
    );
    expect(findTemple(understand("ganesh mandir timings", "en").normalized, names)).toBe(
      "demo-ganesh-mandir-pune",
    );
    expect(findTemple(understand("temple timings", "en").normalized, names)).toBeNull();
  });
});

describe("format", () => {
  it("uses India time and friendly words", () => {
    // 20:00 UTC on 5 Dec is 01:30 IST on 6 Dec (a Sunday).
    expect(istDay(new Date("2026-12-05T20:00:00Z"))).toEqual({ date: "2026-12-06", weekday: 0 });
    expect(friendlyTime("04:30", "en")).toBe("4:30 am");
    expect(friendlyTime("19:00", "hi")).toBe("शाम 7:00");
    expect(longDate("2027-10-29", "en")).toBe("29 October 2027 (Friday)");
  });
});

const content = TempleContentDocument.parse({
  texts: {
    en: {
      name: "Test Temple",
      shortDescription: "A temple for tests.",
      about: "About the temple.",
      dressCode: "Wear traditional clothes. Shorts are not allowed.",
      accessibility: "Wheelchairs are available at the main gate.",
    },
  },
  location: {
    lat: 25.31,
    lng: 83.01,
    addressLine: "1 Temple Road",
    city: "Varanasi",
    district: "Varanasi",
    stateCode: "UP",
    pincode: "221001",
  },
  timings: [{ days: [0, 1, 2, 3, 4, 5, 6], opens: "04:00", closes: "11:00", label: "Morning darshan" }],
  sources: [
    {
      key: "site",
      type: "OFFICIAL_SITE",
      title: "Official website",
      url: "https://example.org",
      capturedAt: "2026-11-01",
    },
  ],
  provenance: {
    about: { sourceKey: "site", verifiedAt: "2026-11-01" },
    location: { sourceKey: "site", verifiedAt: "2026-11-01" },
    timings: { sourceKey: "site", verifiedAt: "2026-11-01" },
    rules: { sourceKey: "site", verifiedAt: "2026-11-01" },
    accessibility: { sourceKey: "site", verifiedAt: "2026-11-01" },
  },
});

const temple: TempleFacts = {
  slug: "test-temple",
  name: "Test Temple",
  bookingMode: "EXTERNAL_OFFICIAL",
  content,
};
const now = new Date("2026-12-05T06:00:00Z");

function input(question: string, over: Partial<ComposeInput> = {}): ComposeInput {
  const u = understand(question, "en");
  return {
    u,
    intents: u.intents,
    today: istDay(now),
    day: { ...istDay(now), offset: 0 },
    nowMs: now.getTime(),
    temple,
    crowd: null,
    pattern: null,
    festivals: null,
    exampleTemples: [],
    ...over,
  };
}

describe("compose", () => {
  it("answers timings from verified content with its source", () => {
    const r = compose(input("timings today"));
    expect(r.answer).toContain("4:00 am – 11:00 am");
    expect(r.sections[0]!.source).toEqual({
      title: "Official website",
      url: "https://example.org",
      verifiedAt: "2026-11-01",
    });
    expect(r.actions[0]).toEqual({ kind: "temple", label: "Open Test Temple", href: "/temples/test-temple" });
  });

  it("says plainly when there is no crowd report instead of guessing", () => {
    const empty: CurrentCrowd = { freshnessMinutes: 30, zones: [], generatedAt: now.toISOString() };
    const r = compose(input("is it crowded", { crowd: empty }));
    expect(r.answer).toContain("I will not guess");
    expect(r.sections[0]!.tone).toBe("notice");
  });

  it("labels simulated crowd data", () => {
    const crowd: CurrentCrowd = {
      freshnessMinutes: 30,
      generatedAt: now.toISOString(),
      zones: [
        {
          gateId: null,
          name: null,
          level: null,
          wait: {
            value: { min: 20, max: 30 },
            dataClass: "SIMULATED",
            asOf: new Date(now.getTime() - 5 * 60_000).toISOString(),
            sourceIds: [],
            confidence: 0,
            method: "simulator",
            stale: false,
          },
          vigilance: "GREEN",
        },
      ],
    };
    const r = compose(input("is it crowded", { crowd }));
    expect(r.answer).toContain("20 to 30 minutes");
    expect(r.answer).toContain("SIMULATED");
  });

  it("gives the same whole-temple level devotees see on the website", () => {
    const asOf = new Date(now.getTime() - 5 * 60_000).toISOString();
    const crowd: CurrentCrowd = {
      freshnessMinutes: 30,
      generatedAt: now.toISOString(),
      zones: [
        {
          gateId: null,
          name: null,
          level: {
            value: "LOW",
            dataClass: "ESTIMATED",
            asOf,
            sourceIds: [],
            confidence: 0.9,
            method: "queue-thresholds-v1",
            stale: false,
          },
          wait: {
            value: { min: 240, max: 240 },
            dataClass: "OBSERVED",
            asOf,
            sourceIds: [],
            confidence: 1,
            method: "direct-observation",
            stale: false,
          },
          vigilance: "RED",
        },
      ],
    };
    const outlook: CrowdOutlookBrief = {
      now: {
        level: "VERY_HIGH",
        wait: { min: 240, max: 240 },
        source: "STAFF_REPORTED",
        dataClass: "OBSERVED",
        asOf,
        ageMinutes: 5,
        freshness: "FRESH",
        zone: null,
      },
      advice: "LONG_WAIT",
      bestWindow: null,
      demo: false,
    };
    const r = compose(input("is it crowded", { crowd, outlook }));
    expect(r.answer).toContain("Crowd: very high.");
    expect(r.answer).not.toContain("Crowd: low.");
  });

  it("recommends quieter hours from the historical pattern", () => {
    const pattern: CrowdPattern = {
      pattern: {
        value: {
          unit: "WAIT_MINUTES",
          weeks: 8,
          cells: [
            { weekday: 2, hour: 6, p50: 10, p90: 20, n: 5 },
            { weekday: 6, hour: 10, p50: 90, p90: 120, n: 5 },
          ],
        },
        dataClass: "HISTORICAL",
        asOf: now.toISOString(),
        sourceIds: [],
        confidence: 0.7,
        sampleSize: 10,
        method: "hourly-p50-p90-v1",
        stale: false,
      },
    };
    const r = compose(input("best time to visit", { pattern }));
    expect(r.answer).toContain("Tuesday around 6:00 am");
    expect(r.sections[0]!.lines.at(-1)).toContain("not a promise");
  });

  it("prefers the forecast for the day asked about, with festival and accuracy (R3)", () => {
    const day = istDay(now, 1).date;
    const cell = (hour: number, p50: number) => ({
      date: day,
      hour,
      p50,
      lo: p50 - 5,
      hi: p50 + 5,
      vigilance: "GREEN" as const,
      festival: {
        key: "diwali",
        names: { en: "Diwali", hi: "दिवाली", ta: "தீபாவளி", te: "దీపావళి" },
        templeFestival: false,
      },
    });
    const forecast: CrowdForecast = {
      forecast: {
        value: { unit: "WAIT_MINUTES", horizonDays: 14, cells: [cell(6, 40), cell(9, 15), cell(14, 25)] },
        dataClass: "FORECAST",
        asOf: now.toISOString(),
        sourceIds: ["s"],
        confidence: 0.8,
        method: "seasonal-festival-v1",
        stale: false,
      },
      model: {
        version: "seasonal-festival-v1",
        ranAt: now.toISOString(),
        trainingWeeks: 6,
        trainingPoints: 500,
        maeMinutes: 7.6,
        intervalCoverage: 0.8,
        festivalDaysSeen: 2,
      },
    };
    const tomorrow = { ...istDay(now, 1), offset: 1 };
    const r = compose(input("best time tomorrow", { forecast, day: tomorrow }));
    expect(r.answer).toContain("expected tomorrow");
    expect(r.answer).toMatch(/9:00 am, 2:00 pm and 6:00 am/);
    const lines = r.sections[0]!.lines.join(" ");
    expect(lines).toContain("Diwali");
    expect(lines).toContain("off by about 8 minutes");
    expect(r.sections[0]!.tone).toBe("notice");
    // A stale forecast is not used: back to "not enough information".
    const stale = { ...forecast, forecast: { ...forecast.forecast!, stale: true } };
    expect(compose(input("best time tomorrow", { forecast: stale, day: tomorrow })).answer).toContain(
      "do not have enough",
    );
  });

  it("adds crowd warnings in words to the crowd answer (R3)", () => {
    const alerts: PublicCrowdAlert[] = [
      {
        id: "00000000-0000-4000-8000-000000000001",
        kind: "CROWD_RISING",
        vigilance: "ORANGE",
        dataClass: "OBSERVED",
        gate: null,
        params: { waitMin: 90, waitMax: 120 },
        startsAt: now.toISOString(),
        endsAt: null,
        updatedAt: now.toISOString(),
      },
    ];
    const r = compose(input("is it crowded", { alerts }));
    const warn = r.sections.find((s) => s.title === "Crowd warnings")!;
    expect(warn.lines[0]).toBe("Orange (very busy, allow extra time) — the crowd is rising now");
    expect(warn.tone).toBe("notice");
  });

  it("links out for an official-only temple and never offers booking here", () => {
    const r = compose(input("how to book"));
    expect(r.answer).toContain("only on its official website");
    expect(r.actions.some((a) => a.kind === "book")).toBe(false);
  });

  it("asks which temple when it is needed, offering temples to tap", () => {
    const r = compose(input("timings today", { temple: null, exampleTemples: ["Kashi", "Puri"] }));
    expect(r.answer).toContain("Which temple");
    expect(r.suggestions).toEqual(["Kashi timings today", "Puri timings today"]);
  });

  it("admits when it does not understand", () => {
    const r = compose(input("xyz qwerty", { temple: null }));
    expect(r.understoodBy).toBe("none");
    expect(r.suggestions.length).toBeGreaterThan(0);
  });

  it("answers in Tamil", () => {
    const u = understand("இன்றைய நேரம்", "en");
    const r = compose({ ...input(""), u, intents: u.intents });
    expect(r.locale).toBe("ta");
    expect(r.answer).toContain("காலை 4:00");
    expect(r.actions[0]!.label).toBe("Test Temple திறக்க");
  });

  it("answers in Telugu", () => {
    const u = understand("ఈ రోజు సమయాలు", "en");
    const r = compose({ ...input(""), u, intents: u.intents });
    expect(r.locale).toBe("te");
    expect(r.answer).toContain("ఉదయం 4:00");
    expect(r.actions[0]!.label).toBe("Test Temple తెరవండి");
  });

  it("answers in Hindi", () => {
    const u = understand("क्या पहनें", "en");
    const r = compose({ ...input(""), u, intents: u.intents });
    expect(r.locale).toBe("hi");
    expect(r.sections[0]!.title).toBe("क्या पहनें");
  });
});
