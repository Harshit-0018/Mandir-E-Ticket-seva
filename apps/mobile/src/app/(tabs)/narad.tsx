import { NaradStart, TemplePicker } from "@/components/narad-start";
import { sourceLink } from "@/lib/narad-mobile";
import { SaveTemple, useDiscovery } from "@/components/discovery";
import {
  journeyQuestions,
  journeyAnswer,
  journeyIntent,
  validRoute,
  type YatraRoute,
  type NaradAction,
  type NaradReply,
} from "@mds/contracts";
import { type MessageKey, SPEECH_LANG } from "@mds/i18n";
import * as Speech from "expo-speech";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VeenaIcon } from "@/components/icons";
import { Button, Screen, Card, Heading, Notice, Small, Text } from "@/components/ui";
import { VoiceButton } from "@/components/voice-button";
import { formatDate, formatTime, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useKeyboardOverlap } from "@/lib/keyboard";
import { store } from "@/lib/storage";
import { api } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

interface Turn {
  id: number;
  question: string;
  reply?: NaradReply;
  error?: boolean;
}

/** Narad ji on phones, as a chat: messages above, a composer pinned to the bottom, answers read aloud. */
export default function NaradScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const params = useLocalSearchParams<{ temple?: string; templeName?: string; yatra?: string }>();
  const [saved, setSaved] = useState<YatraRoute | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void store.getJson<YatraRoute>("mds.route.v1").then((value) => {
        if (live) setSaved(validRoute(value));
      });
      return () => {
        live = false;
      };
    }, []),
  );
  const [temple, setTemple] = useState<{ slug: string; name: string } | null>(null);
  const [question, setQuestion] = useState("");
  const [trip, setTrip] = useState<NaradReply["trip"]>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [linkError, setLinkError] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [allowAi, setAllowAi] = useState(false);
  useEffect(() => {
    void api
      .GET("/v1/assistant/capabilities")
      .then(async ({ data }) => {
        if (data?.cloudflare) {
          const local = await store.getJson<boolean>("mds-narad-local", { strict: true });
          setAvailable(true);
          setAllowAi(!local);
        }
      })
      .catch(() => {});
  }, []);
  const [busy, setBusy] = useState(false);
  const [voiceProblem, setVoiceProblem] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const lastY = useRef(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  // The question box sits at the bottom: when the keyboard opens, lift it by exactly the part it would cover.
  const frame = useRef<ComponentRef<typeof View>>(null);
  const keyboard = useKeyboardOverlap(frame);

  const insets = useSafeAreaInsets();

  const [done, setDone] = useState<MessageKey[]>([]);
  const active = useRef(0);
  useFocusEffect(
    useCallback(() => {
      if (params.yatra) scroller.current?.scrollTo({ y: 0, animated: false });
    }, [params.yatra]),
  );

  const reset = useCallback(() => {
    active.current++;
    void Speech.stop();
    setSpeaking(null);
    setBusy(false);
    setDone([]);
    setTurns([]);
    setTemple(null);
    setTrip(undefined);
    setNames([]);
    setQuestion("");
    setVoiceProblem(null);
    setLinkError(false);
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, []);
  useEffect(
    () => () => {
      active.current++;
      void Speech.stop();
    },
    [],
  );
  useEffect(() => {
    if (params.temple && params.templeName) {
      reset();
      setTemple({ slug: params.temple, name: params.templeName });
    }
  }, [params.temple, params.templeName, reset]);

  const { handoff, setHandoff } = useDiscovery();
  useEffect(() => {
    if (!handoff) return;
    reset();
    setTrip(handoff.trip);
    setNames(handoff.names);
    setQuestion(t(handoff.trip.family ? "circle.prompt" : "discover.prompt"));
    setHandoff(undefined);
  }, [handoff, reset, t, setHandoff]);
  const toggleItem = (key: MessageKey) =>
    setDone((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  const [autoSpeak, setAutoSpeak] = useState(false);
  const read = useCallback(
    (turn: Turn) => {
      void Speech.stop();
      if (speaking === turn.id || !turn.reply) {
        setSpeaking(null);
        return;
      }
      const r = turn.reply;
      const text = [r.answer, ...r.sections.flatMap((x) => [x.title, ...x.lines])].join(". ");
      setSpeaking(turn.id);
      Speech.speak(text, {
        language: SPEECH_LANG[r.locale],
        rate: 0.9,
        onDone: () => setSpeaking(null),
        onStopped: () => setSpeaking(null),
        onError: () => setSpeaking(null),
      });
    },
    [speaking],
  );
  const ask = useCallback(
    async (text: string, keepDraft = false) => {
      const q = text.trim().slice(0, 500);
      if (!q || busy) return;
      const id = ++active.current;
      setTurns((prev) => [...prev, { id, question: q }]);
      setLinkError(false);
      if (!keepDraft) setQuestion("");
      setBusy(true);
      try {
        const kind =
          saved || journeyQuestions.some((k) => q === t(`yatra.ask.${k}`)) ? journeyIntent(q, t) : undefined;
        if (kind) {
          const route = validRoute(await store.getJson<YatraRoute>("mds.route.v1"));
          if (active.current !== id) return;
          setSaved(route);
          const reply = journeyAnswer(kind, route, Date.now(), {
            t,
            locale,
            date: (d) => formatDate(d, locale),
            time: formatTime,
            stamp: (d) => formatDateTime(d, locale),
          });
          setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply } : x)));
          if (autoSpeak) read({ id, question: q, reply });
          return;
        }
        const { data } = await api.POST("/v1/assistant/ask", {
          body: {
            question: q,
            ...(allowAi ? { allowAi: true } : {}),
            locale,
            ...(trip ? { trip } : {}),
            ...(temple ? { temple: temple.slug } : {}),
          },
        });
        if (active.current !== id) return;
        if (!data) throw new Error("no answer");
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply: data } : x)));
        if (autoSpeak) read({ id, question: q, reply: data });
        if (data.trip) {
          if (trip?.from !== data.trip.from || trip.temples.join() !== data.trip.temples.join()) setDone([]);
          setTrip(data.trip);
          setTemple(null);
        } else if (data.temple) {
          if (trip && !trip.temples.includes(data.temple.slug)) setTrip(undefined);
          setTemple(data.temple);
        }
      } catch {
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, error: true } : x)));
      } finally {
        if (active.current === id) setBusy(false);
      }
    },
    [busy, locale, temple, trip, allowAi, autoSpeak, read, saved, t],
  );

  async function browse(url: string) {
    setLinkError(false);
    try {
      await Linking.openURL(url);
    } catch {
      setLinkError(true);
    }
  }
  const open = (a: NaradAction) => {
    const path = a.href.split(/[?#]/)[0]!;
    if (!path.startsWith("/")) {
      const url = sourceLink(a.href);
      if (url) void browse(url);
      return;
    }
    const m = /^\/temples\/([a-z0-9-]+)$/.exec(path);
    if (m) return router.push({ pathname: "/temples/[slug]", params: { slug: m[1]! } });
    const best = /^\/temples\/([a-z0-9-]+)\/best-time-to-visit$/.exec(path);
    if (best) return router.push({ pathname: "/best-time/[slug]", params: { slug: best[1]! } });
    if (path === "/trip-planner") {
      const qs = new URLSearchParams(a.href.split("?")[1] ?? "");
      return router.push({
        pathname: "/trip",
        params: Object.fromEntries(
          ["temples", "from", "to", "party", "pace", "start", "end"].flatMap((k) =>
            qs.get(k) ? [[k, qs.get(k)!]] : [],
          ),
        ),
      });
    }
    if (path === "/book") {
      const slot = new URLSearchParams(a.href.split("?")[1] ?? "").get("slot");
      if (slot) return router.push({ pathname: "/book", params: { slot } });
    }
    if (path === "/festivals") return router.push("/festivals");
    if (path === "/my-yatra") return router.push("/my-yatra");
    if (path === "/bookings") return router.push("/bookings");
  };

  const text = (size: number, extra: object = {}) => ({
    color: c.text,
    fontSize: size,
    lineHeight: Math.round(size * 1.5),
    ...extra,
  });
  const quick = temple
    ? ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.t${n}` as MessageKey, { temple: temple.name }))
    : ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.q${n}` as MessageKey));

  const bubble = { borderRadius: radius.lg, paddingHorizontal: space.lg, paddingVertical: space.md };
  return (
    <View
      ref={frame}
      testID="narad-screen"
      style={{
        flex: 1,
        backgroundColor: c.background,
        paddingBottom: keyboard,
        width: "100%",
        maxWidth: 760,
        alignSelf: "center",
      }}
    >
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ padding: space.lg, gap: space.lg, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (turns.length > 0)
            scroller.current?.scrollTo({ y: Math.max(0, lastY.current - space.lg), animated: false });
        }}
      >
        {saved && (!turns.length || params.yatra) && ((!temple && !trip) || params.yatra) && (
          <Card>
            <Heading level={2}>{t("yatra.title")}</Heading>
            <Small>{t("yatra.local")}</Small>
            {journeyQuestions.map((k) => (
              <Pressable
                accessibilityRole="button"
                key={k}
                disabled={busy}
                style={{
                  minHeight: 48,
                  justifyContent: "center",
                  paddingVertical: space.sm,
                  borderTopWidth: 1,
                  borderColor: c.border,
                }}
                onPress={() => void ask(t(`yatra.ask.${k}`), true)}
              >
                <Text style={{ fontWeight: "600", color: c.primary, fontSize: 16 }}>
                  {t(`yatra.ask.${k}`)} ↗
                </Text>
              </Pressable>
            ))}
          </Card>
        )}
        {!turns.length ? (
          <NaradStart
            temple={temple}
            trip={trip}
            names={names}
            questions={temple ? quick : [t("narad.example"), ...quick]}
            pick={() => setPicking(true)}
            ask={(q) => void ask(q, true)}
          />
        ) : (
          turns.map((turn) => (
            <View
              key={turn.id}
              onLayout={(e) => {
                if (turn === turns.at(-1)) {
                  lastY.current = e.nativeEvent.layout.y;
                  scroller.current?.scrollTo({ y: Math.max(0, lastY.current - space.lg), animated: false });
                }
              }}
              style={{ gap: space.md }}
            >
              <View
                style={{ ...bubble, alignSelf: "flex-end", maxWidth: "85%", backgroundColor: c.surfaceMuted }}
              >
                <Text style={text(15)}>{turn.question}</Text>
              </View>
              {!turn.reply && !turn.error && <Small>{t("narad.asking")}</Small>}
              {turn.error && (
                <>
                  <Notice tone="error">{t("narad.error")}</Notice>
                  <Button
                    kind="secondary"
                    label={t("common.retry")}
                    onPress={() => void ask(turn.question, true)}
                  />
                </>
              )}
              {turn.reply && (
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: c.primary,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <VeenaIcon color={c.onPrimary} size={18} />
                  </View>
                  <View style={{ flex: 1, gap: space.sm }}>
                    <Text
                      accessibilityRole="header"
                      style={text(13, { fontWeight: "600", color: c.textMuted })}
                    >
                      {t("narad.reply")}
                    </Text>
                    <Text selectable accessibilityLiveRegion="polite" style={text(16)}>
                      {turn.reply.answer}
                    </Text>
                    {turn.reply.aiStatus && (
                      <Small>
                        {t(turn.reply.aiStatus === "assisted" ? "guide.assisted" : "guide.fallback")}
                      </Small>
                    )}

                    {turn.reply.trip && !turn.reply.trip.pendingDate && (
                      <View
                        style={{
                          gap: space.sm,
                          padding: space.md,
                          borderWidth: 1,
                          borderColor: c.primary,
                          borderRadius: 12,
                        }}
                      >
                        <Text style={text(16, { fontWeight: "700", color: c.primary })}>
                          {t("narad.trip")} · {formatDate(turn.reply.trip.from, locale)}
                          {turn.reply.trip.to && " – " + formatDate(turn.reply.trip.to, locale)}
                        </Text>
                        <Text style={text(15)}>
                          {t("trip.smart.party")} · {turn.reply.trip.party} ·{" "}
                          {t(`trip.smart.${turn.reply.trip.pace}`)} · {turn.reply.trip.start} –{" "}
                          {turn.reply.trip.end} IST
                        </Text>
                        <Small>{t("narad.memory")}</Small>
                        {turn === turns.at(-1) &&
                          !turn.reply.actions.some((a) => a.href === "/my-yatra") &&
                          turn.reply.actions.some((a) => a.kind === "trip") && (
                            <View>
                              <Text style={text(15, { fontWeight: "600" })}>{t("narad.pack")}</Text>
                              {(
                                [
                                  "narad.calendar",
                                  "narad.clothing",
                                  "narad.save",
                                  ...(turn.reply.trip.family || turn.reply.trip.pace === "relaxed"
                                    ? ["narad.rest"]
                                    : []),
                                ] as MessageKey[]
                              ).map((k) => (
                                <Pressable
                                  key={k}
                                  accessibilityRole="checkbox"
                                  aria-checked={done.includes(k)}
                                  accessibilityState={{ checked: done.includes(k) }}
                                  onPress={() => toggleItem(k)}
                                  style={{ minHeight: 48, justifyContent: "center" }}
                                >
                                  <Text style={text(14)}>
                                    {done.includes(k) ? "☑ " : "☐ "}
                                    {t(k)}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                          )}
                      </View>
                    )}
                    {turn.reply.sections
                      .filter(
                        (x) =>
                          !(x.lines.length === 1 && !x.source && turn.reply!.answer.includes(x.lines[0]!)),
                      )
                      .map((x, i) => (
                        <View
                          key={i}
                          style={{
                            gap: 4,
                            padding: space.md,
                            borderRadius: radius.md,
                            backgroundColor: c.surface,
                            borderWidth: 1,
                            borderColor: x.tone === "notice" ? c.warning : c.border,
                          }}
                        >
                          <Text
                            accessibilityRole="header"
                            style={text(12, { fontWeight: "700", color: c.textMuted })}
                          >
                            {x.title.toUpperCase()}
                          </Text>
                          {x.lines.map((line, j) => (
                            <Text key={j} style={text(14)}>
                              • {line}
                            </Text>
                          ))}
                          {x.source && <ReplySource source={x.source} browse={browse} />}
                        </View>
                      ))}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                      {turn.reply.actions
                        .filter(
                          (a) =>
                            a.href === "/my-yatra" ||
                            !!sourceLink(a.href) ||
                            /^\/(temples\/|festivals|bookings|trip-planner|book\?)/.test(a.href),
                        )
                        .map((a) => (
                          <Pressable
                            key={a.href}
                            accessibilityRole="link"
                            onPress={() => open(a)}
                            style={{
                              minHeight: 48,
                              paddingHorizontal: space.md,
                              borderRadius: 999,
                              justifyContent: "center",
                              backgroundColor:
                                a.kind === "book" || a.kind === "official" ? c.primary : c.surface,
                              borderWidth: 1,
                              borderColor: a.kind === "book" || a.kind === "official" ? c.primary : c.border,
                            }}
                          >
                            <Text
                              style={text(13, {
                                fontWeight: "600",
                                color: a.kind === "book" || a.kind === "official" ? c.onPrimary : c.text,
                              })}
                            >
                              {a.label}
                            </Text>
                          </Pressable>
                        ))}
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => read(turn)}
                        style={{
                          minHeight: 48,
                          paddingHorizontal: space.md,
                          borderRadius: 999,
                          justifyContent: "center",
                        }}
                      >
                        <Text style={text(13, { fontWeight: "600", color: c.textMuted })}>
                          🔊 {speaking === turn.id ? t("narad.stopReading") : t("narad.readAloud")}
                        </Text>
                      </Pressable>
                    </View>
                    {turn === turns.at(-1) && turn.reply.temple && (
                      <SaveTemple slug={turn.reply.temple.slug} name={turn.reply.temple.name} />
                    )}
                    {turn === turns.at(-1) && turn.reply.suggestions.length > 0 && (
                      <View style={{ gap: space.xs }}>
                        <Small>{t("narad.followUp")}</Small>
                        {turn.reply.suggestions.map((q) => (
                          <Pressable
                            key={q}
                            accessibilityRole="button"
                            onPress={() => void ask(q, true)}
                            style={{
                              minHeight: 48,
                              justifyContent: "center",
                              paddingHorizontal: space.md,
                              borderRadius: radius.md,
                              borderWidth: 1,
                              borderColor: c.border,
                              backgroundColor: c.surface,
                            }}
                          >
                            <Text style={text(14)}>{q}</Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: space.md,
          paddingTop: space.sm,
          paddingBottom: space.sm + insets.bottom,
          gap: space.xs,
          backgroundColor: c.background,
          borderTopWidth: 1,
          borderColor: c.border,
        }}
      >
        {picking && (
          <TemplePicker
            close={() => setPicking(false)}
            choose={(x) => {
              setPicking(false);
              setTemple(x);
            }}
          />
        )}
        {privacy && (
          <Modal visible onRequestClose={() => setPrivacy(false)}>
            <Screen topInset>
              <View style={{ width: "100%", maxWidth: 660, alignSelf: "center", gap: space.lg }}>
                <Button kind="secondary" label={t("common.close")} onPress={() => setPrivacy(false)} />
                <Heading level={1}>{t("guide.settings")}</Heading>
                <Pressable
                  accessibilityRole="switch"
                  aria-checked={autoSpeak}
                  accessibilityState={{ checked: autoSpeak }}
                  onPress={() => {
                    if (autoSpeak) void Speech.stop();
                    setAutoSpeak(!autoSpeak);
                  }}
                  style={{
                    alignSelf: "flex-start",
                    minHeight: 48,
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: autoSpeak ? c.primary : c.surface,
                  }}
                >
                  <Text style={text(14, { color: autoSpeak ? c.onPrimary : c.primary })}>
                    {autoSpeak ? "✓ " : ""}
                    {t("narad.autoSpeak")}
                  </Text>
                </Pressable>

                {available && (
                  <Card>
                    <Heading level={2}>{t(allowAi ? "guide.ai" : "guide.local")}</Heading>
                    <Small>{t("narad.disclose")}</Small>
                    <Button
                      disabled={busy || saving}
                      kind="secondary"
                      label={t(allowAi ? "narad.disable" : "narad.enable")}
                      onPress={async () => {
                        setSaving(true);
                        setSaveError(false);
                        try {
                          await store.setJson("mds-narad-local", allowAi);
                          setAllowAi(!allowAi);
                        } catch {
                          setSaveError(true);
                        } finally {
                          setSaving(false);
                        }
                      }}
                    />
                    {saveError && <Notice tone="error">{t("guide.error")}</Notice>}
                  </Card>
                )}
                <Small>{t("narad.honesty")}</Small>
              </View>
            </Screen>
          </Modal>
        )}
        {turns.length > 0 && trip && !trip.pendingDate && !temple && (
          <Small>
            {t("narad.trip")} · {formatDate(trip.from, locale)} · {t("trip.smart.party")} {trip.party} ·{" "}
            {t(`trip.smart.${trip.pace}`)}
          </Small>
        )}
        {temple && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Small style={{ flex: 1 }}>{t("narad.aboutTemple", { temple: temple.name })}</Small>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={{ maxWidth: "52%", minHeight: 48, justifyContent: "center" }}
              onPress={() => {
                setTemple(null);
                setTrip(undefined);
                setDone([]);
              }}
            >
              <Text style={text(13, { color: c.primary, fontWeight: "600" })}>{t("narad.anyTemple")}</Text>
            </Pressable>
          </View>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPrivacy(true)}
            style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
          >
            <Text style={text(13, { color: c.primary, fontWeight: "600" })}>
              {t("guide.settings")}
              {available ? " · " + t(allowAi ? "guide.ai" : "guide.local") : ""}
            </Text>
          </Pressable>
          {(turns.length > 0 || trip) && (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              style={{ minHeight: 48, maxWidth: "42%", justifyContent: "center" }}
              onPress={reset}
            >
              <Text style={text(14, { color: c.primary, fontWeight: "600" })}>{t("narad.clear")}</Text>
            </Pressable>
          )}
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: space.sm,
            backgroundColor: c.surface,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: c.border,
            padding: 6,
          }}
        >
          <VoiceButton
            disabled={busy}
            onText={(text) => {
              setVoiceProblem(null);
              setQuestion(text);
            }}
            onFinal={(text) => void ask(text)}
            onProblem={setVoiceProblem}
          />
          <TextInput
            accessibilityLabel={t("narad.inputLabel")}
            value={question}
            onChangeText={setQuestion}
            placeholder={t("narad.placeholder")}
            placeholderTextColor={c.textMuted}
            multiline
            maxLength={500}
            returnKeyType="send"
            submitBehavior="submit"
            onSubmitEditing={() => void ask(question)}
            style={{
              ...text(15),
              flex: 1,
              maxHeight: 120,
              minHeight: 48,
              paddingHorizontal: space.md,
              paddingVertical: 8,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("narad.ask")}
            accessibilityState={{ disabled: busy || !question.trim() }}
            disabled={busy || !question.trim()}
            onPress={() => void ask(question)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.primary,
              opacity: busy || !question.trim() ? 0.4 : 1,
            }}
          >
            <Text style={{ color: c.onPrimary, fontSize: 18, fontWeight: "700" }}>↑</Text>
          </Pressable>
        </View>
        {linkError && <Small>{t("common.networkError")}</Small>}
        {voiceProblem && (
          <Text style={text(13, { color: c.danger, textAlign: "center" })}>{voiceProblem}</Text>
        )}
        {!keyboard && (
          <Text style={text(12, { color: c.textMuted, textAlign: "center" })}>{t("narad.honesty")}</Text>
        )}
      </View>
    </View>
  );
}
function ReplySource({
  source,
  browse,
}: {
  source: NonNullable<NaradReply["sections"][number]["source"]>;
  browse: (url: string) => Promise<void>;
}) {
  const { t, locale } = useI18n(),
    c = useColors();
  const url = sourceLink(source.url);
  const caption =
    t("festivals.source", { title: source.title }) +
    (source.verifiedAt
      ? " · " + t("festivals.checked", { date: formatDate(source.verifiedAt, locale) })
      : "");
  if (!url) return <Small>{caption}</Small>;
  return (
    <Pressable
      accessibilityRole="link"
      style={{ minHeight: 48, justifyContent: "center" }}
      onPress={() => void browse(url)}
    >
      <Small style={{ color: c.primary, textDecorationLine: "underline" }}>{caption}</Small>
    </Pressable>
  );
}
