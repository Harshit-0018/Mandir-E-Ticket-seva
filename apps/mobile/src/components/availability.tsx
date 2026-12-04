import type { DayAvailability, PublicDarshanType } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Badge, Body, Button, Card, Choices, Heading, Loading, Notice, Small } from "@/components/ui";
import { formatDate, formatTime, istDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space } from "@/lib/theme";

const end = (hhmm: string) => formatTime(hhmm === "24:00" ? "00:00" : hhmm);

/** Darshan types → day → slots. Booking needs sign-in, which the booking screen asks for. */
export function Availability({ slug, demo }: { slug: string; demo: boolean }) {
  const { t, locale } = useI18n();
  const [types, setTypes] = useState<PublicDarshanType[] | null>(null);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [day, setDay] = useState(istDate(0));
  const [avail, setAvail] = useState<DayAvailability | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api
      .GET("/v1/catalog/temples/{slug}/darshan-types", { params: { path: { slug }, query: { locale } } })
      .then(({ data }) => {
        setTypes(data?.items ?? []);
        if (data?.items[0]) setTypeId(data.items[0].id);
      })
      .catch(() => setError(true));
  }, [slug, locale]);

  useEffect(() => {
    if (!typeId) return;
    setAvail(null);
    api
      .GET("/v1/catalog/temples/{slug}/darshan-types/{typeId}/availability", {
        params: { path: { slug, typeId }, query: { date: day } },
      })
      .then(({ data }) => (data ? setAvail(data) : setError(true)))
      .catch(() => setError(true));
  }, [slug, typeId, day]);

  const type = types?.find((x) => x.id === typeId);
  const days = Array.from({ length: Math.min(7, type?.bookingWindowDays ?? 7) }, (_, i) => istDate(i));
  const chip = (iso: string) =>
    new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));

  return (
    <Card>
      <Heading level={2}>{t("avail.title")}</Heading>
      <Small>{t("avail.subtitle")}</Small>
      {demo && <Notice>{t("avail.demoNote")}</Notice>}
      {error && <Notice tone="error">{t("avail.error")}</Notice>}
      {!types && !error && <Loading label={t("avail.loading")} />}
      {types?.length === 0 && <Body>{t("avail.noTypes")}</Body>}
      {types && types.length > 1 && typeId && (
        <Choices
          label={t("avail.chooseType")}
          options={types.map((x) => x.id)}
          value={typeId}
          onChange={setTypeId}
          render={(id) => types.find((x) => x.id === id)?.name ?? id}
        />
      )}
      {type && (
        <>
          <Body>
            {type.name} · {t("avail.duration", { minutes: type.durationMinutes })}
          </Body>
          <Choices label={t("avail.chooseDate")} options={days} value={day} onChange={setDay} render={chip} />
          {avail?.note && <Notice>{t("avail.note", { note: avail.note })}</Notice>}
          {avail?.pause && <Notice tone="error">{t("avail.paused", { reason: avail.pause.reason })}</Notice>}
          {!avail && <Loading label={t("avail.loading")} />}
          {avail && <Heading level={3}>{t("avail.slotsOn", { date: formatDate(day, locale) })}</Heading>}
          {avail?.slots.length === 0 && <Body>{t("avail.noSlotsDay")}</Body>}
          {avail?.slots.map((s) => {
            const time = `${formatTime(s.localStart)} – ${end(s.localEnd)}`;
            return (
              <View
                key={s.slotId}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: space.md,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Body style={{ fontWeight: "600" }}>{time}</Body>
                  <Badge
                    label={t(`avail.state.${s.state}` as MessageKey)}
                    tone={s.state === "FULL" ? "danger" : s.state === "FILLING_FAST" ? "warning" : "success"}
                  />
                </View>
                {!avail.pause && (
                  <Button
                    kind={s.state === "FULL" ? "secondary" : "primary"}
                    label={s.state === "FULL" ? t("avail.wait") : t("avail.book")}
                    accessibilityLabel={
                      s.state === "FULL" ? t("avail.waitSlot", { time }) : t("avail.bookSlot", { time })
                    }
                    onPress={() => router.push({ pathname: "/book", params: { slot: s.slotId } })}
                  />
                )}
              </View>
            );
          })}
        </>
      )}
    </Card>
  );
}
