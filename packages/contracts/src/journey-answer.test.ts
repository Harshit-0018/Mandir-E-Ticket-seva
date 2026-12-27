import { it, expect } from "vitest";
import { journeyAnswer, journeyIntent, journeyQuestions } from "./journey-answer.js";
import { NaradReply } from "./assistant.js";
import { preparation, type YatraRoute } from "./yatra.js";
const display = {
  locale: "en" as const,
  t: (key: string, params?: Record<string, string | number>) => key + Object.values(params ?? {}).join(" "),
  date: String,
  time: String,
  stamp: String,
};
const now = Date.parse("2027-01-01T20:00Z");
const stop = { arrival: "08:00", slug: "example", name: "Example", demo: true, city: "Kochi" };
const route: YatraRoute = {
  at: now,
  party: 4,
  family: true,
  comfort: true,
  checked: ["phone"],
  days: [{ date: "2027-01-02", places: [stop, { ...stop, name: "Second", arrival: "12:00" }] }],
};
it("keeps local prompts specific and recognises Hinglish", () => {
  expect(journeyIntent("Agla mandir kaunsa hai?", display.t)).toBe("next");
  expect(journeyIntent("what’s left to prepare?", display.t)).toBe("todo");
  expect(journeyIntent("show my itinerary", display.t)).toBe("day");
  expect(journeyIntent("is my next stop accessible?", display.t)).toBe("access");
  expect(journeyIntent("book for four in Kochi", display.t)).toBeUndefined();
});
it("reads the active IST day without sending booking or chat context", () => {
  const reply = journeyAnswer("next", route, now, display);
  expect(reply.answer).toContain("Example");
  expect(reply.answer).toContain("search.demoBadge");
  expect(reply.temple).toBeNull();
  expect(reply.trip).toBeUndefined();
  expect(JSON.stringify(reply)).toContain("yatra.assistUnknown");
  expect(
    journeyAnswer("day", route, now, display)
      .sections.map((s) => s.title)
      .join(),
  ).toContain("Second");
  for (const q of journeyQuestions)
    expect(NaradReply.safeParse(journeyAnswer(q, route, now, display)).success).toBe(true);
});
it("lists only unfinished tasks and supports completed preparation", () => {
  const left = journeyAnswer("todo", route, now, display).sections[0]!.lines;
  expect(left).toContain("yatra.task.meet");
  expect(left).not.toContain("yatra.task.phone");
  expect(journeyAnswer("todo", { ...route, checked: preparation(route).list }, now, display).answer).toBe(
    "yatra.ready",
  );
});
it("handles missing plans, travel days and past schedules", () => {
  expect(journeyAnswer("next", null, now, display).answer).toBe("yatra.empty");
  expect(journeyAnswer("next", route, now + 86400000, display).answer).toBe("yatra.ended");
  expect(
    journeyAnswer("next", { at: now, days: [{ date: "2027-01-02", places: [] }] }, now, display).answer,
  ).toContain("journey.travel");
});
