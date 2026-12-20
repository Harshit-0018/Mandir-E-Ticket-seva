import type { DemoBoard } from "@mds/contracts";
interface Row {
  id: string;
  slotEnd?: Date;
  bookingId?: string | null;
  userId: string | null;
  day: string;
  number: number;
  pax: number;
  joinedAt: Date;
  calledAt: Date | null;
  servedAt: Date | null;
  leftAt: Date | null;
}
export const deadline = (r: Row) =>
  r.calledAt
    ? new Date(
        Math.min(
          r.slotEnd?.getTime() ?? Infinity,
          r.calledAt.getTime() + 600000,
          Date.parse(r.day + "T23:59:59.999+05:30"),
        ),
      )
    : null;
export function status(r: Row, now: Date) {
  if (r.servedAt) return "SERVED";
  if (r.leftAt) return "LEFT";
  if (!r.calledAt) return "WAITING";
  return deadline(r)! <= now ? "EXPIRED" : "CALLED";
}
// Ordered daily rows only. Estimates use completed groups in the last 15 minutes.
export function board(
  rows: Row[],
  day: string,
  now: Date,
  paused: boolean,
  userId?: string,
  bookingId?: string,
): DemoBoard {
  const active = rows.filter((r) => !r.leftAt && !r.servedAt && status(r, now) !== "EXPIRED");
  const waiting = active.filter((r) => !r.calledAt);
  const called = active.find((r) => r.calledAt);
  const served = rows.filter((r) => r.servedAt);
  const sum = (items: Row[]) => items.reduce((n, r) => n + r.pax, 0);
  const throughput = sum(served.filter((r) => now.getTime() - r.servedAt!.getTime() <= 900000));
  const own = userId
    ? rows.findLast((r) => r.userId === userId && (!bookingId || r.bookingId === bookingId))
    : undefined;
  const ahead = own ? sum(active.filter((r) => r.number < own.number)) : 0;
  const state = own ? status(own, now) : "LEFT";
  return {
    day,
    asOf: now.toISOString(),
    paused,
    ...(!userId
      ? {
          line: waiting.map(({ number, pax, joinedAt }) => ({
            number,
            pax,
            joinedAt: joinedAt.toISOString(),
          })),
        }
      : {}),
    waiting: waiting.length,
    people: sum(waiting),
    served: sum(served),
    groupsServed: served.length,
    missed: rows.filter(
      (r) => r.calledAt && !r.servedAt && deadline(r)! <= now && (!r.leftAt || r.leftAt >= deadline(r)!),
    ).length,
    meanWait: served.length
      ? Math.round(
          served.reduce((n, r) => n + r.calledAt!.getTime() - r.joinedAt.getTime(), 0) /
            served.length /
            60000,
        )
      : null,
    next: waiting[0]?.number ?? null,
    called: called?.number ?? null,
    calledPax: called?.pax ?? null,
    deadline: called ? deadline(called)!.toISOString() : null,
    mine:
      own && state !== "LEFT"
        ? {
            ticket: own.id,
            number: own.number,
            pax: own.pax,
            state,
            ahead,
            minutes:
              !paused && state === "WAITING" && ahead && throughput
                ? Math.ceil((ahead * 15) / throughput)
                : null,
            deadline: deadline(own)?.toISOString() ?? null,
          }
        : null,
  };
}
