import type { CrowdOutlook, OutlookDay, OutlookLevel } from "@mds/contracts";
import type { MessageKey, Translator } from "@mds/i18n";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Body, Card, Heading, Small, Text } from "@/components/ui";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { store } from "@/lib/storage";
import { radius, space, useColors } from "@/lib/theme";

/**
 * Crowd forecast on the phone (ADR-051): the same outlook as the website, laid out for a devotee standing
 * outside the temple: level, waiting time and what to do first; then the best time and the next few hours.
 * The last outlook is kept on the phone and shown with its time when there is no connection.
 */

export const LEVEL_SHAPE: Record<OutlookLevel, string> = {
  LOW: "●",
  MODERATE: "▲",
  HIGH: "◆",
  VERY_HIGH: "■",
  UNKNOWN: "○",
};

export function useLevelColour() {
  const c = useColors();
  return (l: OutlookLevel): string =>
    ({ LOW: c.vigGreen, MODERATE: c.vigYellow, HIGH: c.vigOrange, VERY_HIGH: c.vigRed, UNKNOWN: c.border })[
      l
    ];
}

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 && h < 24 ? "PM" : "AM"}`;

function ago(t: Translator, iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1
    ? t("crowd.justNow")
    : m < 120
      ? t("crowd.minutesAgo", { minutes: m })
      : t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
}

export function sourceLine(t: Translator, o: CrowdOutlook): string {
  const n = o.now;
  if (n.freshness === "STALE" && n.asOf) {
    const stale = t("outlook.stale", { ago: ago(t, n.asOf) });
    // Simulated figures are always called simulated, even when old.
    return n.source === "SIMULATED" ? `${t("outlook.source.SIMULATED")} · ${stale}` : stale;
  }
  const parts = [t(`outlook.source.${n.source}` as MessageKey)];
  if (n.zone) parts.push(t("outlook.zone", { zone: n.zone }));
  if (n.asOf && n.freshness === "FRESH") parts.push(ago(t, n.asOf));
  return parts.join(" · ");
}

export function adviceText(t: Translator, o: CrowdOutlook): string {
  const time = formatTime((o.advice === "GO_LATER" ? o.bestWindow?.from : o.opensAt) ?? "00:00");
  return t(`outlook.advice.${o.advice}` as MessageKey, { time });
}

type Loaded = { outlook: CrowdOutlook; savedAt: string | null };

/** Fetches the outlook every two minutes; falls back to the copy saved on the phone when offline. */
export function useOutlook(slug: string): { data: Loaded | null; error: boolean } {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const key = `outlook:${slug}`;
    const load = async () => {
      try {
        const { data: o } = await api.GET("/v1/catalog/temples/{slug}/crowd/outlook", {
          params: { path: { slug } },
        });
        if (!o) throw new Error("no outlook");
        if (!live) return;
        setData({ outlook: o as CrowdOutlook, savedAt: null });
        setError(false);
        void store.setJson(key, { outlook: o, savedAt: new Date().toISOString() });
      } catch {
        const saved = await store.getJson<{ outlook: CrowdOutlook; savedAt: string }>(key);
        if (!live) return;
        if (saved) setData(saved);
        else setError(true);
      }
    };
    void load();
    // Staff updates reach the app within a minute, and at once when the app comes back to the front.
    const timer = setInterval(load, 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [slug]);
  return { data, error };
}

/** Level, waiting time, advice and source: the three-second answer. */
export function CrowdStatusCard({ outlook: o, savedAt }: { outlook: CrowdOutlook; savedAt: string | null }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const colour = useLevelColour();
  const lvl = o.now.level;
  const good = o.advice === "GOOD_TIME";
  return (
    <Card accessibilityRole="summary" testID="crowd-status">
      {o.demo && <Small>{t("outlook.howDemo")}</Small>}
      {savedAt && <Small>{t("outlook.offlineSaved", { time: formatDateTime(savedAt, locale) })}</Small>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: colour(lvl),
            borderWidth: lvl === "UNKNOWN" ? 2 : 0,
            borderColor: c.textMuted,
          }}
        />
        <Text style={{ color: c.text, flexShrink: 1, fontSize: 20, fontWeight: "700" }}>
          {LEVEL_SHAPE[lvl]} {t(`outlook.level.${lvl}` as MessageKey)}
        </Text>
      </View>
      <Text
        style={{ color: c.text, fontSize: 34, fontWeight: "800", marginTop: space.xs }}
        accessibilityLabel={`${t("outlook.wait")}: ${o.now.wait ? waitText(t, o.now.wait) : t("outlook.waitUnknown")}`}
      >
        {o.now.wait ? waitText(t, o.now.wait) : t("outlook.waitUnknown")}
      </Text>
      <Small>{t("outlook.wait")}</Small>
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: space.sm }} />
      <Text style={{ fontSize: 18, fontWeight: "700", color: good ? c.vigGreen : c.text }}>
        {good ? "✓ " : ""}
        {adviceText(t, o)}
      </Text>
      <Small>{sourceLine(t, o)}</Small>
    </Card>
  );
}

/** One row per hour: time, a bar, and the level in words. */
function HourRows({
  day,
  fromHour,
  count,
  t,
}: {
  day: OutlookDay;
  fromHour: number;
  count: number;
  t: Translator;
}) {
  const c = useColors();
  const colour = useLevelColour();
  const hours = day.hours.filter((h) => h.hour >= fromHour).slice(0, count);
  const max = Math.max(1, ...day.hours.map((h) => h.waitMinutes ?? 0));
  if (hours.length === 0) return <Body muted>{t("outlook.chartEmpty")}</Body>;
  return (
    <View style={{ gap: space.sm }}>
      {hours.map((h) => {
        const pct = h.waitMinutes === null ? 0 : Math.max(8, Math.round((h.waitMinutes / max) * 100));
        return (
          <View
            key={h.hour}
            accessible
            accessibilityLabel={`${hourLabel(h.hour)}: ${t(`outlook.short.${h.level}` as MessageKey)}${h.kind === "ACTUAL" ? `, ${t("outlook.legendActual")}` : ""}`}
            style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 32 }}
          >
            <Text style={{ width: 52, fontSize: 15, fontWeight: h.hour === fromHour ? "700" : "400" }}>
              {h.hour === fromHour && day.hours[0] && fromHour >= 0 ? t("outlook.now") : hourLabel(h.hour)}
            </Text>
            <View
              style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.surfaceMuted ?? c.border }}
            >
              <View
                style={{
                  width: `${pct}%`,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: colour(h.level),
                  opacity: h.kind === "EXPECTED" ? 0.85 : 1,
                }}
              />
            </View>
            <Text style={{ width: 92, fontSize: 15 }}>{t(`outlook.short.${h.level}` as MessageKey)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function BestTimeCard({ outlook: o }: { outlook: CrowdOutlook }) {
  const { t } = useI18n();
  const b = o.bestWindow;
  return (
    <Card>
      <Heading level={3}>{b && b.date !== o.date ? t("outlook.bestTomorrow") : t("outlook.best")}</Heading>
      {b ? (
        <>
          <Text style={{ fontSize: 22, fontWeight: "700" }}>
            ☀ {formatTime(b.from)} – {formatTime(b.to === "24:00" ? "00:00" : b.to)}
          </Text>
          <Small>
            {t("outlook.bestNote")} · {t(`outlook.short.${b.level}` as MessageKey)}
          </Small>
        </>
      ) : (
        <Body muted>{t("outlook.bestNone")}</Body>
      )}
    </Card>
  );
}

export function NextHoursCard({ outlook: o }: { outlook: CrowdOutlook }) {
  const { t } = useI18n();
  return (
    <Card>
      <Heading level={3}>{t("outlook.nextHours")}</Heading>
      <HourRows day={o.days[0]!} fromHour={o.hourNow} count={6} t={t} />
    </Card>
  );
}

/** Seven days in a compact row; tapping one shows its hours. */
export function WeekCard({ outlook: o }: { outlook: CrowdOutlook }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const colour = useLevelColour();
  const [sel, setSel] = useState(1);
  const day = o.days[sel] ?? o.days[0]!;
  const wd = (d: OutlookDay) =>
    new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", timeZone: "Asia/Kolkata" }).format(
      new Date(`${d.date}T12:00:00+05:30`),
    );
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", gap: 4 }} accessibilityRole="tablist">
        {o.days.map((d, i) => {
          const level = d.closed ? "UNKNOWN" : d.level;
          return (
            <Text
              key={d.date}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === sel }}
              accessibilityLabel={`${formatDate(d.date, locale)}: ${d.closed ? t("outlook.closed") : t(`outlook.short.${d.level}` as MessageKey)}`}
              onPress={() => setSel(i)}
              style={{
                flex: 1,
                textAlign: "center",
                paddingVertical: space.sm,
                borderRadius: radius.md,
                borderWidth: i === sel ? 2 : 1,
                borderColor: i === sel ? c.primary : c.border,
                fontSize: 12,
                minHeight: 56,
              }}
            >
              {wd(d)}
              {"\n"}
              <Text style={{ color: colour(level), fontSize: 16 }}>{LEVEL_SHAPE[level]}</Text>
              {d.festival ? " ✦" : ""}
            </Text>
          );
        })}
      </View>
      <Body>
        {formatDate(day.date, locale)}:{" "}
        {day.closed ? t("outlook.closed") : t(`outlook.level.${day.level}` as MessageKey)}
        {day.peakHour !== null && !day.closed
          ? ` · ${t("outlook.chartSummary", { peak: hourLabel(day.peakHour), calm: hourLabel(day.calmHour ?? day.peakHour) })}`
          : ""}
      </Body>
      {day.festival && (
        <Small>
          {t("outlook.festivalDay", { festival: day.festival.names[locale] ?? day.festival.names.en })}
        </Small>
      )}
      {!day.closed && <HourRows day={day} fromHour={0} count={24} t={t} />}
    </View>
  );
}

export function HowWeKnow({ outlook: o }: { outlook: CrowdOutlook }) {
  const { t, locale } = useI18n();
  return (
    <View style={{ gap: space.sm }}>
      <Small>{t("outlook.howNow", { minutes: o.freshnessMinutes })}</Small>
      <Small>
        {t(`outlook.howBasis.${o.basis.kind}` as MessageKey, {
          date: o.basis.updatedAt ? formatDate(o.basis.updatedAt, locale) : "",
          weeks: o.basis.weeks ?? 0,
        })}
      </Small>
      <Small>{t("outlook.howLevels", o.thresholds)}</Small>
      <Small>{t("outlook.howLimits")}</Small>
    </View>
  );
}

/** "25–40 min", or "40 min" when the range is a single figure. */
export function waitText(t: Translator, w: { min: number; max: number }): string {
  return w.min === w.max
    ? t("crowd.waitExact", { min: w.min })
    : t("outlook.waitRange", { min: w.min, max: w.max });
}
