import type { TempleSummary, TripPlan, TripStop, TripWarning } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Choices,
  Collapsible,
  Field,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  Small,
  Text,
} from "@/components/ui";
import { formatDate, formatTime, stateName } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, TOUCH, useColors } from "@/lib/theme";

const MAX = 5;
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const LENGTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

/** Trip planner (ADR-044): the same plan as the website — choose temples, a start day and a length. */
export default function TripScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const params = useLocalSearchParams<{
    temples?: string;
    from?: string;
    to?: string;
    party?: string;
    pace?: string;
    start?: string;
    end?: string;
  }>();
  const today = istToday();
  const [temples, setTemples] = useState<TempleSummary[] | null>(null);
  const [chosen, setChosen] = useState<string[]>(
    (params.temples ?? "")
      .split(",")
      .filter((s) => /^[a-z0-9-]+$/.test(s))
      .slice(0, MAX),
  );
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const startOptions = Array.from({ length: 14 }, (_, i) => addDays(today, i + 1));
  const [from, setFrom] = useState(params.from && params.from >= today ? params.from : startOptions[0]!);
  const requested = params.to ? Math.round((Date.parse(params.to) - Date.parse(from)) / 86400000) + 1 : 0;
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(LENGTHS.find((n) => n === requested) ?? 0);
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .GET("/v1/catalog/temples", { params: { query: { pageSize: 50, locale } } })
      .then(({ data }) => setTemples(data?.items ?? []))
      .catch(() => setTemples([]));
  }, [locale]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = temples ?? [];
    return s
      ? all.filter((x) => `${x.name} ${x.city} ${stateName(x.stateCode, locale)}`.toLowerCase().includes(s))
      : all;
  }, [q, temples, locale]);

  const run = async (slugs = chosen, start = from, len = length) => {
    if (!slugs.length) return setError(t("trip.needTemple"));
    setBusy(true);
    setError(null);
    try {
      const { data, response } = await api.GET("/v1/trips/plan", {
        params: {
          query: {
            temples: slugs.join(","),
            from: start,
            ...(params.party ? { party: Number(params.party) } : {}),
            ...(params.pace === "early" || params.pace === "calm" || params.pace === "relaxed"
              ? { pace: params.pace }
              : {}),
            ...(params.start ? { start: params.start } : {}),
            ...(params.end ? { end: params.end } : {}),
            ...(len ? { to: addDays(start, len - 1) } : {}),
            locale,
          },
        },
      });
      if (data) setPlan(data);
      else
        setError(
          t(response.status === 400 || response.status === 404 ? "trip.badDates" : "trip.unavailable"),
        );
    } catch {
      setError(t("trip.unavailable"));
    } finally {
      setBusy(false);
    }
  };

  // Opened from Narad ji or the website with a full plan: show it straight away (first open only).
  useEffect(() => {
    if (params.temples && params.from) void run();
  }, []);

  const toggle = (slug: string) =>
    setChosen((cur) =>
      cur.includes(slug) ? cur.filter((s) => s !== slug) : cur.length >= MAX ? cur : [...cur, slug],
    );
  const day = (iso: string) =>
    new Intl.DateTimeFormat(
      locale === "hi" ? "hi-IN" : locale === "ta" ? "ta-IN" : locale === "te" ? "te-IN" : "en-IN",
      {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      },
    ).format(new Date(`${iso}T00:00:00Z`));

  return (
    <Screen>
      <Hero title={t("trip.title")} subtitle={t("trip.subtitle")} />

      {plan && <PlanView plan={plan} />}
      {error && <Notice tone="error">{error}</Notice>}
      {plan ? (
        <Collapsible title={t("trip.change")}>
          <View style={{ gap: space.md }}>
            <Card>
              <Heading level={2}>{t("trip.pickTemples")}</Heading>
              <Small accessibilityLiveRegion="polite">
                {chosen.length >= MAX ? t("trip.maxReached") : t("trip.selected", { count: chosen.length })}
              </Small>
              {chosen.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
                  {chosen.map((slug, i) => (
                    <Pressable
                      key={slug}
                      accessibilityRole="button"
                      accessibilityHint={t("common.close")}
                      onPress={() => toggle(slug)}
                      style={{
                        backgroundColor: c.primary,
                        borderRadius: radius.lg,
                        paddingHorizontal: 12,
                        minHeight: 40,
                        justifyContent: "center",
                      }}
                    >
                      <Text style={{ color: c.onPrimary, fontWeight: "600" }}>
                        {i + 1}. {temples?.find((x) => x.slug === slug)?.name ?? slug} ×
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Field
                label={t("trip.filter")}
                placeholder={t("trip.filterHint")}
                value={q}
                onChangeText={setQ}
              />
              {!temples ? (
                <Loading label={t("common.loading")} />
              ) : (
                <View style={{ gap: 2 }}>
                  <View style={{ gap: 2 }}>
                    {(q || showAll ? shown : shown.slice(0, 8)).map((x) => {
                      const on = chosen.includes(x.slug);
                      const off = !on && chosen.length >= MAX;
                      return (
                        <Pressable
                          key={x.slug}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on, disabled: off }}
                          disabled={off}
                          onPress={() => toggle(x.slug)}
                          style={{
                            minHeight: TOUCH,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: space.sm,
                            paddingVertical: 6,
                            paddingHorizontal: space.sm,
                            borderRadius: radius.md,
                            backgroundColor: on ? c.accentSoft : "transparent",
                            opacity: off ? 0.5 : 1,
                          }}
                        >
                          <Text style={{ fontSize: 20, color: on ? c.primary : c.textMuted }}>
                            {on ? "☑" : "☐"}
                          </Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontWeight: "600", fontSize: 16 }}>{x.name}</Text>
                            <Small>
                              {x.city}, {stateName(x.stateCode, locale)}
                            </Small>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
              {temples && shown.length === 0 && <Small>{t("trip.noMatch", { q })}</Small>}
              {temples && !q && !showAll && shown.length > 8 && (
                <Button
                  kind="secondary"
                  label={t("trip.showAll", { count: shown.length })}
                  onPress={() => setShowAll(true)}
                />
              )}
            </Card>

            <Card>
              <Choices
                label={t("trip.from")}
                options={startOptions}
                value={from}
                onChange={setFrom}
                render={day}
              />
              <Choices
                label={t("trip.to")}
                options={LENGTHS}
                value={length}
                onChange={setLength}
                render={(n) => (n === 0 ? t("trip.lengthAuto") : t("trip.lengthDays", { n }))}
              />
              <Small>{t("trip.toHint")}</Small>
              <Button label={t("trip.submit")} busy={busy} onPress={() => void run()} />
            </Card>
          </View>
        </Collapsible>
      ) : (
        <>
          <Card>
            <Heading level={2}>{t("trip.pickTemples")}</Heading>
            <Small accessibilityLiveRegion="polite">
              {chosen.length >= MAX ? t("trip.maxReached") : t("trip.selected", { count: chosen.length })}
            </Small>
            {chosen.length > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
                {chosen.map((slug, i) => (
                  <Pressable
                    key={slug}
                    accessibilityRole="button"
                    accessibilityHint={t("common.close")}
                    onPress={() => toggle(slug)}
                    style={{
                      backgroundColor: c.primary,
                      borderRadius: radius.lg,
                      paddingHorizontal: 12,
                      minHeight: 40,
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ color: c.onPrimary, fontWeight: "600" }}>
                      {i + 1}. {temples?.find((x) => x.slug === slug)?.name ?? slug} ×
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Field
              label={t("trip.filter")}
              placeholder={t("trip.filterHint")}
              value={q}
              onChangeText={setQ}
            />
            {!temples ? (
              <Loading label={t("common.loading")} />
            ) : (
              <View style={{ gap: 2 }}>
                <View style={{ gap: 2 }}>
                  {(q || showAll ? shown : shown.slice(0, 8)).map((x) => {
                    const on = chosen.includes(x.slug);
                    const off = !on && chosen.length >= MAX;
                    return (
                      <Pressable
                        key={x.slug}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: off }}
                        disabled={off}
                        onPress={() => toggle(x.slug)}
                        style={{
                          minHeight: TOUCH,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: space.sm,
                          paddingVertical: 6,
                          paddingHorizontal: space.sm,
                          borderRadius: radius.md,
                          backgroundColor: on ? c.accentSoft : "transparent",
                          opacity: off ? 0.5 : 1,
                        }}
                      >
                        <Text style={{ fontSize: 20, color: on ? c.primary : c.textMuted }}>
                          {on ? "☑" : "☐"}
                        </Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontWeight: "600", fontSize: 16 }}>{x.name}</Text>
                          <Small>
                            {x.city}, {stateName(x.stateCode, locale)}
                          </Small>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
            {temples && shown.length === 0 && <Small>{t("trip.noMatch", { q })}</Small>}
            {temples && !q && !showAll && shown.length > 8 && (
              <Button
                kind="secondary"
                label={t("trip.showAll", { count: shown.length })}
                onPress={() => setShowAll(true)}
              />
            )}
          </Card>

          <Card>
            <Choices
              label={t("trip.from")}
              options={startOptions}
              value={from}
              onChange={setFrom}
              render={day}
            />
            <Choices
              label={t("trip.to")}
              options={LENGTHS}
              value={length}
              onChange={setLength}
              render={(n) => (n === 0 ? t("trip.lengthAuto") : t("trip.lengthDays", { n }))}
            />
            <Small>{t("trip.toHint")}</Small>
            <Button label={t("trip.submit")} busy={busy} onPress={() => void run()} />
          </Card>
        </>
      )}
    </Screen>
  );
}

function PlanView({ plan }: { plan: TripPlan }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const names = new Map(
    plan.days.flatMap((d) => d.stops.map((s) => [s.temple.slug, s.temple.name] as const)),
  );
  const warnings = plan.warnings.filter(
    (w, i, all) =>
      all.findIndex((x) => x.code === w.code && x.temple === w.temple && x.date === w.date) === i,
  );
  return (
    <View style={{ gap: space.md }} testID="trip-plan">
      <Card style={{ backgroundColor: c.primary }}>
        <Text style={{ color: c.onPrimary, fontWeight: "700", fontSize: 18 }}>
          {plan.days.length === 1
            ? t("trip.summaryOne", { from: formatDate(plan.from, locale) })
            : t("trip.summary", {
                days: plan.days.length,
                from: formatDate(plan.from, locale),
                to: formatDate(plan.to, locale),
              })}
        </Text>
        {plan.totalKmApprox > 0 && (
          <Text style={{ color: c.onPrimary }}>{t("trip.summaryKm", { km: plan.totalKmApprox })}</Text>
        )}
        {plan.spareDays > 0 && (
          <Text style={{ color: c.onPrimary }}>{t("trip.spare", { count: plan.spareDays })}</Text>
        )}
      </Card>
      {warnings.map((w, i) => (
        <Notice key={i} tone={w.code === "BUSY_FESTIVAL" || w.code === "NOT_ENOUGH_DAYS" ? "error" : "info"}>
          {warningText(w, t, names, locale)}
        </Notice>
      ))}
      {plan.days.map((d, i) => (
        <Card key={d.date}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
            <Heading level={2}>{t("trip.day", { n: i + 1 })}</Heading>
            <Body muted>{formatDate(d.date, locale)}</Body>
            {d.beyondRequested && <Badge label={t("trip.extraDay")} tone="danger" />}
          </View>
          {d.travel && (
            <Body>
              {t("trip.travelDay")}:{" "}
              {t("trip.travelDayText", {
                from: d.travel.fromName,
                to: d.stops[0]?.temple.name ?? plan.days[i + 1]?.stops[0]?.temple.name ?? "",
                km: d.travel.roadKmApprox,
                hours: d.travel.hoursApprox,
              })}
            </Body>
          )}
          {d.stops.map((s) => (
            <StopView key={s.temple.slug} s={s} />
          ))}
        </Card>
      ))}
      <Small>{t("trip.estimateNote")}</Small>
    </View>
  );
}

function StopView({ s }: { s: TripStop }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const hour = (h: number) => formatTime(`${String(h).padStart(2, "0")}:00`);
  return (
    <View
      style={{
        gap: 6,
        borderLeftWidth: 4,
        borderLeftColor: c.accent,
        paddingLeft: space.md,
        marginTop: space.sm,
      }}
    >
      {s.travel && (
        <Small>
          ↓{" "}
          {s.travel.km < 3
            ? t("trip.legLocal", { from: s.travel.fromName })
            : t("trip.leg", {
                from: s.travel.fromName,
                km: s.travel.roadKmApprox,
                hours: s.travel.hoursApprox,
              })}
        </Small>
      )}
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug: s.temple.slug } })}
      >
        <Text style={{ fontWeight: "700", fontSize: 18, color: c.primary }}>{s.temple.name}</Text>
      </Pressable>
      <Small>
        {s.temple.city}, {stateName(s.temple.stateCode, locale)}
      </Small>
      {s.visit?.arrive && (
        <Body>
          {t("trip.smart.arrival")} · {formatTime(s.visit.arrive)} IST
        </Body>
      )}
      {s.visit?.basis === "NO_FIT" && <Body>{t("trip.smart.noFit")}</Body>}
      <Body>
        <Text style={{ fontWeight: "600" }}>{t("trip.open")}: </Text>
        {s.opening.length
          ? s.opening.map((o) => `${formatTime(o.opens)}–${formatTime(o.closes)} (${o.label})`).join(", ")
          : t("trip.timingsUnknown")}
      </Body>
      <Body>
        <Text style={{ fontWeight: "600" }}>{t("trip.calmer")}: </Text>
        {s.calmer.hours.length
          ? s.calmer.hours
              .map(
                (h) =>
                  `${hour(h.hour)} (${h.lo === h.hi ? t("trip.waitOne", { n: h.lo }) : t("trip.wait", { lo: h.lo, hi: h.hi })})`,
              )
              .join(", ")
          : t("trip.noCrowd")}
      </Body>
      {s.calmer.hours.length > 0 && (
        <Small>
          {t(s.calmer.basis === "FORECAST" ? "trip.calmerForecast" : "trip.calmerPattern")}
          {s.calmer.dataClass === "SIMULATED" ? ` · ${t("trip.simulated")}` : ""}
        </Small>
      )}
      {s.festivals
        .filter((f) => f.busy || f.atTemple)
        .map((f) => (
          <Notice key={f.key} tone="error">
            {t("trip.festival", { name: f.name })}
          </Notice>
        ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        {(s.booking.mode === "NATIVE" || s.booking.mode === "DEMO") &&
          (s.booking.slots.length ? (
            s.booking.slots.map((x) => (
              <Button
                key={x.slotId}
                label={t("trip.bookHere", { time: formatTime(x.localStart) })}
                onPress={() => router.push({ pathname: "/book", params: { slot: x.slotId } })}
              />
            ))
          ) : (
            <Small>{t("trip.bookNoSlots")}</Small>
          ))}
        {s.booking.mode === "EXTERNAL_OFFICIAL" && s.booking.officialUrl && (
          <Button
            label={`${t("trip.bookOfficial")} ↗`}
            onPress={() => void Linking.openURL(s.booking.officialUrl!)}
          />
        )}
        {s.booking.mode === "INFO_ONLY" && <Small>{t("trip.infoOnly")}</Small>}
        <Button
          kind="secondary"
          label={t("trip.bestTime")}
          onPress={() => router.push({ pathname: "/best-time/[slug]", params: { slug: s.temple.slug } })}
        />
      </View>
    </View>
  );
}

function warningText(
  w: TripWarning,
  t: (k: MessageKey, p?: Record<string, string | number>) => string,
  names: Map<string, string>,
  locale: string,
): string {
  const temple = w.temple ? (names.get(w.temple) ?? w.temple) : "";
  const date = w.date ? formatDate(w.date, locale as "en") : "";
  switch (w.code) {
    case "NOT_ENOUGH_DAYS":
      return t("trip.warnNotEnough", { days: w.detail ?? "" });
    case "CLOSED_MOVED":
      return t("trip.warnClosed", { temple, date });
    case "BUSY_FESTIVAL":
      return t("trip.warnFestival", { temple, date, festival: w.detail ?? "" });
    case "LONG_JOURNEY":
      return t("trip.warnLong", { date });
    case "DEMO_TEMPLE":
      return t("trip.warnDemo", { temple });
  }
}
