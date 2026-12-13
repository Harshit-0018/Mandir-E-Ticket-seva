import type { Festival } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  Badge,
  Body,
  Card,
  DateBlock,
  Heading,
  Loading,
  Notice,
  Screen,
  SegmentTabs,
  Small,
  Text,
} from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { cardShadow, radius, space, TOUCH, useColors } from "@/lib/theme";

const YEARS = [2026, 2027, 2028] as const;
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Festival calendar 2026–2028 (same data and labels as the website). */
export default function FestivalsScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const today = istToday();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState<number>(
    (YEARS as readonly number[]).includes(thisYear) ? thisYear : YEARS[0],
  );
  const [items, setItems] = useState<Festival[] | null>(null);
  const [month, setMonth] = useState<number>(Number(today.slice(5, 7)));
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    setItems(null);
    try {
      const { data } = await api.GET("/v1/catalog/festivals", {
        params: { query: { from: `${year}-01-01`, to: `${year}-12-31`, locale, limit: 200 } },
      });
      if (data) setItems(data.items);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [year, locale]);
  useEffect(() => void load(), [load]);

  const when = (f: Festival) => {
    const start = days(today, f.startsOn);
    if (days(today, f.endsOn) < 0) return { text: t("festivals.past"), past: true };
    if (start <= 0 && f.startsOn !== f.endsOn) return { text: t("festivals.ongoing"), past: false };
    if (start === 0) return { text: t("festivals.today"), past: false };
    if (start === 1) return { text: t("festivals.tomorrow"), past: false };
    return { text: t("festivals.inDays", { days: start }), past: false };
  };

  const FestivalDetail = ({ f }: { f: Festival }) => {
    const w = when(f);
    return (
      <Card>
        <Heading level={2}>{f.name}</Heading>
        {f.altName && <Small>{f.altName}</Small>}
        <Body style={{ fontWeight: "600" }}>
          {f.startsOn === f.endsOn
            ? formatDate(f.startsOn, locale)
            : t("festivals.range", {
                from: formatDate(f.startsOn, locale),
                to: formatDate(f.endsOn, locale),
              })}
        </Body>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <Badge label={w.text} tone={w.past ? "neutral" : "info"} />
          {f.busy && !w.past && <Badge label={t("festivals.busy")} tone="warning" />}
          <Badge
            label={t(`festivals.basis.${f.dateBasis}` as MessageKey)}
            tone={f.dateBasis === "EXPECTED" ? "warning" : "neutral"}
          />
        </View>
        <Body muted>{f.description}</Body>
        {f.temples.map((tl) => (
          <Pressable
            key={tl.slug}
            accessibilityRole="link"
            onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug: tl.slug } })}
            style={{ minHeight: TOUCH, justifyContent: "center" }}
          >
            <Text style={{ color: c.primary, fontWeight: "600", fontSize: 16 }}>{tl.name}</Text>
            <Small>{tl.note}</Small>
          </Pressable>
        ))}
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(f.source.url)}>
          <Small>
            {t("festivals.source", { title: f.source.title })} ·{" "}
            {t("festivals.checked", { date: formatDate(f.verifiedAt, locale) })}
          </Small>
        </Pressable>
      </Card>
    );
  };

  const intlTag = locale === "hi" ? "hi-IN" : locale === "ta" ? "ta-IN" : locale === "te" ? "te-IN" : "en-IN";
  const monthFmt = new Intl.DateTimeFormat(intlTag, { month: "short", timeZone: "UTC" });
  const dayFmt = new Intl.DateTimeFormat(intlTag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const weekdayFmt = new Intl.DateTimeFormat(intlTag, { weekday: "narrow", timeZone: "UTC" });
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayFmt.format(new Date(Date.UTC(2026, 0, 4 + i))));
  const mm = String(month).padStart(2, "0");
  const monthStart = `${year}-${mm}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = `${year}-${mm}-${String(daysInMonth).padStart(2, "0")}`;
  const monthTitle = new Intl.DateTimeFormat(intlTag, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${monthStart}T00:00:00Z`));
  const inMonth = (items ?? []).filter((f) => f.startsOn <= monthEnd && f.endsOn >= monthStart);
  const selected = inMonth.find((f) => f.id === picked) ?? null;
  const lead = new Date(`${monthStart}T00:00:00Z`).getUTCDay();
  const cells: (number | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  return (
    <Screen testID="festivals-screen" onRefresh={() => void load()}>
      <Heading>{t("festivals.title")}</Heading>
      <Body muted>{t("festivals.subtitle")}</Body>
      <View
        style={{ flexDirection: "row", gap: space.sm }}
        accessibilityRole="tablist"
        accessibilityLabel={t("festivals.yearTabs")}
      >
        {YEARS.map((y) => (
          <Pressable
            key={y}
            accessibilityRole="tab"
            accessibilityState={{ selected: y === year }}
            onPress={() => {
              setYear(y);
              setMonth(y === thisYear ? Number(today.slice(5, 7)) : 1);
              setPicked(null);
            }}
            style={{
              flex: 1,
              minHeight: TOUCH,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: y === year ? c.primary : c.border,
              backgroundColor: y === year ? c.primary : c.surface,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "700", color: y === year ? c.onPrimary : c.text }}>
              {y}
            </Text>
          </Pressable>
        ))}
      </View>
      {error && <Notice tone="error">{t("festivals.unavailable")}</Notice>}
      {!items && !error && <Loading label={t("common.loading")} />}
      {items && (
        <>
          <SegmentTabs
            label={t("festivals.monthTabs")}
            items={Array.from({ length: 12 }, (_, i) => {
              const n = items.filter((f) => Number(f.startsOn.slice(5, 7)) === i + 1).length;
              return {
                key: i + 1,
                label: monthFmt.format(new Date(Date.UTC(year, i, 1))),
                hint:
                  n === 1 ? t("festivals.monthCountOne") : n ? t("festivals.monthCount", { count: n }) : "–",
              };
            })}
            value={month}
            onChange={(m) => {
              setMonth(m);
              setPicked(null);
            }}
          />
          <Card style={{ padding: space.md }}>
            <Heading level={2} style={{ textAlign: "center" }}>
              {monthTitle}
            </Heading>
            <View style={{ flexDirection: "row" }}>
              {weekdays.map((d) => (
                <Text
                  key={d}
                  style={{
                    flex: 1,
                    textAlign: "center",
                    fontSize: 12,
                    fontWeight: "700",
                    color: c.textMuted,
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>
            {weeks.map((week, w) => (
              <View key={w} style={{ flexDirection: "row", gap: 3 }}>
                {week.map((day, i) => {
                  if (!day) return <View key={i} style={{ flex: 1, aspectRatio: 0.85 }} />;
                  const iso = `${year}-${mm}-${String(day).padStart(2, "0")}`;
                  const fests = inMonth.filter((f) => f.startsOn <= iso && f.endsOn >= iso);
                  const isToday = iso === today;
                  const on = fests.some((f) => f.id === picked);
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole={fests.length ? "button" : undefined}
                      accessibilityLabel={`${dayFmt.format(new Date(`${iso}T00:00:00Z`))}${
                        fests.length ? `: ${fests.map((f) => f.name).join(", ")}` : ""
                      }`}
                      disabled={!fests.length}
                      onPress={() => setPicked(fests[0]!.id)}
                      style={{
                        flex: 1,
                        aspectRatio: 0.85,
                        borderRadius: radius.sm,
                        padding: 3,
                        // Quiet grid: only festival days are tinted; today gets a maroon outline.
                        backgroundColor: on ? c.primary : fests.length ? c.accentSoft : "transparent",
                        borderWidth: isToday ? 1.5 : 0,
                        borderColor: c.primary,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "700", color: on ? c.onPrimary : c.text }}>
                        {day}
                      </Text>
                      {fests.length > 0 && (
                        <Text
                          numberOfLines={2}
                          style={{
                            fontSize: 9,
                            lineHeight: 11,
                            fontWeight: "600",
                            color: on ? c.onPrimary : c.primary,
                          }}
                        >
                          {fests[0]!.name}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Card>
          <Small>{t("festivals.calcNote")}</Small>
          {selected ? (
            <>
              <FestivalDetail f={selected} />
              <Pressable
                accessibilityRole="button"
                onPress={() => setPicked(null)}
                style={{ minHeight: TOUCH, justifyContent: "center" }}
              >
                <Text style={{ color: c.primary, fontWeight: "700" }}>← {t("festivals.backToMonth")}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Heading level={2}>{t("festivals.monthList")}</Heading>
              {inMonth.length === 0 && <Body muted>{t("festivals.empty")}</Body>}
              {inMonth.map((f) => (
                <Pressable
                  key={f.id}
                  accessibilityRole="button"
                  onPress={() => setPicked(f.id)}
                  style={[
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: space.md,
                      backgroundColor: c.surface,
                      borderRadius: radius.lg,
                      padding: space.sm,
                    },
                    cardShadow,
                  ]}
                >
                  <DateBlock localDate={f.startsOn} locale={locale} />
                  <View style={{ flex: 1 }}>
                    <Heading level={3}>{f.name}</Heading>
                    {f.altName ? <Small>{f.altName}</Small> : null}
                    <Small>{when(f).text}</Small>
                  </View>
                  <Text style={{ color: c.primary, fontSize: 22 }}>›</Text>
                </Pressable>
              ))}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
