import { describe, expect, it } from "vitest";
import type { TripPlan } from "@mds/contracts";
import { tripDates } from "../application/narad.service.js";
import { tripReply } from "./trip.js";
import { findTemples, rangeOf, understand } from "./understand.js";

const NAMES = new Map([
  ["kashi-vishwanath-temple-varanasi", "Shri Kashi Vishwanath Temple"],
  ["shri-ram-janmabhoomi-mandir-ayodhya", "Shri Ram Janmabhoomi Mandir"],
  ["baba-baidyanath-dham-deoghar", "Baba Baidyanath Dham"],
  ["palani-murugan-temple", "Arulmigu Dhandayuthapani Swamy Temple, Palani"],
  ["meenakshi-amman-temple-madurai", "Arulmigu Meenakshi Sundareswarar Temple"],
]);

describe("Narad ji trip understanding", () => {
  it("recognises trip questions in English, Hindi and Tamil", () => {
    expect(understand("Plan a trip to Kashi and Ayodhya", "en").intents).toContain("TRIP");
    expect(understand("काशी और अयोध्या की यात्रा", "en").intents).toContain("TRIP");
    expect(understand("மதுரை பழனி பயணம்", "en").intents).toContain("TRIP");
  });

  it("finds every temple named, in the order said", () => {
    const u = understand("first ayodhya then kashi and baba dham", "en");
    expect(findTemples(u.normalized, NAMES)).toEqual([
      "shri-ram-janmabhoomi-mandir-ayodhya",
      "kashi-vishwanath-temple-varanasi",
      "baba-baidyanath-dham-deoghar",
    ]);
    // "Arulmigu" is in two temple names: it must not pull in Meenakshi.
    expect(findTemples(understand("palani trip", "en").normalized, NAMES)).toEqual(["palani-murugan-temple"]);
  });

  it("reads date ranges in many forms", () => {
    expect(rangeOf("trip 10 to 14 march")).toMatchObject({
      from: { day: 10, month: 2 },
      to: { day: 14, month: 2 },
    });
    expect(rangeOf("march 10-14")).toMatchObject({ from: { day: 10, month: 2 }, to: { day: 14, month: 2 } });
    expect(rangeOf("28 dec to 3 jan")).toMatchObject({
      from: { day: 28, month: 11 },
      to: { day: 3, month: 0 },
    });
    expect(rangeOf("10 से 14 मार्च")).toMatchObject({ from: { day: 10, month: 2 }, to: { day: 14, month: 2 } });
    expect(rangeOf("from 5th of april for 4 days")).toMatchObject({ from: { day: 5, month: 3 }, days: 4 });
    expect(rangeOf("next week").startOffset).toBe(7);
    expect(rangeOf("may i go").from).toBeNull();
  });

  it("turns them into trip dates after today", () => {
    const today = "2026-12-07";
    expect(tripDates(understand("kashi ayodhya 10 to 14 march", "en"), today)).toEqual({
      from: "2027-03-10",
      to: "2027-03-14",
    });
    expect(tripDates(understand("kashi ayodhya 28 dec to 2 jan", "en"), today)).toEqual({
      from: "2026-12-28",
      to: "2027-01-02",
    });
    expect(tripDates(understand("kashi ayodhya for 3 days", "en"), today)).toEqual({
      from: "2026-12-08",
      to: "2026-12-10",
    });
    expect(tripDates(understand("kashi ayodhya next week", "en"), today).from).toBe("2026-12-14");
    expect(tripDates(understand("kashi ayodhya in february", "en"), today).from).toBe("2027-02-01");
  });
});

describe("Narad ji trip reply", () => {
  const plan: TripPlan = {
    from: "2027-03-10",
    to: "2027-03-11",
    requestedTo: "2027-03-11",
    daysNeeded: 2,
    spareDays: 0,
    totalKmApprox: 240,
    unknown: [],
    locale: "en",
    warnings: [{ code: "BUSY_FESTIVAL", temple: "kashi", date: "2027-03-10", detail: "Holi" }],
    days: [
      {
        date: "2027-03-10",
        weekday: 3,
        travel: null,
        beyondRequested: false,
        stops: [
          {
            temple: {
              slug: "kashi",
              name: "Kashi Vishwanath",
              city: "Varanasi",
              stateCode: "UP",
              lat: 25.3,
              lng: 83,
              bookingMode: "EXTERNAL_OFFICIAL",
            },
            travel: null,
            opening: [{ opens: "03:00", closes: "23:00", label: "Darshan" }],
            timingsKnown: true,
            timingsNote: null,
            calmer: { basis: "NONE", dataClass: null, asOf: null, hours: [] },
            festivals: [{ key: "holi", name: "Holi", busy: true, atTemple: true }],
            booking: {
              mode: "EXTERNAL_OFFICIAL",
              officialUrl: "https://example.org/book",
              darshanType: null,
              slots: [],
            },
          },
        ],
      },
      {
        date: "2027-03-11",
        weekday: 4,
        travel: null,
        beyondRequested: false,
        stops: [
          {
            temple: {
              slug: "demo",
              name: "Demo Mandir",
              city: "Pune",
              stateCode: "MH",
              lat: 18.5,
              lng: 73.8,
              bookingMode: "DEMO",
            },
            travel: {
              fromSlug: "kashi",
              fromName: "Kashi Vishwanath",
              km: 100,
              roadKmApprox: 135,
              hoursApprox: 3,
              long: false,
            },
            opening: [],
            timingsKnown: false,
            timingsNote: null,
            calmer: {
              basis: "PATTERN",
              dataClass: "SIMULATED",
              asOf: "2027-03-01T00:00:00Z",
              hours: [{ hour: 7, lo: 5, hi: 12 }],
            },
            festivals: [],
            booking: {
              mode: "DEMO",
              officialUrl: null,
              darshanType: "General",
              slots: [
                {
                  slotId: "00000000-0000-4000-8000-000000000001",
                  localStart: "07:00",
                  localEnd: "07:30",
                  state: "AVAILABLE",
                },
              ],
            },
          },
        ],
      },
    ],
  };

  it("gives one section per day with honest labels and booking buttons", () => {
    const r = tripReply(plan, "en");
    expect(r.answers[0]).toContain("2-day plan");
    expect(r.sections).toHaveLength(2);
    const day1 = r.sections[0]!.lines.join(" ");
    expect(day1).toContain("No crowd data");
    expect(day1).toContain("Holi");
    expect(r.sections[0]!.tone).toBe("notice");
    const day2 = r.sections[1]!.lines.join(" ");
    expect(day2).toContain("rough estimate");
    expect(day2).toContain("SIMULATED DEMO data");
    expect(day2).toContain("Timings not given");
    expect(r.actions[0]!.href).toBe("/trip-planner?temples=kashi,demo&from=2027-03-10&to=2027-03-11");
    expect(r.actions.some((a) => a.kind === "official" && a.href === "https://example.org/book")).toBe(true);
    expect(r.actions.some((a) => a.kind === "book" && a.href.startsWith("/book?slot="))).toBe(true);
  });

  it("speaks Hindi and Tamil", () => {
    expect(tripReply(plan, "hi").answers[0]).toContain("योजना");
    expect(tripReply(plan, "ta").answers[0]).toContain("திட்டம்");
  });
});
