"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { NaradReply } from "@mds/contracts";
import { type MessageKey, SPEECH_LANG } from "@mds/i18n";
import { Alert, Button, Spinner, cx } from "@mds/ui-web";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/format";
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

const SIZES = ["text-lg", "text-xl", "text-2xl"] as const;
const SIZE_KEY = "mds.narad.textSize";

interface Turn {
  id: number;
  question: string;
  reply?: NaradReply;
  error?: boolean;
}

/** Narad ji conversation: large text, big tap targets, voice in and out where the browser supports it. */
export function NaradChat({
  temple: initialTemple,
  initialQuestion,
}: {
  temple: { slug: string; name: string } | null;
  initialQuestion?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const [temple, setTemple] = useState(initialTemple);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState(1);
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
    try {
      const saved = Number(window.localStorage.getItem(SIZE_KEY));
      if (saved >= 0 && saved < SIZES.length) setSize(saved);
    } catch {
      // Storage can be unavailable (private mode); the default size is fine.
    }
    return () => {
      recognition.current?.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const changeSize = (s: number) => {
    setSize(s);
    try {
      window.localStorage.setItem(SIZE_KEY, String(s));
    } catch {
      // Not remembered; still applied for this visit.
    }
  };

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim().slice(0, 500);
      if (!q || busy) return;
      const id = nextId.current++;
      setTurns((prev) => [...prev, { id, question: q }]);
      setQuestion("");
      setBusy(true);
      try {
        const { data, error } = await api.POST("/v1/assistant/ask", {
          body: { question: q, locale, ...(temple ? { temple: temple.slug } : {}) },
        });
        if (error || !data) throw new Error("ask failed");
        const reply = data as NaradReply;
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, reply } : x)));
        // A temple named in the question becomes the context for follow-ups ("and the crowd?").
        if (reply.temple) setTemple(reply.temple);
      } catch {
        setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, error: true } : x)));
      } finally {
        focusId.current = id;
        setBusy(false);
      }
    },
    [busy, locale, temple],
  );

  // Ask the question from the link (?q=) once.
  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      void ask(initialQuestion);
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

  const readAloud = (turn: Turn) => {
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
  };

  const quick = temple
    ? ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.t${n}` as MessageKey, { temple: temple.name }))
    : ([1, 2, 3, 4, 5, 6] as const).map((n) => t(`narad.q${n}` as MessageKey));
  const last = turns.at(-1);

  return (
    <div className={cx("flex flex-col gap-8 leading-relaxed", SIZES[size])}>
      {/* Text size: elderly readers can enlarge everything Narad ji says. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">{t("narad.textSize")}</legend>
          <span aria-hidden="true" className="text-base font-medium text-text-muted">
            {t("narad.textSize")}:
          </span>
          {SIZES.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={size === i}
              onClick={() => changeSize(i)}
              className={cx(
                "inline-flex min-h-12 min-w-12 items-center justify-center rounded-md border px-3 font-semibold",
                size === i
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface hover:border-primary",
              )}
            >
              <span aria-hidden="true" className={["text-base", "text-lg", "text-2xl"][i]}>
                A
              </span>
              <span className="sr-only">{t(`narad.size.${i}` as MessageKey)}</span>
            </button>
          ))}
        </fieldset>
        {turns.length > 0 && (
          <Button variant="ghost" onClick={() => setTurns([])}>
            {t("narad.clear")}
          </Button>
        )}
      </div>

      {temple && (
        <p className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <span className="font-semibold">{t("narad.aboutTemple", { temple: temple.name })}</span>
          <button
            type="button"
            onClick={() => setTemple(null)}
            className="min-h-11 text-base text-primary underline underline-offset-4"
          >
            {t("narad.anyTemple")}
          </button>
        </p>
      )}

      {/* Conversation */}
      <ol className="flex flex-col gap-6" aria-live="polite" aria-busy={busy}>
        {turns.map((turn) => (
          <li key={turn.id} className="flex flex-col gap-3">
            <div className="self-end rounded-2xl rounded-br-sm bg-surface-muted px-5 py-3 sm:max-w-[80%]">
              <p className="text-sm font-semibold text-text-muted">{t("narad.you")}</p>
              <p>{turn.question}</p>
            </div>
            {!turn.reply && !turn.error && (
              <p className="flex items-center gap-3 text-text-muted">
                <Spinner /> {t("narad.asking")}
              </p>
            )}
            {turn.error && (
              <div tabIndex={-1} id={`narad-answer-${turn.id}`} className="flex flex-col gap-3 outline-none">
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
                showFollowUps={turn === last}
                lp={lp}
              />
            )}
          </li>
        ))}
      </ol>

      {/* Ask box */}
      <form
        className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-surface p-4 shadow-card shadow-sm sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <label htmlFor="narad-question" className="font-semibold">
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
          rows={2}
          maxLength={500}
          placeholder={t("narad.placeholder")}
          className="w-full resize-y rounded-lg border border-border bg-background px-4 py-3 placeholder:text-text-muted"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={busy} disabled={!question.trim()} className="min-h-14 px-8 text-lg">
            {t("narad.ask")}
          </Button>
          {canListen && (
            <Button
              type="button"
              variant={listening ? "danger" : "secondary"}
              onClick={listen}
              aria-pressed={listening}
              className="min-h-14 px-6 text-lg"
            >
              <MicIcon />
              {listening ? t("narad.stopListening") : t("narad.speak")}
            </Button>
          )}
        </div>
        {listening && (
          <p role="status" className="font-semibold text-primary">
            {t("narad.listening")}
          </p>
        )}
        {voiceError && (
          <p role="alert" className="text-danger">
            {t("narad.voiceError")}
          </p>
        )}
        {canListen && <p className="text-sm text-text-muted">{t("narad.voiceNote")}</p>}
      </form>

      {turns.length === 0 && (
        <section aria-labelledby="narad-quick" className="flex flex-col gap-3">
          <h2 id="narad-quick" className="font-semibold">
            {t("narad.quickTitle")}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {quick.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  onClick={() => void ask(q)}
                  disabled={busy}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border/70 bg-surface shadow-card px-4 py-3 text-left font-medium hover:border-primary hover:bg-primary/5 disabled:opacity-60"
                >
                  <span aria-hidden="true" className="text-primary">
                    ›
                  </span>
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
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
  showFollowUps,
  lp,
}: {
  turn: Turn;
  reply: NaradReply;
  canSpeak: boolean;
  speaking: boolean;
  onRead: () => void;
  onAsk: (q: string) => void;
  showFollowUps: boolean;
  lp: (p: string) => string;
}) {
  const t = useT();
  const locale = useLocale();
  // A one-line section that only repeats the answer (e.g. "no crowd report") is shown once, as the answer.
  const repeats = (s: NaradReply["sections"][number]) =>
    s.lines.length === 1 && !s.source && reply.answer.includes(s.lines[0]!);
  const sections = reply.sections.filter((s) => !repeats(s));
  const answerNotice = reply.sections.some((s) => repeats(s) && s.tone === "notice");
  return (
    <div
      lang={reply.locale}
      className="flex flex-col gap-4 rounded-2xl rounded-bl-sm border border-primary/25 bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id={`narad-answer-${turn.id}`}
          tabIndex={-1}
          className="flex items-center gap-2 text-base font-semibold text-primary outline-none"
        >
          <NaradIcon className="size-8" />
          {t("narad.reply")}
        </h2>
        {canSpeak && (
          <Button variant="secondary" onClick={onRead} aria-pressed={speaking} className="min-h-12">
            <SpeakerIcon />
            {speaking ? t("narad.stopReading") : t("narad.readAloud")}
          </Button>
        )}
      </div>
      <p
        className={cx("font-medium", answerNotice && "rounded-xl border border-warning/50 bg-warning/5 p-4")}
      >
        {reply.answer}
      </p>

      {sections.map((s, i) => (
        <section
          key={i}
          className={cx(
            "flex flex-col gap-2 rounded-xl p-4",
            s.tone === "notice" ? "border border-warning/50 bg-warning/5" : "bg-surface-muted",
          )}
        >
          <h3 className="font-semibold">
            {s.tone === "notice" && <span aria-hidden="true">⚠ </span>}
            {s.title}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {s.lines.map((line, j) => (
              <li key={j} className="flex gap-2">
                <span aria-hidden="true" className="text-primary">
                  •
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
          {s.source && (
            <p className="text-sm text-text-muted">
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

      {reply.actions.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {reply.actions.map((a) => {
            const cls =
              "inline-flex min-h-12 items-center gap-2 rounded-lg border px-4 font-semibold " +
              (a.kind === "book" || a.kind === "official"
                ? "border-transparent bg-primary text-on-primary hover:brightness-95"
                : "border-border bg-surface hover:border-primary");
            return (
              <li key={a.href}>
                {a.href.startsWith("/") ? (
                  <Link href={lp(a.href)} className={cls}>
                    {a.label}
                  </Link>
                ) : (
                  <a href={a.href} target="_blank" rel="noopener noreferrer external" className={cls}>
                    {a.label}
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only"> {t("narad.newTab")}</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showFollowUps && reply.suggestions.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-base font-semibold text-text-muted">{t("narad.followUp")}</p>
          <ul className="flex flex-wrap gap-2">
            {reply.suggestions.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  onClick={() => onAsk(q)}
                  className="min-h-12 rounded-full border border-primary/40 bg-primary/5 px-4 text-left text-base font-medium text-primary hover:bg-primary/10"
                >
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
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
