import { describe, expect, it } from "vitest";
import { bestOrder, calmestHours, haversineKm, leg, schedule, weekdayOf } from "./route.js";

const VARANASI = { slug: "kashi", lat: 25.3109, lng: 83.0107 };
const AYODHYA = { slug: "ayodhya", lat: 26.7956, lng: 82.1943 };
const PRAYAGRAJ = { slug: "prayag", lat: 25.4358, lng: 81.8463 };
const DEOGHAR = { slug: "deoghar", lat: 24.4925, lng: 86.7 };
const MADURAI = { slug: "madurai", lat: 9.9195, lng: 78.1193 };
const always = () => true;

describe("trip planning rules", () => {
  it("measures straight-line distance", () => {
    expect(haversineKm(VARANASI, AYODHYA)).toBeGreaterThan(180);
    expect(haversineKm(VARANASI, AYODHYA)).toBeLessThan(195);
  });

  it("estimates road distance and time, marking long legs", () => {
    const l = leg(VARANASI, AYODHYA);
    expect(l.roadKmApprox).toBeGreaterThan(l.km);
    expect(l.long).toBe(false);
    expect(leg(VARANASI, MADURAI).long).toBe(true);
  });

  it("orders temples along the shortest path", () => {
    const order = bestOrder([AYODHYA, DEOGHAR, PRAYAGRAJ, VARANASI]).map((p) => p.slug);
    // Deoghar is far east, so it must be at one end and Varanasi next to it.
    expect([order[0], order[3]]).toContain("deoghar");
    const iD = order.indexOf("deoghar");
    expect(order[iD === 0 ? 1 : 2]).toBe("kashi");
  });

  it("keeps the given order when there is no shorter one", () => {
    expect(bestOrder([AYODHYA, VARANASI]).map((p) => p.slug)).toEqual(["ayodhya", "kashi"]);
  });

  it("fits nearby temples on the same day and moves on when the day is full", () => {
    const s = schedule([VARANASI, PRAYAGRAJ, AYODHYA], "2027-03-10", always);
    expect(s.placed[0]!.dayIndex).toBe(0);
    expect(s.placed[1]!.dayIndex).toBe(0); // ~3.5 h by road + visit fits
    expect(s.placed[1]!.travel?.fromSlug).toBe("kashi");
    expect(s.placed[2]!.dayIndex).toBe(1);
    expect(s.daysNeeded).toBe(2);
  });

  it("gives a long journey a day of its own", () => {
    const s = schedule([VARANASI, MADURAI], "2027-03-10", always);
    expect(s.placed[1]!.dayIndex).toBe(2);
    expect(s.placed[1]!.travel).toBeNull();
    expect(s.travelDays.get(1)?.fromSlug).toBe("kashi");
    expect(s.daysNeeded).toBe(3);
  });

  it("moves a visit to the next day the temple is open", () => {
    // 2027-03-08 is a Monday.
    expect(weekdayOf("2027-03-08")).toBe(1);
    const closedMonday = (_: unknown, date: string) => weekdayOf(date) !== 1;
    const s = schedule([AYODHYA], "2027-03-08", closedMonday);
    expect(s.placed[0]!.dayIndex).toBe(1);
    expect(s.placed[0]!.movedForClosure).toBe(true);
  });

  it("picks the calmest hours inside opening hours", () => {
    const cells = [
      { hour: 4, p50: 1 },
      { hour: 7, p50: 10 },
      { hour: 9, p50: 30 },
      { hour: 14, p50: 8 },
      { hour: 21, p50: 2 },
    ];
    const open = [{ opens: "06:00", closes: "20:00" }];
    expect(calmestHours(cells, open).map((c) => c.hour)).toEqual([14, 7, 9]);
    expect(calmestHours(cells, null, 2).map((c) => c.hour)).toEqual([4, 21]);
  });
});
