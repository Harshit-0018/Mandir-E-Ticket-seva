// An in-memory teaching scenario only. No production booking IDs, passes or writes.
export const stages = ["booking", "queue", "gate", "report"] as const;
export type Stage = (typeof stages)[number];
export type Shift = {
  groups: number[];
  admitted: number;
  called: boolean;
  paused: boolean;
  lanes: number;
  repeats: number;
};
export const initialShift: Shift = {
  groups: [],
  admitted: 0,
  called: false,
  paused: false,
  lanes: 1,
  repeats: 0,
};
export const capacity = 12;
export function totals(s: Shift) {
  const booked = s.groups.reduce((a, b) => a + b, 0);
  const entered = s.groups.slice(0, s.admitted).reduce((a, b) => a + b, 0);
  const waiting = booked - entered;
  return { booked, entered, waiting, left: capacity - booked, minutes: Math.ceil(waiting / (2 * s.lanes)) };
}
export type Action =
  | { type: "book"; size: number }
  | { type: "call" | "pause" | "lanes" | "reset" }
  | { type: "scan"; index: number };
export function shift(s: Shift, a: Action): Shift {
  switch (a.type) {
    case "reset":
      return initialShift;
    case "pause":
      return { ...s, paused: !s.paused };
    case "lanes":
      return { ...s, lanes: s.lanes === 1 ? 2 : 1 };
    case "book":
      return s.paused || !Number.isInteger(a.size) || a.size < 1 || a.size > Math.min(6, totals(s).left)
        ? s
        : { ...s, groups: [...s.groups, a.size] };
    case "call":
      return s.called || s.admitted >= s.groups.length ? s : { ...s, called: true };
    case "scan":
      if (!Number.isInteger(a.index) || a.index < 0 || a.index >= s.groups.length) return s;
      if (a.index < s.admitted) return { ...s, repeats: s.repeats + 1 };
      return s.called && a.index === s.admitted ? { ...s, admitted: s.admitted + 1, called: false } : s;
  }
}
