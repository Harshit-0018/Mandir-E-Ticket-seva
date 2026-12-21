import { deityName } from "@mds/i18n";
import type { NaradTrip, TempleSummary } from "@mds/contracts";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { useI18n } from "@/lib/i18n";
import { cataloguePages } from "@/lib/catalogue";
import { templeChoices } from "@/lib/narad-mobile";
import { formatDate, stateName } from "@/lib/format";
import { useColors, radius, space, cardShadow } from "@/lib/theme";
import { useDiscovery } from "./discovery";
import { TempleIcon, VeenaIcon, RouteIcon } from "./icons";
import { Button, Heading, Field, Screen, Notice, Small, Text, Body, Skeleton, Card } from "./ui";

export type PickedTemple = Pick<TempleSummary, "slug" | "name">;

export function TemplePicker({
  close,
  choose,
}: {
  close: () => void;
  choose: (temple: PickedTemple) => void;
}) {
  const { saved } = useDiscovery();
  const { t, locale } = useI18n(),
    c = useColors();
  const [term, setTerm] = useState("");
  const [limit, setLimit] = useState(8);
  const [retry, setRetry] = useState(0);
  const [places, setPlaces] = useState<TempleSummary[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    setPlaces(undefined);
    void cataloguePages(locale, () => current)
      .then((list) => {
        if (current) setPlaces(list);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [locale, retry]);
  const results = templeChoices(places ?? [], saved, term, (x) => [
    stateName(x.stateCode, locale),
    ...(x.deities ?? []).map((d) => deityName(d, locale)),
  ]);
  return (
    <Modal visible onRequestClose={close}>
      <Screen topInset>
        <View style={{ gap: space.md, width: "100%", maxWidth: 660, alignSelf: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Heading level={2}>{t("guide.pick")}</Heading>
            </View>
            <Button kind="secondary" label={t("common.close")} onPress={close} />
          </View>
          <Small>{t("guide.hint")}</Small>
          <Field
            label={t("trip.filter")}
            placeholder={t("web.searchPlaceholder")}
            value={term}
            onChangeText={(v) => {
              setTerm(v);
              setLimit(8);
            }}
          />
          {failed ? (
            <>
              <Notice tone="error">{t("web.apiUnavailable")}</Notice>
              <Button label={t("common.retry")} onPress={() => setRetry((x) => x + 1)} />
            </>
          ) : !places ? (
            <Skeleton label={t("common.loading")} />
          ) : !results.length ? (
            <Body>{t("search.noResults")}</Body>
          ) : null}
          {results.slice(0, limit).map((x) => (
            <Pressable
              key={x.slug}
              accessibilityRole="button"
              onPress={() => choose({ slug: x.slug, name: x.name })}
              style={({ pressed }) => ({
                minHeight: 64,
                backgroundColor: pressed ? c.accentSoft : c.surface,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: radius.lg,
                padding: space.md,
                gap: space.md,
                alignItems: "center",
                flexDirection: "row",
              })}
            >
              <TempleIcon color={c.primary} />
              <View style={{ flex: 1, gap: space.xs }}>
                <Body style={{ fontWeight: "600" }}>{x.name}</Body>
                <Small>
                  {[
                    x.city,
                    stateName(x.stateCode, locale),
                    x.bookingMode === "DEMO" ? t("search.demoBadge") : "",
                    saved.includes(x.slug) ? t("discover.saved") : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Small>
              </View>
              <Text aria-hidden style={{ fontSize: 22, color: c.primary }}>
                ›
              </Text>
            </Pressable>
          ))}
          {results.length > limit && (
            <Button label={t("common.loadMore")} kind="secondary" onPress={() => setLimit((x) => x + 8)} />
          )}
        </View>
      </Screen>
    </Modal>
  );
}

export function NaradStart({
  temple,
  trip,
  names,
  questions,
  pick,
  ask,
}: {
  temple: PickedTemple | null;
  trip?: NaradTrip;
  names: string[];
  questions: string[];
  pick: () => void;
  ask: (q: string) => void;
}) {
  const { t, locale } = useI18n(),
    c = useColors();
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ backgroundColor: c.primary, borderRadius: radius.lg, padding: space.lg, gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <VeenaIcon color={c.onPrimary} size={26} />
          <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: "600" }}>{t("narad.title")}</Text>
        </View>
        <Heading level={1} style={{ color: c.onPrimary, fontSize: 27, lineHeight: 34 }}>
          {trip ? t("guide.review") : (temple?.name ?? t("guide.welcome"))}
        </Heading>
        <Text style={{ color: c.onPrimary, fontSize: 15, lineHeight: 22 }}>
          {trip ? t("guide.draft") : t("guide.lead")}
        </Text>
      </View>
      {trip ? (
        <Card>
          <Heading level={2}>{t("narad.trip")}</Heading>
          {names.map((name, i) => (
            <Body key={i}>
              {i + 1}. {name}
            </Body>
          ))}
          <Body>
            {formatDate(trip.from, locale)}
            {trip.to ? " – " + formatDate(trip.to, locale) : ""}
          </Body>
          <Small>
            {t("trip.smart.party")} · {trip.party} · {t(`trip.smart.${trip.pace}`)} · {trip.start} –{" "}
            {trip.end} IST
          </Small>
          <Button
            kind="secondary"
            label={t("trip.change")}
            onPress={() =>
              router.push({
                pathname: "/trip",
                params: {
                  temples: trip.temples.join(","),
                  from: trip.from,
                  ...(trip.to ? { to: trip.to } : {}),
                  party: String(trip.party),
                  pace: trip.pace,
                  start: trip.start,
                  end: trip.end,
                },
              })
            }
          />
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {(["pick", "plan"] as const).map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                onPress={k === "pick" ? pick : () => router.push("/trip")}
                style={({ pressed }) => ({
                  ...cardShadow,
                  flex: 1,
                  minHeight: 80,
                  borderWidth: 1,
                  borderColor: c.border,
                  backgroundColor: pressed ? c.accentSoft : c.surface,
                  borderRadius: radius.lg,
                  padding: space.md,
                  gap: space.sm,
                })}
              >
                {k === "pick" ? <TempleIcon color={c.primary} /> : <RouteIcon color={c.primary} />}
                <Text style={{ fontSize: 16, fontWeight: "600", color: c.text }}>
                  {t(k === "plan" ? "app.quickTrip" : temple ? "guide.selection" : "guide.pick")}
                </Text>
              </Pressable>
            ))}
          </View>
          <Heading level={2}>{t("narad.quickTitle")}</Heading>
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: c.border,
              paddingHorizontal: space.md,
            }}
          >
            {questions.map((q, i) => (
              <Pressable
                key={q}
                accessibilityRole="button"
                onPress={() => ask(q)}
                style={({ pressed }) => ({
                  minHeight: 56,
                  paddingVertical: space.sm,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.sm,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.border,
                  backgroundColor: pressed ? c.accentSoft : c.surface,
                })}
              >
                <Text style={{ color: c.text, fontSize: 15, lineHeight: 21, flex: 1 }}>{q}</Text>
                <Text aria-hidden style={{ fontSize: 22, color: c.primary }}>
                  ›
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
