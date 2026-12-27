"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRoute } from "./yatra";
import { journeyIntent, journeyQuestions, journeyAnswer, type NaradReply } from "@mds/contracts";
import { type MessageKey, SPEECH_LANG } from "@mds/i18n";
import { Alert, Button, Spinner, cx } from "@mds/ui-web";
import { api } from "@/lib/client";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { NaradIcon } from "./narad-icon";

// ---- Browser speech APIs (feature-detected; not every browser has them) ----
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;
function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface Turn {
  id: number;
  question: string;
  reply?: NaradReply;
  error?: boolean;
}

/** Narad ji conversation, laid out like a chat app: messages, then a composer pinned to the bottom. */
export function NaradChat({
  temple: initialTemple,
  initialTrip,
  initialQuestion,
}: {
  temple: { slug: string; name: string } | null;
  initialTrip?: NaradReply["trip"];
  initialQuestion?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const { route } = useRoute();
  const lp = useLocalePath();
  const [temple, setTemple] = useState(initialTemple);
  const [question, setQuestion] = useState("");
  const [trip, setTrip] = useState<NaradReply["trip"]>(initialTrip);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [available, setAvailable] = useState(false);
  const [allowAi, setAllowAi] = useState(false);
  useEffect(() => {
    void api
      .GET("/v1/assistant/capabilities")
      .then(({ data }) => {
        if (data?.cloudflare) {
          setAvailable(true);
          try {
            setAllowAi(localStorage.getItem("mds-narad-local") !== "true");
          } catch {
            /* Keep processing local when storage is inaccessible. */
          }
        }
      })
      .catch(() => {});
  }, []);
  const [busy, setBusy] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const nextId = useRef(1);
  const asked = useRef(false);
  const focusId = useRef<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setCanListen(Boolean(recognitionCtor()));
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      recognition.current?.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const [done, setDone] = useState<MessageKey[]>([]);
  const toggleItem = (key: MessageKey) =>
    setDone((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  const [autoSpeak, setAutoSpeak] = useState(false);
  const readAloud = useCallback(
    (turn: Turn) => {
      if (!turn.reply || !("speechSynthesis" in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      if (speaking === turn.id) {
        setSpeaking(null);
        return;
      }
      const r = turn.reply;
      const spoken = r.sections.filter(
        (s) => !(s.lines.length === 1 && !s.source && r.answer.includes(s.lines[0]!)),
      );
      const text = [r.answer, ...spoken.flatMap((s) => [s.title, ...s.lines])].join(". \n");
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SPEECH_LANG[r.locale];
      const voice =
        synth.getVoices().find((v) => v.lang === u.lang) ??
        synth.getVoices().find((v) => v.lang.startsWith(r.locale));
      if (voice) u.voice = voice;
      u.rate = 0.9; // a little slower, easier to follow
      u.onend = () => setSpeaking(null);
      u.onerror = () => setSpeaking(null);
      setSpeaking(turn.id);
      synth.speak(u);
    },
    [speaking],
  );
  const ask = useCallback(
    async (text: string, automatic = false) => {
      const q = text.trim().slice(0, 500);
      if (!q || busy) return;
      const id = nextId.current++;
      setTurns((prev) => [...prev, { id, question: q }]);
      setQuestion("");
      setBusy(true);
      try {
        const kind =
          !automatic && (route || journeyQuestions.some((k) => q === t(`yatra.ask.${k}`)))
            ? journeyIntent(q, t)
            : undefined;
        if (kind) {
          const reply = journeyAnswer(kind, route, Date.now(), {
            t,
            locale,
            date: (d) => formatDate(d, locale),
            time: formatTime,
            stamp: (d) => formatDateTime(d, locale),
          });
          setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply } : x)));
          if (autoSpeak) readAloud({ id, question: q, reply });
          return;
        }
        const { data, error } = await api.POST("/v1/assistant/ask", {
          body: {
            question: q,
            ...(allowAi && !automatic ? { allowAi: true } : {}),
            locale,
            ...(trip ? { trip } : {}),
            ...(temple ? { temple: temple.slug } : {}),
          },
        });
        if (error || !data) throw new Error("ask failed");
        const reply = data as NaradReply;
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply } : x)));
        // A temple named in the question becomes the context for follow-ups ("and the crowd?").
        if (autoSpeak && !automatic) readAloud({ id, question: q, reply });
        if (reply.trip) {
          if (trip?.from !== reply.trip.from || trip.temples.join() !== reply.trip.temples.join())
            setDone([]);
          setTrip(reply.trip);
          setTemple(null);
        } else if (reply.temple) {
          if (trip && !trip.temples.includes(reply.temple.slug)) setTrip(undefined);
          setTemple(reply.temple);
        }
      } catch {
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, error: true } : x)));
      } finally {
        focusId.current = id;
        setBusy(false);
      }
    },
    [busy, locale, temple, trip, allowAi, autoSpeak, readAloud, route, t],
  );

  // Ask the question from the link (?q=) once.
  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      void ask(initialQuestion, true);
    }
  }, [ask, initialQuestion]);

  // Move focus to the newest answer so screen-reader and keyboard users land on it.
  useEffect(() => {
    if (focusId.current === null) return;
    document.getElementById(`narad-answer-${focusId.current}`)?.focus();
    focusId.current = null;
  }, [turns]);

  const listen = () => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    if (listening) {
      recognition.current?.stop();
      return;
    }
    if (canSpeak) window.speechSynthesis.cancel();
    setVoiceError(false);
    const r = new Ctor();
    r.lang = SPEECH_LANG[locale];
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript ?? "";
      if (heard.trim()) {
        setQuestion(heard);
        void ask(heard);
      }
    };
    r.onerror = () => setVoiceError(true);
    r.onend = () => setListening(false);
    recognition.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setVoiceError(true);
    }
  };

  const quick = temple
    ? ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.t${n}` as MessageKey, { temple: temple.name }))
    : ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.q${n}` as MessageKey));
  const last = turns.at(-1);

  return (
    <div className="flex min-h-[calc(100dvh-4.5rem)] flex-col">
      <div className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <h1 className="flex items-center gap-2.5 font-serif text-xl">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-on-primary">
              <NaradIcon className="size-5" />
            </span>
            {t("narad.title")}
          </h1>
          {turns.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (canSpeak) window.speechSynthesis.cancel();
                setDone([]);
                setTurns([]);
                window.history.replaceState(null, "", window.location.pathname);
                setTrip(undefined);
                setTemple(null);
                setQuestion("");
              }}
              className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-muted"
            >
              <PlusIcon />
              {t("narad.clear")}
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4">
        {available && (
          <details className="border-b border-border text-sm text-text-muted">
            <summary className="min-h-12 cursor-pointer py-3">
              {t(allowAi ? "narad.ai" : "narad.local")}
            </summary>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
              <p className="max-w-xl">
                {t("narad.disclose")}{" "}
                <Link className="underline" href={lp("/privacy") + "#privacy-s6"}>
                  {t("privacy.title")}
                </Link>
              </p>
              <button
                type="button"
                disabled={busy || listening}
                className="min-h-12 rounded-md border border-border bg-surface px-4 font-semibold text-primary"
                onClick={() => {
                  setAllowAi(!allowAi);
                  try {
                    localStorage.setItem("mds-narad-local", String(allowAi));
                  } catch {
                    /* Keep the choice for this session. */
                  }
                }}
              >
                {t(allowAi ? "narad.disable" : "narad.enable")}
              </button>
            </div>
          </details>
        )}
        {route && !turns.length && !temple && !trip && (
          <section className="mt-5 rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <h2 className="font-serif text-2xl">{t("yatra.title")}</h2>
              <p className="text-sm text-text-muted">{t("yatra.local")}</p>
            </div>
            <div className="mt-3 grid gap-x-5 sm:grid-cols-2">
              {journeyQuestions.map((k) => (
                <button
                  type="button"
                  key={k}
                  disabled={busy || listening}
                  onClick={() => void ask(t(`yatra.ask.${k}`))}
                  className="flex min-h-12 items-center justify-between gap-2 border-t border-border py-3 text-left font-semibold text-primary hover:underline"
                >
                  {t(`yatra.ask.${k}`)}
                  <span aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {turns.length === 0 ? (
          <section
            aria-labelledby="narad-quick"
            className="flex flex-1 flex-col items-center justify-center gap-4 py-7 text-center"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-primary text-on-primary ring-1 ring-primary/40 ring-offset-4 ring-offset-background">
              <NaradIcon className="size-10" />
            </span>
            <div className="flex max-w-xl flex-col gap-2">
              <p className="eyebrow self-center">{t("web.naradEyebrow")}</p>
              <p className="display-title font-serif text-3xl leading-tight sm:text-4xl">
                {t("narad.tagline")}
              </p>
              <p className="text-base leading-7 text-text-muted">{t("narad.intro")}</p>
              <p className="text-xs text-text-muted">{t("narad.honesty")}</p>
            </div>
            {!temple && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void ask(t("narad.example"))}
                className="flex min-h-16 w-full items-center justify-between gap-4 rounded-lg bg-primary px-5 py-4 text-left font-medium text-on-primary shadow-sm hover:bg-primary-hover"
              >
                <span>{t("narad.example")}</span>
                <span aria-hidden="true" className="text-xl">
                  →
                </span>
              </button>
            )}
            <h2 id="narad-quick" className="sr-only">
              {t("narad.quickTitle")}
            </h2>
            <ul className="grid w-full gap-2 sm:grid-cols-2">
              {quick.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => void ask(q)}
                    disabled={busy}
                    className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-left text-sm font-medium transition-colors hover:border-primary/60 disabled:opacity-60"
                  >
                    <span>{q}</span>
                    <span aria-hidden="true" className="text-text-muted group-hover:text-primary">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <ol className="flex flex-col gap-8 py-8" aria-live="polite" aria-busy={busy}>
            {turns.map((turn) => (
              <li key={turn.id} className="flex flex-col gap-4">
                <div className="self-end max-w-[85%] rounded-lg bg-surface-muted px-5 py-3 text-base leading-7">
                  <p className="sr-only">{t("narad.you")}</p>
                  <p className="whitespace-pre-line">{turn.question}</p>
                </div>
                {!turn.reply && !turn.error && (
                  <p className="flex items-center gap-3 text-sm text-text-muted">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary text-on-primary">
                      <NaradIcon className="size-5" />
                    </span>
                    <Spinner /> {t("narad.asking")}
                  </p>
                )}
                {turn.error && (
                  <div
                    tabIndex={-1}
                    id={`narad-answer-${turn.id}`}
                    className="flex flex-col gap-3 outline-none"
                  >
                    <Alert tone="error">{t("narad.error")}</Alert>
                    <Button variant="secondary" className="w-fit" onClick={() => void ask(turn.question)}>
                      {t("common.retry")}
                    </Button>
                  </div>
                )}
                {turn.reply && (
                  <Answer
                    turn={turn}
                    reply={turn.reply}
                    canSpeak={canSpeak}
                    speaking={speaking === turn.id}
                    onRead={() => readAloud(turn)}
                    onAsk={(q) => void ask(q)}
                    done={done}
                    toggleItem={toggleItem}
                    showFollowUps={turn === last}
                    lp={lp}
                  />
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="sticky bottom-0 z-30 border-t border-border bg-background pt-3 pb-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 px-4">
          {temple && (
            <p className="flex flex-wrap items-center gap-2 self-start rounded-full bg-accent-soft px-3 py-1 text-sm">
              <span className="font-medium">{t("narad.aboutTemple", { temple: temple.name })}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTemple(null);
                  setTrip(undefined);
                }}
                className="min-h-12 text-primary underline underline-offset-4"
              >
                {t("narad.anyTemple")}
              </button>
            </p>
          )}
          {canSpeak && (
            <button
              type="button"
              aria-pressed={autoSpeak}
              onClick={() => {
                if (autoSpeak) window.speechSynthesis.cancel();
                setAutoSpeak(!autoSpeak);
              }}
              className={cx(
                "inline-flex min-h-12 items-center gap-2 self-start rounded-full border border-border px-4 text-sm font-medium",
                autoSpeak ? "bg-primary text-on-primary" : "bg-surface text-primary",
              )}
            >
              <SpeakerIcon />
              {t("narad.autoSpeak")}
              {autoSpeak ? " ✓" : ""}
            </button>
          )}
          <form
            className="flex items-end gap-2 rounded-lg border border-border bg-surface p-2 focus-within:border-primary"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(question);
            }}
          >
            <label htmlFor="narad-question" className="sr-only">
              {t("narad.inputLabel")}
            </label>
            <textarea
              id="narad-question"
              ref={inputRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(question);
                }
              }}
              rows={1}
              maxLength={500}
              placeholder={t("narad.placeholder")}
              className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-base leading-6 placeholder:truncate placeholder:text-text-muted focus:outline-none"
            />
            {canListen && (
              <button
                type="button"
                onClick={listen}
                aria-pressed={listening}
                aria-label={listening ? t("narad.stopListening") : t("narad.speak")}
                className={cx(
                  "flex size-12 shrink-0 items-center justify-center rounded-full",
                  listening ? "bg-danger text-white" : "text-text-muted hover:bg-surface-muted",
                )}
              >
                <MicIcon />
              </button>
            )}
            <button
              type="submit"
              aria-label={t("narad.ask")}
              disabled={busy || !question.trim()}
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-40"
            >
              {busy ? <Spinner /> : <SendIcon />}
            </button>
          </form>
          {listening && (
            <p role="status" className="text-sm font-semibold text-primary">
              {t("narad.listening")}
            </p>
          )}
          {voiceError && (
            <p role="alert" className="text-sm text-danger">
              {t("narad.voiceError")}
            </p>
          )}
          {turns.length > 0 && (
            <p className="text-center text-xs text-text-muted">
              {trip ? t("narad.memory") + " " : ""}
              {t("narad.honesty")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Answer({
  turn,
  reply,
  canSpeak,
  speaking,
  onRead,
  onAsk,
  done,
  toggleItem,
  showFollowUps,
  lp,
}: {
  turn: Turn;
  reply: NaradReply;
  canSpeak: boolean;
  speaking: boolean;
  onRead: () => void;
  onAsk: (q: string) => void;
  done: MessageKey[];
  toggleItem: (key: MessageKey) => void;
  showFollowUps: boolean;
  lp: (p: string) => string;
}) {
  const t = useT();
  const locale = useLocale();
  // A one-line section that only repeats the answer (e.g. "no crowd report") is shown once, as the answer.
  const repeats = (s: NaradReply["sections"][number]) =>
    s.lines.length === 1 && !s.source && reply.answer.includes(s.lines[0]!);
  const sections = reply.sections.filter((s) => !repeats(s));

  const tasks: MessageKey[] = ["narad.calendar", "narad.clothing", "narad.save"];
  if (reply.trip?.pace === "relaxed" || reply.trip?.family) tasks.push("narad.rest");
  const answerNotice = reply.sections.some((s) => repeats(s) && s.tone === "notice");
  return (
    <div lang={reply.locale} className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"
      >
        <NaradIcon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 text-base leading-7">
        <h2
          id={`narad-answer-${turn.id}`}
          tabIndex={-1}
          className="font-sans text-sm font-semibold text-text-muted outline-none"
        >
          {t("narad.reply")}
        </h2>
        <p className={cx(answerNotice && "rounded-lg border border-warning/40 bg-warning/5 px-4 py-3")}>
          {reply.answer}
        </p>

        {reply.trip && !reply.trip.pendingDate && (
          <section className="rounded-xl border border-border border-l-4 border-l-primary bg-surface p-4 shadow-sm sm:p-5">
            <h3 className="eyebrow mb-2">{t("narad.trip")}</h3>
            <p className="font-serif text-xl">
              {formatDate(reply.trip.from, locale)}
              {reply.trip.to && " – " + formatDate(reply.trip.to, locale)}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-sm font-medium">
              {[
                t("trip.smart.party") + " · " + reply.trip.party,
                t(`trip.smart.${reply.trip.pace}`),
                reply.trip.start + " – " + reply.trip.end + " IST",
              ].map((label) => (
                <span key={label} className="rounded-full bg-accent-soft px-3 py-1">
                  {label}
                </span>
              ))}
            </div>
            {showFollowUps &&
              !reply.actions.some((a) => a.href === "/my-yatra") &&
              reply.actions.some((a) => a.kind === "trip") && (
                <details className="mt-3 border-t border-border">
                  <summary className="cursor-pointer py-3 text-base font-semibold text-primary min-h-12">
                    {t("narad.pack")} · {tasks.filter((k) => done.includes(k)).length}/{tasks.length}
                  </summary>
                  <div className="flex gap-1" aria-hidden="true">
                    {tasks.map((k, i) => (
                      <span
                        key={k}
                        className={cx(
                          "h-1 flex-1 rounded-full",
                          i < tasks.filter((k) => done.includes(k)).length ? "bg-primary" : "bg-border",
                        )}
                      />
                    ))}
                  </div>
                  {tasks.map((key) => (
                    <label
                      key={key}
                      className="flex min-h-12 items-center gap-3 py-2 text-base cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={done.includes(key)}
                        onChange={() => toggleItem(key)}
                        className="size-5 shrink-0 accent-primary"
                      />
                      {t(key)}
                    </label>
                  ))}
                </details>
              )}
          </section>
        )}
        {sections.map((s, i) => (
          <section
            key={i}
            className={cx(
              "flex flex-col gap-1.5 rounded-lg border px-4 py-3",
              s.tone === "notice" ? "border-warning/40 bg-warning/5" : "border-border bg-surface",
            )}
          >
            <h3 className="font-sans text-sm font-semibold uppercase tracking-wide text-text-muted">
              {s.title}
            </h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-primary">
              {s.lines.map((line, j) => (
                <li key={j}>{line}</li>
              ))}
            </ul>
            {s.source && (
              <p className="text-xs text-text-muted">
                {s.source.url ? (
                  <a
                    href={s.source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    {t("festivals.source", { title: s.source.title })}
                  </a>
                ) : (
                  t("festivals.source", { title: s.source.title })
                )}
                {s.source.verifiedAt &&
                  ` · ${t("festivals.checked", { date: formatDate(s.source.verifiedAt, locale) })}`}
              </p>
            )}
          </section>
        ))}

        <div className="flex flex-wrap items-center gap-2">
          {reply.actions.map((a) => {
            const cls =
              "inline-flex min-h-12 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold " +
              (a.kind === "trip" || a.kind === "book" || a.kind === "official"
                ? "border-transparent bg-primary text-on-primary hover:bg-primary-hover"
                : "border-border bg-surface hover:bg-surface-muted");
            return a.href.startsWith("/") ? (
              <Link key={a.href} href={lp(a.href)} className={cls}>
                {a.label}
              </Link>
            ) : (
              <a
                key={a.href}
                href={a.href}
                target="_blank"
                rel="noopener noreferrer external"
                className={cls}
              >
                {a.label}
                <span aria-hidden="true">↗</span>
                <span className="sr-only"> {t("narad.newTab")}</span>
              </a>
            );
          })}
          {canSpeak && (
            <button
              type="button"
              onClick={onRead}
              aria-pressed={speaking}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-text-muted hover:bg-surface-muted"
            >
              <SpeakerIcon />
              {speaking ? t("narad.stopReading") : t("narad.readAloud")}
            </button>
          )}
        </div>

        {showFollowUps && reply.suggestions.length > 0 && (
          <div className="flex flex-col gap-2 pt-1">
            <p className="text-sm font-medium text-text-muted">{t("narad.followUp")}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {reply.suggestions.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => onAsk(q)}
                    className="flex h-full min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-left text-sm font-medium text-primary hover:bg-surface-muted"
                  >
                    {q}
                    <span aria-hidden="true" className="text-text-muted">
                      ↗
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}
