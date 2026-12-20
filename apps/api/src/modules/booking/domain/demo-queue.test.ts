import { describe, it, expect } from "vitest";
import { board, status, deadline } from "./demo-queue.js";
const day = "2026-12-19",
  now = new Date(day + "T10:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60000);
const ticket = (number: number, pax: number) => ({
  id: "token" + number,
  userId: "user" + number,
  templeId: "demo",
  number,
  pax,
  day,
  joinedAt: ago(20),
  leftAt: null,
  servedAt: null,
  calledAt: null,
});
describe("virtual darshan queue", () => {
  it("ends a call at the booking cutoff even if ten minutes have not elapsed", () => {
    const row = { ...ticket(1, 2), calledAt: ago(1), slotEnd: now };
    expect(deadline(row)).toEqual(now);
    expect(status(row, now)).toBe("EXPIRED");
  });
  it("counts people, including the called family, and estimates only from recent demo completions", () => {
    const rows = [
      { ...ticket(1, 4), calledAt: ago(10), servedAt: ago(5) },
      { ...ticket(2, 3), calledAt: ago(2) },
      ticket(3, 5),
      ticket(4, 2),
    ];
    const view = board(rows, day, now, false, "user4");
    expect(view).toMatchObject({
      waiting: 2,
      people: 7,
      called: 2,
      calledPax: 3,
      next: 3,
      served: 4,
      meanWait: 10,
      mine: { state: "WAITING", ahead: 8, minutes: 30 },
    });
    expect(board(rows, day, now, true, "user4").mine?.minutes).toBeNull();
    expect(board(rows.slice(1), day, now, false, "user4").mine?.minutes).toBeNull();
    expect(board(rows, day, now, false).mine).toBeNull();
    expect(JSON.stringify(view)).not.toContain("token2");
  });
  it("does not advance late groups or count withdrawn ones", () => {
    const a = { ...ticket(1, 2), calledAt: ago(10) };
    expect(status(a, now)).toBe("EXPIRED");
    expect(
      board([a, { ...ticket(2, 4), leftAt: ago(1) }, ticket(3, 1)], day, now, false, "user3"),
    ).toMatchObject({ missed: 1, next: 3, called: null, mine: { ahead: 0, minutes: null } });
  });
  it("ends the grace period at the IST day boundary", () => {
    expect(deadline({ ...ticket(1, 2), calledAt: new Date(day + "T18:27:00Z") })?.toISOString()).toBe(
      day + "T18:29:59.999Z",
    );
  });
});
