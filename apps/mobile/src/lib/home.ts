import type { Booking } from "@mds/contracts";

/** Pick the earliest active or future booking in schedule order, irrespective of API order. */
export function nextVisit<
  T extends Pick<Booking, "status" | "admitted" | "pax"> & {
    slot: Pick<Booking["slot"], "startsAt" | "endsAt">;
  },
>(items: readonly T[], now: number) {
  return (
    items
      .filter((b) => b.status === "CONFIRMED" && b.admitted < b.pax && Date.parse(b.slot.endsAt) > now)
      .sort((a, b) => Date.parse(a.slot.startsAt) - Date.parse(b.slot.startsAt))[0] ?? null
  );
}

export const HOME_BATCH = 6;
