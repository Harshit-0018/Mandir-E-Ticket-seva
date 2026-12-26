import {
  yatraDay,
  preparation,
  toggleTask,
  stopNotes,
  itineraryFocus,
  type YatraRoute,
  type PrepTask,
} from "@mds/contracts";
import { useFocusEffect, router } from "expo-router";
import { useVisitTime } from "@/lib/use-visit-time";
import { useCallback, useState, useEffect } from "react";
import { View, Pressable } from "react-native";
import type { Locale } from "@mds/i18n";
import type { TempleSummary, TripPlan } from "@mds/contracts";
import { store } from "@/lib/storage";
import { routeCopy, summary, validRoute, validSummary } from "@/lib/journey";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { space, useColors } from "@/lib/theme";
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
  const [copy, setCopy] = useState<YatraRoute | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setBusy(true);
      setError(false);
      void store
        .getJson<YatraRoute>(routeKey, { strict: true })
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
      const next: YatraRoute | null = value ? routeCopy(value, Date.now()) : null;
      if (next && copy?.checked && JSON.stringify(copy.days) === JSON.stringify(next.days))
        next.checked = copy.checked;
      if (next) await store.setJson(routeKey, next);
      else await store.remove(routeKey);
      setCopy(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function check(task: PrepTask) {
    if (!copy || busy) return;
    setBusy(true);
    setError(false);
    try {
      const next = toggleTask(copy, task);
      await store.setJson(routeKey, next);
      setCopy(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const focus = copy ? itineraryFocus(copy, now) : null;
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
          {dashboard && !focus && <Small>{t("yatra.ended")}</Small>}
          {copy.days.map((day) => (
            <View key={day.date} style={{ gap: space.xs }}>
              <Small>{t(yatraDay(day.date, now))}</Small>
              <Heading level={3}>{formatDate(day.date, locale)}</Heading>
              {day.extra && <Body>{t("yatra.extra")}</Body>}
              {dashboard && focus?.day === day && !focus.place && <Body>{t("yatra.focus")}</Body>}
              {!day.places.length && <Small>{t("journey.travel")}</Small>}
              {day.places.map((p, i) => (
                <View key={i} style={{ gap: space.xs }}>
                  {dashboard && focus?.place === p && <Heading level={3}>{t("yatra.focus")}</Heading>}
                  {p.depart && (
                    <Small>{t("trip.smart.depart", { time: formatTime(p.depart) + " IST" })}</Small>
                  )}
                  <Body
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
                    {p.arrival ? t("trip.smart.arrival") + " · " + formatTime(p.arrival) + " IST · " : ""}
                    {p.name} · {p.city}
                    {p.demo ? " · " + t("search.demoBadge") : ""}
                  </Body>
                  {p.until && <Small>{t("trip.smart.until", { time: formatTime(p.until) + " IST" })}</Small>}
                  {stopNotes(p).map((k) => (
                    <Body key={k}>{t(k)}</Body>
                  ))}
                </View>
              ))}
            </View>
          ))}
          {dashboard && <Checklist route={copy} busy={busy} onCheck={(task) => void check(task)} />}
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

function Checklist({
  route,
  busy,
  onCheck,
}: {
  route: YatraRoute;
  busy: boolean;
  onCheck: (task: PrepTask) => void;
}) {
  const { t } = useI18n(),
    c = useColors();
  const { list, selected } = preparation(route);
  return (
    <View style={{ gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderColor: c.border }}>
      <Heading level={2}>{t("yatra.prepare")}</Heading>
      <Body accessibilityLiveRegion="polite">
        {t("yatra.progress", { done: selected.length, total: list.length })}
      </Body>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {list.map((task, i) => (
          <View
            key={task}
            style={{
              height: 6,
              borderRadius: 3,
              flex: 1,
              backgroundColor: i < selected.length ? c.primary : c.border,
            }}
          />
        ))}
      </View>
      {list.map((task) => {
        const checked = selected.includes(task),
          label = t(`yatra.task.${task}`);
        return (
          <Pressable
            key={task}
            disabled={busy}
            accessibilityLabel={label}
            accessibilityRole="checkbox"
            accessibilityState={{ checked, disabled: busy }}
            onPress={() => onCheck(task)}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
              borderBottomWidth: 1,
              borderColor: c.border,
              paddingVertical: space.sm,
            }}
          >
            <View
              style={{
                height: 24,
                width: 24,
                borderWidth: 1,
                borderColor: c.primary,
                borderRadius: 6,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {checked && <Body>✓</Body>}
            </View>
            <Body muted={checked} style={{ flex: 1, textDecorationLine: checked ? "line-through" : "none" }}>
              {label}
            </Body>
          </Pressable>
        );
      })}
    </View>
  );
}
