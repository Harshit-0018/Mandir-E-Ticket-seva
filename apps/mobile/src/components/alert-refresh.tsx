import { useEffect } from "react";
import { AppState } from "react-native";
import { api, useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { useDiscovery } from "./discovery";
import {
  wantsCircle,
  syncCircle,
  clearFestivals,
  readPreferences,
  remindersOn,
  remindersSupported,
  syncFestivals,
  syncReminders,
  reminderRevision,
} from "@/lib/reminders";
import { linkedFestivals } from "@/lib/alert-plan";
import type { Locale } from "@mds/i18n";

export async function festivalFeed(locale: Locale, saved: string[]) {
  if (!saved.length) return [];
  const now = Date.now();
  const day = (n: number) => new Date(now + 19800000 + n * 86400000).toISOString().slice(0, 10);
  const { data } = await api.GET("/v1/catalog/festivals", {
    params: { query: { locale, from: day(0), to: day(90), limit: 200 } },
  });
  if (!data) throw Error("calendar");
  return linkedFestivals(data.items, saved, now);
}

// Refresh only from successful API responses. A failed fetch does not mean a visit was cancelled.
export function AlertRefresh() {
  const { session } = useSession(),
    { locale, t } = useI18n();
  const { ready, saved } = useDiscovery();
  useEffect(() => {
    if (!remindersSupported() || session.status !== "signed-in") return;
    let generation = 0;
    async function refresh() {
      const seq = ++generation,
        version = reminderRevision();
      if (!(await remindersOn()) || generation !== seq) return;
      if (await wantsCircle()) {
        const group = await api.GET("/v1/me/circle").catch(() => null);
        if (group?.data && seq === generation)
          await syncCircle(group.data.circle, t, version).catch(() => undefined);
      }
      const { data } = await api.GET("/v1/me/bookings", { params: { query: { when: "upcoming" } } });
      if (data && seq === generation) await syncReminders(data.items, t, { complete: true, version });
    }
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh().catch(() => undefined);
    });
    void refresh().catch(() => undefined);
    return () => {
      generation++;
      listener.remove();
    };
  }, [session, t]);

  useEffect(() => {
    if (!remindersSupported() || session.status !== "signed-in" || !ready) return;
    let seq = 0;
    async function update() {
      const current = ++seq;
      if (!saved.length) return clearFestivals();
      if (!(await remindersOn()) || !(await readPreferences()).festivals || current !== seq) return;
      const events = await festivalFeed(locale, saved);
      if (current === seq) await syncFestivals(events, t);
    }
    void update().catch(() => undefined);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void update().catch(() => undefined);
    });
    return () => {
      seq++;
      listener.remove();
    };
  }, [session, ready, saved, locale, t]);
  return null;
}
