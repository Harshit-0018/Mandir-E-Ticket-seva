import { useDiscovery } from "@/components/discovery";
import type { NaradAction, NaradReply } from "@mds/contracts";
import { type MessageKey, SPEECH_LANG } from "@mds/i18n";
import * as Speech from "expo-speech";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VeenaIcon } from "@/components/icons";
import { Button, Notice, Small, Text } from "@/components/ui";
import { VoiceButton } from "@/components/voice-button";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useKeyboardOverlap } from "@/lib/keyboard";
import { store } from "@/lib/storage";
import { api } from "@/lib/session";
import { radius, space, useColors, withFont } from "@/lib/theme";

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
  const params = useLocalSearchParams<{ temple?: string; templeName?: string }>();
  const [temple, setTemple] = useState<{ slug: string; name: string } | null>(null);
  const [question, setQuestion] = useState("");
  const [trip, setTrip] = useState<NaradReply["trip"]>();
  const [turns, setTurns] = useState<Turn[]>([]);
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
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  // The question box sits at the bottom: when the keyboard opens, lift it by exactly the part it would cover.
  const frame = useRef<ComponentRef<typeof View>>(null);
  const keyboard = useKeyboardOverlap(frame);
  useEffect(() => {
    if (keyboard > 0) setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
  }, [keyboard]);
  const insets = useSafeAreaInsets();

  useEffect(() => () => void Speech.stop(), []);
  useEffect(() => {
    if (params.temple && params.templeName) {
      setTrip(undefined);
      setTemple({ slug: params.temple, name: params.templeName });
    }
  }, [params.temple, params.templeName]);

  const [done, setDone] = useState<MessageKey[]>([]);
  const { handoff, setHandoff } = useDiscovery();
  useEffect(() => {
    if (!handoff || busy) return;
    setTemple(null);
    setTrip(handoff);
    setDone([]);
    setQuestion((current) => current || t("discover.prompt"));
    setHandoff(undefined);
  }, [handoff, busy, t, setHandoff]);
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
    async (text: string) => {
      const q = text.trim().slice(0, 500);
      if (!q || busy) return;
      const id = Date.now();
      setTurns((prev) => [...prev, { id, question: q }]);
      setQuestion("");
      setBusy(true);
      try {
        const { data } = await api.POST("/v1/assistant/ask", {
          body: {
            question: q,
            ...(allowAi ? { allowAi: true } : {}),
            locale,
            ...(trip ? { trip } : {}),
            ...(temple ? { temple: temple.slug } : {}),
          },
        });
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
        setBusy(false);
      }
    },
    [busy, locale, temple, trip, allowAi, autoSpeak, read],
  );

  const open = (a: NaradAction) => {
    const path = a.href.split(/[?#]/)[0]!;
    if (!path.startsWith("/")) return void Linking.openURL(a.href);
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

  const bubble = { borderRadius: 20, paddingHorizontal: space.lg, paddingVertical: space.md };
  return (
    <View
      ref={frame}
      testID="narad-screen"
      style={{ flex: 1, backgroundColor: c.background, paddingBottom: keyboard }}
    >
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ padding: space.lg, gap: space.lg, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => turns.length && scroller.current?.scrollToEnd({ animated: true })}
      >
        <Pressable
          accessibilityRole="switch"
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
        {turns.length === 0 ? (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              gap: space.md,
              paddingVertical: space.xl,
            }}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: c.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <VeenaIcon color={c.onPrimary} size={40} />
            </View>
            <Text
              accessibilityRole="header"
              style={withFont(
                { color: c.text, fontSize: 28, lineHeight: 34, fontWeight: "700", textAlign: "center" },
                "display",
              )}
            >
              {t("narad.tagline")}
            </Text>
            <Text style={text(15, { color: c.textMuted, textAlign: "center" })}>{t("narad.intro")}</Text>
            <View style={{ alignSelf: "stretch", gap: space.sm, marginTop: space.sm }}>
              {(temple ? quick : [t("narad.example"), ...quick]).map((q) => (
                <Pressable
                  key={q}
                  accessibilityRole="button"
                  onPress={() => void ask(q)}
                  style={{
                    minHeight: 48,
                    justifyContent: "center",
                    paddingHorizontal: space.lg,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    backgroundColor: c.surface,
                  }}
                >
                  <Text style={text(14, { fontWeight: "500" })}>{q}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          turns.map((turn) => (
            <View key={turn.id} style={{ gap: space.md }}>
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
                    onPress={() => void ask(turn.question)}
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
                    <Text style={text(15)}>{turn.reply.answer}</Text>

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
                        {turn === turns.at(-1) && turn.reply.actions.some((a) => a.kind === "trip") && (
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
                          {x.source && (
                            <Small>
                              {t("festivals.source", { title: x.source.title })}
                              {x.source.verifiedAt
                                ? ` · ${t("festivals.checked", { date: formatDate(x.source.verifiedAt, locale) })}`
                                : ""}
                            </Small>
                          )}
                        </View>
                      ))}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                      {turn.reply.actions
                        .filter(
                          (a) =>
                            !a.href.startsWith("/") ||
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
                    {turn === turns.at(-1) && turn.reply.suggestions.length > 0 && (
                      <View style={{ gap: space.xs }}>
                        <Small>{t("narad.followUp")}</Small>
                        {turn.reply.suggestions.map((q) => (
                          <Pressable
                            key={q}
                            accessibilityRole="button"
                            onPress={() => void ask(q)}
                            style={{
                              minHeight: 44,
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
        {available && (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: privacy }}
              onPress={() => setPrivacy(!privacy)}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={text(14, { color: c.primary })}>
                {t(allowAi ? "narad.ai" : "narad.local")} {privacy ? "−" : "+"}
              </Text>
            </Pressable>
            {privacy && (
              <>
                <Small>{t("narad.disclose")}</Small>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setAllowAi(!allowAi);
                    void store.setJson("mds-narad-local", allowAi).catch(() => {});
                  }}
                  style={{ minHeight: 48, justifyContent: "center" }}
                >
                  <Text style={text(15, { color: c.primary })}>
                    {t(allowAi ? "narad.disable" : "narad.enable")}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        )}
        {trip && !trip.pendingDate && !temple && (
          <View style={{ gap: space.xs }}>
            <Small>
              {t("narad.trip")} · {formatDate(trip.from, locale)} · {t("trip.smart.party")} {trip.party} ·{" "}
              {t(`trip.smart.${trip.pace}`)}
            </Small>
          </View>
        )}
        {temple && (
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm }}>
            <Small>{t("narad.aboutTemple", { temple: temple.name })}</Small>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setTemple(null);
                setTrip(undefined);
              }}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={text(13, { color: c.primary, fontWeight: "600" })}>{t("narad.anyTemple")}</Text>
            </Pressable>
            {turns.length > 0 && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  void Speech.stop();
                  setDone([]);
                  setTurns([]);
                  setTrip(undefined);
                  setTemple(null);
                  setQuestion("");
                }}
                style={{ minHeight: 48, justifyContent: "center", marginLeft: "auto" }}
              >
                <Text style={text(13, { color: c.primary, fontWeight: "600" })}>{t("narad.clear")}</Text>
              </Pressable>
            )}
          </View>
        )}
        {!temple && turns.length > 0 && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              void Speech.stop();
              setDone([]);
              setTurns([]);
              setTrip(undefined);
              setTemple(null);
              setQuestion("");
            }}
            style={{ minHeight: 48, justifyContent: "center", alignSelf: "flex-end" }}
          >
            <Text style={text(13, { color: c.primary, fontWeight: "600" })}>{t("narad.clear")}</Text>
          </Pressable>
        )}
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
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.primary,
              opacity: busy || !question.trim() ? 0.4 : 1,
            }}
          >
            <Text style={{ color: c.onPrimary, fontSize: 18, fontWeight: "700" }}>↑</Text>
          </Pressable>
        </View>
        {voiceProblem && (
          <Text style={text(13, { color: c.danger, textAlign: "center" })}>{voiceProblem}</Text>
        )}
        <Text style={text(11, { color: c.textMuted, textAlign: "center" })}>{t("narad.honesty")}</Text>
      </View>
    </View>
  );
}
