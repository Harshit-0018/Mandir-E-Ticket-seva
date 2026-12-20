import type { Booking } from "@mds/contracts";
import { istDate } from "./format";

type Visit = Pick<Booking, "status" | "admitted" | "pax"> & {
  slot: Pick<Booking["slot"], "startsAt" | "endsAt" | "localDate">;
};

/** Day mode is a presentation choice. Only the gate can determine admission. */
export function dayPhase(b: Visit, now: number) {
  if (b.status !== "CONFIRMED" || b.admitted >= b.pax || b.slot.localDate !== istDate(0, now)) return null;
  const start = Date.parse(b.slot.startsAt),
    end = Date.parse(b.slot.endsAt);
  if (!(start < end && now < end)) return null;
  return now < start ? "before" : "during";
}
