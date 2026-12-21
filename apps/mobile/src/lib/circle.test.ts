import { describe, it, expect } from "vitest";
import { groupTrip, invitation, invitePrefix, visitAlert } from "./circle";
describe("Family circle", () => {
  const id = "12345678-1234-4321-8abc-123456789abc";
  it("accepts only an invitation or a bare code", () => {
    expect(invitation(invitePrefix + id)).toBe(id);
    expect(invitation(id)).toBe(id);
    expect(invitation("https://example.org/" + id)).toBe("");
    expect(invitation(invitePrefix + id + "&more=1")).toBe("");
  });
  const plan = { temples: ["pune"], date: "2027-01-10", to: "2027-01-12" };
  it("uses confirmed counts and optional rest, never private fields", () => {
    const member = { answer: "going", rest: true, alias: "private", signal: "safe" } as const;
    expect(groupTrip([member, { answer: "maybe", rest: false }], plan)).toEqual({
      family: true,
      party: 1,
      temples: ["pune"],
      from: plan.date,
      to: plan.to,
      pace: "relaxed",
      start: "06:00",
      end: "18:00",
    });
    expect(groupTrip([{ answer: "away", rest: true }], plan)).toBeUndefined();
  });
  it("does not count a declined rest request", () => {
    expect(
      groupTrip(
        [
          { answer: "going", rest: false },
          { answer: "away", rest: true },
        ],
        plan,
      )?.pace,
    ).toBe("calm");
  });
  it("never displays an expired call", () => {
    const visit = {
      name: "Demo",
      demo: true,
      pax: 1,
      queue: "CALLED",
      starts: new Date(0).toISOString(),
      ends: new Date(5000).toISOString(),
      deadline: new Date(3000).toISOString(),
      ahead: 0,
    } as const;
    expect(visitAlert(visit, 2000)).toBe("called");
    expect(visitAlert(visit, 3000)).toBeUndefined();
    expect(visitAlert({ ...visit, queue: "WAITING", starts: new Date(2000).toISOString() }, 1)).toBe("soon");
  });
});
