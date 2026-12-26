import { yatraDay } from "@mds/contracts";
import { useFocusEffect, router } from "expo-router";
import { useVisitTime } from "@/lib/use-visit-time";
import { useCallback, useState, useEffect } from "react";
import { View } from "react-native";
import type { Locale } from "@mds/i18n";
import type { TempleSummary, TripPlan } from "@mds/contracts";
import { store } from "@/lib/storage";
import { routeCopy, summary, validRoute, validSummary } from "@/lib/journey";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { space } from "@/lib/theme";
import { Skeleton, Card, Heading, Button, Small, Notice, Body } from "./ui";
type Place = ReturnType<typeof summary> & { at: number };
type Library = { places: Place[] };
const routeKey = "mds.route.v1";
const key = (locale: Locale) => "mds.library.v1." + locale;
// Only public summaries. No availability, crowd data, account identifiers or booking links.
let pending = Promise.resolve();
export function saveLibrary(
  locale: Locale,
  items: TempleSummary[],
  saved: string[],
  complete: boolean,
  at: number,
) {
  // Serialise rapid edits so removing a favourite wins over an earlier save.
  pending = pending
    .catch(() => undefined)
    .then(async () => {
      const old = complete ? null : await store.getJson<Library>(key(locale));
      const places = new Map<string, Place>();
      const pins = new Set(saved);
      if (Array.isArray(old?.places))
        for (const p of old.places) if (validSummary(p) && pins.has(p.slug)) places.set(p.slug, p);
      for (const p of items) if (pins.has(p.slug)) places.set(p.slug, { ...summary(p), at });
      await store.setJson(key(locale), { places: [...places.values()] });
    });
  return pending;
}
function Stamp({ at }: { at: number }) {
  const { locale, t } = useI18n();
  return <Small>{t("journey.copy", { time: formatDateTime(new Date(at).toISOString(), locale) })}</Small>;
}
export function OfflineTemples({ saved }: { saved: string[] }) {
  const { locale, t } = useI18n();
  const [copy, setCopy] = useState<Library | null>(null);
  useEffect(() => {
    let active = true;
    setCopy(null);
    void store.getJson<Library>(key(locale)).then((data) => {
      if (active && data && Array.isArray(data.places)) setCopy(data);
    });
    return () => {
      active = false;
    };
  }, [locale]);
  if (!copy) return null;
  const places = copy.places.filter(
    (p) => validSummary(p) && Number.isFinite(new Date(p.at).getTime()) && saved.includes(p.slug),
  );
  if (!places.length) return null;
  return (
    <View testID="offline-temples" style={{ gap: space.md }}>
      <Heading level={2}>{t("discover.saved")}</Heading>
      {places.map((p) => (
        <Card key={p.slug}>
          <Heading level={3}>{p.name}</Heading>
          <Small>
            {p.city}
            {p.demo ? " · " + t("search.demoBadge") : ""}
          </Small>
          <Body>{p.description}</Body>
          <Stamp at={p.at} />
        </Card>
      ))}
    </View>
  );
}
export function SavedRoute({ plan, dashboard = false }: { plan: TripPlan | null; dashboard?: boolean }) {
  const now = useVisitTime();
  const { locale, t } = useI18n();
  const [copy, setCopy] = useState<ReturnType<typeof routeCopy> | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setBusy(true);
      setError(false);
      void store
        .getJson<ReturnType<typeof routeCopy>>(routeKey, { strict: true })
        .then((value) => {
          if (active) {
            const route = validRoute(value);
            setCopy(route);
            if (value && !route) setError(true);
          }
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
      return () => {
        active = false;
      };
    }, []),
  );
  async function save(value: TripPlan | null) {
    setBusy(true);
    setError(false);
    try {
      const next = value ? routeCopy(value, Date.now()) : null;
      if (next) await store.setJson(routeKey, next);
      else await store.remove(routeKey);
      setCopy(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!dashboard && !plan && !copy && !error) return null;
  return (
    <Card>
      <Heading level={2}>{t("journey.route")}</Heading>
      <Small>{t("yatra.note")}</Small>
      {dashboard &&
        !copy &&
        !error &&
        (busy ? <Skeleton label={t("bookings.loading")} /> : <Body>{t("yatra.empty")}</Body>)}
      {copy && (
        <>
          <Stamp at={copy.at} />
          {copy.days.map((day) => (
            <View key={day.date} style={{ gap: space.xs }}>
              <Small>{t(yatraDay(day.date, now))}</Small>
              <Heading level={3}>{formatDate(day.date, locale)}</Heading>
              {!day.places.length && <Small>{t("journey.travel")}</Small>}
              {day.places.map((p, i) => (
                <Body
                  key={i}
                  accessibilityRole={dashboard && p.slug ? "link" : undefined}
                  style={
                    dashboard && p.slug
                      ? { minHeight: 48, paddingVertical: 12, textDecorationLine: "underline" }
                      : undefined
                  }
                  onPress={
                    dashboard && p.slug
                      ? () => router.push({ pathname: "/temples/[slug]", params: { slug: p.slug! } })
                      : undefined
                  }
                >
                  {p.arrival ? formatTime(p.arrival) + " IST · " : ""}
                  {p.name} · {p.city}
                  {p.demo ? " · " + t("search.demoBadge") : ""}
                </Body>
              ))}
            </View>
          ))}
        </>
      )}
      {error && <Notice tone="error">{t("journey.failed")}</Notice>}
      {plan && (
        <Button
          disabled={busy}
          label={t(copy ? "yatra.replace" : "journey.save")}
          onPress={() => void save(plan)}
        />
      )}
      {copy && (
        <Button
          disabled={busy}
          kind="secondary"
          label={t("journey.remove")}
          onPress={() => void save(null)}
        />
      )}
    </Card>
  );
}
