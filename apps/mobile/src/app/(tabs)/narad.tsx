import type { NaradAction, NaradReply } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import * as Speech from "expo-speech";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { VeenaIcon } from "@/components/icons";
import { Button, Card, Notice, Screen, Small } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { store } from "@/lib/storage";
import { radius, space, TOUCH, useColors } from "@/lib/theme";

const SCALES = [1, 1.2, 1.45] as const;
const SIZE_KEY = "narad.textSize";

interface Turn {
  id: number;
  question: string;
  reply?: NaradReply;
  error?: boolean;
}

/** Narad ji on phones: big text (adjustable), big buttons, answers read aloud. */
export default function NaradScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const params = useLocalSearchParams<{ temple?: string; templeName?: string }>();
  const [temple, setTemple] = useState<{ slug: string; name: string } | null>(null);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [scaleIdx, setScaleIdx] = useState(1);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const s = SCALES[scaleIdx]!;

  useEffect(() => {
    void store
      .getJson<number>(SIZE_KEY)
      .then((v) => typeof v === "number" && v >= 0 && v < 3 && setScaleIdx(v));
    return () => void Speech.stop();
  }, []);
  useEffect(() => {
    if (params.temple && params.templeName) setTemple({ slug: params.temple, name: params.templeName });
  }, [params.temple, params.templeName]);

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
          body: { question: q, locale, ...(temple ? { temple: temple.slug } : {}) },
        });
        if (!data) throw new Error("no answer");
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply: data } : x)));
        if (data.temple) setTemple(data.temple);
      } catch {
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, error: true } : x)));
      } finally {
        setBusy(false);
      }
    },
    [busy, locale, temple],
  );

  const read = (turn: Turn) => {
    void Speech.stop();
    if (speaking === turn.id || !turn.reply) {
      setSpeaking(null);
      return;
    }
    const r = turn.reply;
    const text = [r.answer, ...r.sections.flatMap((x) => [x.title, ...x.lines])].join(". ");
    setSpeaking(turn.id);
    Speech.speak(text, {
      language: r.locale === "hi" ? "hi-IN" : "en-IN",
      rate: 0.9,
      onDone: () => setSpeaking(null),
      onStopped: () => setSpeaking(null),
      onError: () => setSpeaking(null),
    });
  };

  const open = (a: NaradAction) => {
    const path = a.href.split("#")[0]!;
    if (!path.startsWith("/")) return void Linking.openURL(a.href);
    const m = /^\/temples\/([a-z0-9-]+)$/.exec(path);
    if (m) return router.push({ pathname: "/temples/[slug]", params: { slug: m[1]! } });
    if (path === "/festivals") return router.push("/festivals");
    if (path === "/bookings") return router.push("/bookings");
  };

  const text = (size: number, extra: object = {}) => ({
    color: c.text,
    fontSize: size * s,
    lineHeight: size * s * 1.45,
    ...extra,
  });
  const quick = temple
    ? ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.t${n}` as MessageKey, { temple: temple.name }))
    : ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.q${n}` as MessageKey));

  return (
    <Screen testID="narad-screen">
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <VeenaIcon color={c.primary} size={44} />
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={text(26, { fontWeight: "700" })}>
            {t("narad.title")}
          </Text>
          <Text style={{ color: c.primary, fontWeight: "600" }}>{t("narad.tagline")}</Text>
        </View>
      </View>
      <Text style={text(17)}>{t("narad.intro")}</Text>
      <Small>{t("narad.honesty")}</Small>

      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
        accessibilityRole="radiogroup"
        accessibilityLabel={t("narad.textSize")}
      >
        <Small>{t("narad.textSize")}:</Small>
        {SCALES.map((_, i) => (
          <Pressable
            key={i}
            accessibilityRole="radio"
            accessibilityState={{ checked: scaleIdx === i }}
            accessibilityLabel={t(`narad.size.${i}` as MessageKey)}
            onPress={() => {
              setScaleIdx(i);
              void store.setJson(SIZE_KEY, i);
            }}
            style={{
              minWidth: TOUCH,
              minHeight: TOUCH,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: scaleIdx === i ? c.primary : c.border,
              backgroundColor: scaleIdx === i ? c.primary : c.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: scaleIdx === i ? c.onPrimary : c.text,
                fontWeight: "700",
                fontSize: [15, 19, 24][i],
              }}
            >
              A
            </Text>
          </Pressable>
        ))}
      </View>

      {temple && (
        <Card>
          <Text style={text(16, { fontWeight: "600" })}>
            {t("narad.aboutTemple", { temple: temple.name })}
          </Text>
          <Button kind="secondary" label={t("narad.anyTemple")} onPress={() => setTemple(null)} />
        </Card>
      )}

      {turns.map((turn) => (
        <View key={turn.id} style={{ gap: space.sm }}>
          <View
            style={{
              alignSelf: "flex-end",
              maxWidth: "90%",
              backgroundColor: c.surface,
              borderRadius: radius.lg,
              padding: space.md,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Small>{t("narad.you")}</Small>
            <Text style={text(16)}>{turn.question}</Text>
          </View>
          {!turn.reply && !turn.error && <Small>{t("narad.asking")}</Small>}
          {turn.error && (
            <>
              <Notice tone="error">{t("narad.error")}</Notice>
              <Button kind="secondary" label={t("common.retry")} onPress={() => void ask(turn.question)} />
            </>
          )}
          {turn.reply && (
            <Card style={{ borderColor: c.primary, gap: space.md }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text accessibilityRole="header" style={{ color: c.primary, fontWeight: "700" }}>
                  {t("narad.reply")}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => read(turn)}
                  style={{
                    minHeight: TOUCH,
                    paddingHorizontal: space.md,
                    justifyContent: "center",
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                  }}
                >
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {speaking === turn.id ? t("narad.stopReading") : t("narad.readAloud")}
                  </Text>
                </Pressable>
              </View>
              <Text style={text(17, { fontWeight: "600" })}>{turn.reply.answer}</Text>
              {turn.reply.sections
                .filter(
                  (x) => !(x.lines.length === 1 && !x.source && turn.reply!.answer.includes(x.lines[0]!)),
                )
                .map((x, i) => (
                  <View
                    key={i}
                    style={{
                      gap: space.xs,
                      padding: space.md,
                      borderRadius: radius.md,
                      backgroundColor: c.background,
                      borderWidth: x.tone === "notice" ? 1 : 0,
                      borderColor: c.warning,
                    }}
                  >
                    <Text accessibilityRole="header" style={text(16, { fontWeight: "700" })}>
                      {x.tone === "notice" ? "⚠ " : ""}
                      {x.title}
                    </Text>
                    {x.lines.map((line, j) => (
                      <Text key={j} style={text(16)}>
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
              {turn.reply.actions
                .filter((a) => !a.href.startsWith("/") || /^\/(temples\/|festivals|bookings)/.test(a.href))
                .map((a) => (
                  <Button
                    key={a.href}
                    kind={a.kind === "book" || a.kind === "official" ? "primary" : "secondary"}
                    label={a.label}
                    onPress={() => open(a)}
                  />
                ))}
              {turn === turns.at(-1) &&
                turn.reply.suggestions.map((q) => (
                  <Pressable
                    key={q}
                    accessibilityRole="button"
                    onPress={() => void ask(q)}
                    style={{
                      minHeight: TOUCH,
                      justifyContent: "center",
                      paddingHorizontal: space.md,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: c.primary,
                    }}
                  >
                    <Text style={text(15, { color: c.primary, fontWeight: "600" })}>{q}</Text>
                  </Pressable>
                ))}
            </Card>
          )}
        </View>
      ))}

      <Card>
        <Text style={text(16, { fontWeight: "600" })} nativeID="narad-q">
          {t("narad.inputLabel")}
        </Text>
        <TextInput
          accessibilityLabel={t("narad.inputLabel")}
          accessibilityLabelledBy="narad-q"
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
            ...text(17),
            minHeight: 64,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: radius.md,
            padding: space.md,
            backgroundColor: c.background,
          }}
        />
        <Button
          label={t("narad.ask")}
          busy={busy}
          disabled={!question.trim()}
          onPress={() => void ask(question)}
        />
        <Small>{t("narad.voiceNoteMobile")}</Small>
      </Card>

      {turns.length === 0 && (
        <View style={{ gap: space.sm }}>
          <Text accessibilityRole="header" style={text(16, { fontWeight: "600" })}>
            {t("narad.quickTitle")}
          </Text>
          {quick.map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              onPress={() => void ask(q)}
              style={{
                minHeight: 56,
                justifyContent: "center",
                paddingHorizontal: space.lg,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: c.border,
                backgroundColor: c.surface,
              }}
            >
              <Text style={text(16, { fontWeight: "500" })}>› {q}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {turns.length > 0 && <Button kind="secondary" label={t("narad.clear")} onPress={() => setTurns([])} />}
    </Screen>
  );
}
