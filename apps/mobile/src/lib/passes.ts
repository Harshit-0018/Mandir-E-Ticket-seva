import type { Booking, BookingPass } from "@mds/contracts";
import { api } from "./session";
import { store } from "./storage";

import { passKey as KEY, inPassSession, passSession } from "./pass-session";
/** A saved pass is kept until a day after its gate window closes. */
const KEEP_AFTER_MS = 86_400_000;

export interface SavedPass {
  booking: Booking;
  pass: BookingPass | null;
  savedAt: string;
}

type Saved = Record<string, SavedPass>;

async function all(): Promise<Saved> {
  const saved = (await store.getJson<Saved>(KEY)) ?? {};
  const now = Date.now();
  let changed = false;
  for (const [ref, s] of Object.entries(saved)) {
    const until = s.pass ? new Date(s.pass.validUntil).getTime() : new Date(s.booking.slot.endsAt).getTime();
    if (until + KEEP_AFTER_MS < now) {
      delete saved[ref];
      changed = true;
    }
  }
  if (changed) await store.setJson(KEY, saved);
  return saved;
}

/**
 * Saves a booking and its signed pass on the phone, so the QR code opens at the gate without a
 * network connection. The pass is the same signed token the website shows (ADR-031); it holds no names.
 */
export async function cachePass(ref: string): Promise<SavedPass | null> {
  const id = passSession();
  if (!id) return null;
  const [{ data: booking, response }, result] = await Promise.all([
    api.GET("/v1/bookings/{ref}", { params: { path: { ref } } }),
    api.GET("/v1/bookings/{ref}/pass", { params: { path: { ref } } }).catch(() => null),
  ]);
  return inPassSession<SavedPass | null>(id, null, async () => {
    if (!booking) {
      if ([401, 403, 404, 410].includes(response.status)) {
        await forget(ref);
        return null;
      }
      throw new Error("Booking refresh unavailable");
    }
    const pass = result?.data;
    if (
      booking.status === "CONFIRMED" &&
      (!result || result.response.status >= 500 || result.response.status === 429) &&
      (await all())[ref]?.pass
    )
      throw new Error("Pass refresh unavailable");
    const saved = await all();
    const entry: SavedPass = {
      booking,
      pass: booking.status === "CONFIRMED" ? (pass ?? null) : null,
      savedAt: new Date().toISOString(),
    };
    if (booking.status === "CONFIRMED") saved[ref] = entry;
    else delete saved[ref];
    await store.setJson(KEY, saved);
    return entry;
  });
}

export async function savedPass(ref: string): Promise<SavedPass | null> {
  return inPassSession<SavedPass | null>(passSession(), null, async () => (await all())[ref] ?? null);
}

/** Upcoming bookings saved on this phone, soonest first (shown when offline). */
export async function savedPasses(): Promise<SavedPass[]> {
  return inPassSession<SavedPass[]>(passSession(), [], async () =>
    Object.values(await all()).sort((a, b) => a.booking.slot.startsAt.localeCompare(b.booking.slot.startsAt)),
  );
}

export async function forgetPass(ref: string): Promise<void> {
  return inPassSession(passSession(), undefined, () => forget(ref));
}
async function forget(ref: string) {
  const saved = await all();
  delete saved[ref];
  await store.setJson(KEY, saved);
}
