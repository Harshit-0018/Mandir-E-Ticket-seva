import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import {
  addStamp,
  passportDay,
  passportKey,
  passportSummary,
  readPassport,
  stampId,
  type PassportTemple,
  type Stamp,
} from "@mds/contracts";
import { Button, Screen, Body, Small, Text, Heading, Card, Field, Notice, Skeleton } from "@/components/ui";
import { TempleIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { cataloguePages } from "@/lib/catalogue";
import { store } from "@/lib/storage";
import { space, useColors } from "@/lib/theme";

async function read() {
  return readPassport(await store.getJson(passportKey, { strict: true }));
}
export default function PassportScreen() {
  const { t, locale } = useI18n(),
    c = useColors();
  const { temple } = useLocalSearchParams<{ temple?: string }>();
  const [items, setItems] = useState<Stamp[] | null>(null);
  const [places, setPlaces] = useState<PassportTemple[] | null>(null);
  const [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false);
  const [slug, setSlug] = useState(temple ?? ""),
    [date, setDate] = useState(() => passportDay()),
    [remove, setRemove] = useState("");
  const [q, setQ] = useState(""),
    [open, setOpen] = useState(!!temple);
  const [error, setError] = useState<
    "passport.pick" | "passport.invalid" | "passport.duplicate" | "passport.failed" | null
  >(null);
  const [notice, setNotice] = useState<"passport.saved" | "passport.removed" | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      read()
        .then((rows) => {
          if (live) setItems(rows);
        })
        .catch(() => {
          if (live) setError("passport.failed");
        });
      return () => {
        live = false;
      };
    }, []),
  );
  useEffect(() => {
    let live = true;
    setPlaces(null);
    cataloguePages(locale, () => live)
      .then((rows) => {
        if (live) setPlaces(rows.filter((p) => p.bookingMode !== "DEMO"));
      })
      .catch(() => {
        if (live) setPlaces([]);
      });
    return () => {
      live = false;
    };
  }, [locale, retry]);
  async function save(id?: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const latest = await read();
      const next = id ? latest.filter((s) => stampId(s) !== id) : addStamp(latest, places ?? [], slug, date);
      if (typeof next === "string") {
        setError(next);
        return;
      }
      if (next.length) await store.setJson(passportKey, next);
      else await store.remove(passportKey);
      setItems(next);
      setRemove("");
      setError(null);
      setNotice(id ? "passport.removed" : "passport.saved");
      if (!id) {
        setOpen(false);
        setSlug("");
        setQ("");
        setDate(passportDay());
      }
    } catch {
      setError("passport.failed");
    } finally {
      setBusy(false);
    }
  }
  const counts = passportSummary(items ?? []);
  const picked = places?.find((p) => p.slug === slug);
  const filtered =
    places?.filter((p) => (p.name + " " + p.city).toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  return (
    <Screen testID="passport">
      <View style={{ padding: space.lg, gap: space.md, borderRadius: 12, backgroundColor: c.primary }}>
        <Text style={{ color: c.onPrimary, fontSize: 17, lineHeight: 25 }}>{t("passport.lead")}</Text>
        {items && (
          <View style={{ flexDirection: "row", gap: space.md }}>
            {(["temples", "visits"] as const).map((k) => (
              <View key={k} style={{ flex: 1 }}>
                <Text style={{ color: c.onPrimary, fontSize: 32, fontWeight: "600" }}>{counts[k]}</Text>
                <Text style={{ color: c.onPrimary }}>{t(`passport.${k}`)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <Small>{t("passport.privacy")}</Small>
      {notice && <Body accessibilityLiveRegion="polite">{t(notice)}</Body>}
      {error && <Notice tone="error">{t(error)}</Notice>}
      {!open ? (
        <Button
          label={t("passport.add")}
          onPress={() => {
            setNotice(null);
            setOpen(true);
          }}
        />
      ) : (
        <Card>
          <Heading level={2}>{t("passport.add")}</Heading>
          {!places ? (
            <Skeleton label={t("passport.pick")} />
          ) : !places.length ? (
            <>
              <Notice>{t("trip.unavailable")}</Notice>
              <Button label={t("common.retry")} onPress={() => setRetry((n) => n + 1)} />
            </>
          ) : picked ? (
            <>
              <Heading level={3}>
                {picked.name} · {picked.city}
              </Heading>
              <Button
                kind="secondary"
                label={t("passport.change")}
                onPress={() => {
                  setSlug("");
                  setQ("");
                }}
              />
              <Field
                label={t("passport.date") + " · YYYY-MM-DD"}
                value={date}
                onChangeText={setDate}
                maxLength={10}
                autoCorrect={false}
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                <Button kind="secondary" label={t("passport.today")} onPress={() => setDate(passportDay())} />
                <Button
                  kind="secondary"
                  label={t("passport.yesterday")}
                  onPress={() => setDate(passportDay(Date.now() - 86400000))}
                />
              </View>
              <Button label={t("passport.save")} busy={busy} disabled={!items} onPress={() => void save()} />
            </>
          ) : (
            <>
              <Field label={t("passport.find")} value={q} onChangeText={setQ} autoCorrect={false} />
              {!filtered.length && <Small>{t("trip.noMatch", { q })}</Small>}
              {filtered.map((p) => (
                <Pressable
                  accessibilityRole="button"
                  key={p.slug}
                  onPress={() => setSlug(p.slug)}
                  style={{
                    minHeight: 48,
                    borderBottomWidth: 1,
                    borderColor: c.border,
                    paddingVertical: space.sm,
                  }}
                >
                  <Body>{p.name}</Body>
                  <Small>{p.city}</Small>
                </Pressable>
              ))}
            </>
          )}
          <Button
            kind="secondary"
            disabled={busy}
            label={t("common.cancel")}
            onPress={() => {
              setOpen(false);
              setError(null);
            }}
          />
        </Card>
      )}
      {items && <Heading level={2}>{t("passport.history")}</Heading>}
      {items?.length === 0 && (
        <Card>
          <Heading level={3}>{t("passport.empty")}</Heading>
          <Body>{t("passport.hint")}</Body>
        </Card>
      )}
      {items?.map((item, i) => {
        const id = stampId(item),
          p = places?.find((x) => x.slug === item.slug);
        return (
          <Card key={id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  borderWidth: 2,
                  borderColor: c.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  transform: [{ rotate: "-7deg" }],
                }}
              >
                <TempleIcon size={28} color={c.primary} />
                <Text style={{ color: c.primary }}>· {String(items.length - i).padStart(2, "0")} ·</Text>
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <Small>{formatDate(item.date, locale)}</Small>
                {p ? (
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug: p.slug } })}
                    style={{ minHeight: 48 }}
                  >
                    <Heading level={3}>{p.name}</Heading>
                    <Body>{p.city}</Body>
                  </Pressable>
                ) : places ? (
                  <Body>{t("passport.unlisted")}</Body>
                ) : (
                  <Skeleton label={t("passport.history")} />
                )}
              </View>
            </View>
            {remove === id && (
              <>
                <Body>{t("passport.confirm")}</Body>
                <Button kind="secondary" label={t("common.cancel")} onPress={() => setRemove("")} />
              </>
            )}
            <Button
              disabled={busy}
              kind={remove === id ? "danger" : "secondary"}
              label={t("passport.remove")}
              onPress={() => (remove === id ? void save(id) : setRemove(id))}
            />
          </Card>
        );
      })}
    </Screen>
  );
}
