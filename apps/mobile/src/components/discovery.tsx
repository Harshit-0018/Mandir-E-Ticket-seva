import type { Festival, NaradTrip } from "@mds/contracts";
import { useCallback, createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { View, Pressable, Linking } from "react-native";
import { viewed } from "@/lib/journey";
import { selection } from "@/lib/motion";
import { store } from "@/lib/storage";
import { readSaved } from "@/lib/discovery";
import { useI18n } from "@/lib/i18n";
import { api, useSession } from "@/lib/session";
import { useColors, space, radius } from "@/lib/theme";
import { formatDate } from "@/lib/format";
import { Small, Text, Notice, Card, Heading, Body, Button } from "./ui";
import { router } from "expo-router";

const key = "mds.saved-temples";
function useLibrary() {
  const { session } = useSession();
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent([]), [session.status]);
  const remember = useCallback((slug: string) => setRecent((old) => viewed(old, slug)), []);
  const [saved, setSaved] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [writing, setWriting] = useState(false);
  const lock = useRef(false);
  const [handoff, setHandoff] = useState<{ trip: NaradTrip; names: string[] }>();
  async function restore() {
    try {
      setSaved(readSaved(await store.getJson(key, { strict: true })));
      setReady(true);
      setError(false);
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    void restore();
  }, []);
  async function toggle(slug: string) {
    if (!ready || lock.current) return;
    lock.current = true;
    setWriting(true);
    const next = saved.includes(slug) ? saved.filter((s) => s !== slug) : [slug, ...saved];
    try {
      await store.setJson(key, next);
      setSaved(next);
      selection();
      setError(false);
    } catch {
      setError(true);
    } finally {
      setWriting(false);
      lock.current = false;
    }
  }
  return { recent, setRecent, remember, saved, ready, writing, error, toggle, restore, handoff, setHandoff };
}
const Library = createContext<ReturnType<typeof useLibrary> | null>(null);
export function DiscoveryProvider({ children }: { children: ReactNode }) {
  const value = useLibrary();
  return <Library.Provider value={value}>{children}</Library.Provider>;
}
export function useDiscovery() {
  const value = useContext(Library);
  if (!value) throw Error("DiscoveryProvider");
  return value;
}

export function SaveTemple({ slug, name }: { slug: string; name: string }) {
  const { t } = useI18n(),
    c = useColors();
  const { saved, toggle, ready, writing, error } = useDiscovery();
  const on = saved.includes(slug);
  const label = t(on ? "discover.saved" : "discover.save");
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + " · " + name}
        accessibilityState={{ selected: on, disabled: writing || !ready }}
        disabled={writing || !ready}
        onPress={() => void toggle(slug)}
        style={{
          minHeight: 48,
          borderRadius: radius.md,
          backgroundColor: on ? c.accentSoft : c.surface,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: space.sm,
        }}
      >
        <Text aria-hidden style={{ fontSize: 22, color: c.primary }}>
          {on ? "♥" : "♡"}
        </Text>
        <Text style={{ color: c.primary, fontWeight: "600", fontSize: 16, flexShrink: 1 }}>{label}</Text>
      </Pressable>
      {error && <Notice tone="error">{t("discover.error")}</Notice>}
    </View>
  );
}

export function useFestivals(enabled: boolean, temple?: string) {
  const { locale } = useI18n();
  const [items, setItems] = useState<Festival[]>([]);
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  useEffect(() => {
    let current = true;
    setItems([]);
    if (!enabled) return;
    const to = new Date(Date.parse(today) + 90 * 86400000).toISOString().slice(0, 10);
    void api
      .GET("/v1/catalog/festivals", { params: { query: { locale, from: today, to, temple, limit: 200 } } })
      .then(({ data }) => {
        if (current && data) setItems(data.items.filter((f) => f.endsOn >= today));
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [enabled, locale, temple, today]);
  return items;
}
export function FestivalLine({ event }: { event: Festival }) {
  const { locale, t } = useI18n();
  return (
    <Small>
      {event.name} · {formatDate(event.startsOn, locale)} · {t(`festivals.basis.${event.dateBasis}`)}
    </Small>
  );
}
export function TempleFestivals({ slug }: { slug: string }) {
  const { t } = useI18n();
  const events = useFestivals(true, slug)
    .filter((f) => f.temples.some((x) => x.slug === slug))
    .slice(0, 2);
  if (!events.length) return null;
  return (
    <Card>
      <Heading level={2}>{t("festivals.upcomingTitle")}</Heading>
      {events.map((f) => (
        <View key={f.id} style={{ gap: space.xs }}>
          <FestivalLine event={f} />
          <Body>{f.temples.find((x) => x.slug === slug)?.note}</Body>
          {f.dateNote && <Small>{f.dateNote}</Small>}
          {f.source && (
            <Pressable
              accessibilityRole="link"
              style={{ minHeight: 48, justifyContent: "center" }}
              onPress={() => void Linking.openURL(f.source.url)}
            >
              <Small style={{ textDecorationLine: "underline" }}>
                {t("festivals.source", { title: f.source.title })}
              </Small>
            </Pressable>
          )}
        </View>
      ))}
      <Button kind="secondary" label={t("web.navFestivals")} onPress={() => router.navigate("/festivals")} />
    </Card>
  );
}
