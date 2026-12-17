import type { TripPlanQuery, TripStop } from "@mds/contracts";
import { VISIT_HOURS } from "./route.js";

export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

const hhmm = (n: number) => [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");

export function preferences(q: TripPlanQuery) {
  if (!q.start && !q.end && !q.pace && !q.party) return null;
  const start = minutes(q.start ?? "06:00");
  const end = minutes(q.end ?? "18:00");
  const rest = q.pace === "relaxed" ? 30 : 0;
  return { start, end, rest, duration: VISIT_HOURS * 60, early: q.pace === "early", party: q.party ?? 1 };
}

// Reserve time for travel, breaks and later stops before ranking any hour.
export function visitWindow(
  pref: NonNullable<ReturnType<typeof preferences>>,
  cursor: number,
  travel: number,
  laterTravel: number,
  laterStops: number,
) {
  const earliest = cursor + travel;
  const limit = pref.end - laterTravel - laterStops * (pref.duration + pref.rest);
  return { earliest, latest: limit - pref.duration, travel, ...pref };
}
export type Window = ReturnType<typeof visitWindow>;

export function fits(window: Window, opening: TripStop["opening"], at: number) {
  return (
    at >= window.earliest &&
    at <= window.latest &&
    (!opening.length || opening.some((o) => minutes(o.opens) <= at && at < minutes(o.closes)))
  );
}

export function suggest(
  window: Window,
  opening: TripStop["opening"],
  calmer: TripStop["calmer"],
  slots: TripStop["booking"]["slots"],
) {
  const firstOpen = opening
    .map((o) => Math.max(minutes(o.opens), window.earliest))
    .filter((at) => fits(window, opening, at))
    .sort((a, b) => a - b)[0];
  const calm = calmer.hours.find((h) => fits(window, opening, h.hour * 60));
  const slot = slots[0];
  const at = slot
    ? minutes(slot.localStart)
    : window.early
      ? firstOpen
      : calm && opening.length
        ? calm.hour * 60
        : firstOpen;
  const basis: NonNullable<TripStop["visit"]>["basis"] =
    at === undefined
      ? opening.length || window.latest < window.earliest
        ? "NO_FIT"
        : "UNKNOWN"
      : slot
        ? "SLOT"
        : !window.early && calm
          ? "CROWD"
          : "OPENING";
  return {
    basis,
    arrive: at === undefined ? null : hhmm(at),
    depart: at === undefined || !window.travel ? null : hhmm(at - window.travel),
    leaveBy: at === undefined ? null : hhmm(at + window.duration),
  };
}
