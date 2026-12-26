"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { useT } from "@/lib/i18n-client";
import { capacity, initialShift, shift, stages, totals, type Stage } from "@/lib/pilot-demo";
import { TempleMark } from "./temple-mark";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-md px-4 py-2 text-center font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const primary = button + " bg-primary text-on-primary hover:bg-primary-hover";
const secondary = button + " border border-border hover:bg-surface-muted";

function SampleCode({ number }: { number: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    void import("qrcode")
      .then(({ default: qr }) => {
        if (active && ref.current)
          return qr.toCanvas(ref.current, "MDS-DEMO-ONLY-" + number, { width: 126, margin: 4 });
      })
      .catch(() => {
        if (active && ref.current) ref.current.hidden = true;
      });
    return () => {
      active = false;
    };
  }, [number]);
  return <canvas ref={ref} width={126} height={126} className="rounded-md" aria-hidden="true" />;
}

export function PilotDemo() {
  const t = useT();
  const [s, dispatch] = useReducer(shift, initialShift);
  const [stage, setStage] = useState<Stage>("booking");
  const [size, setSize] = useState(3);
  const [blocked, setBlocked] = useState(false);
  const { booked, entered, waiting, left, minutes } = totals(s);
  const count = Math.min(size, left);
  const panel = useRef<HTMLHeadingElement>(null);
  const go = (target: Stage) => {
    setStage(target);
    setBlocked(false);
    requestAnimationFrame(() => panel.current?.focus());
  };
  const scan = (index: number) => {
    dispatch({ type: "scan", index });
    setBlocked(index < s.admitted);
  };
  const group = (i: number) => "D-" + String(i + 1).padStart(2, "0");
  const status = (i: number) =>
    i < s.admitted
      ? t("forTemples.demo.entered")
      : s.called && i === s.admitted
        ? t("forTemples.demo.called")
        : t("forTemples.demo.waiting");
  function download() {
    const lines = [
      [t("crowd.class.SIMULATED"), t("forTemples.demo.note"), "06:00 - 07:00 IST"],
      [
        t("forTemples.demo.booked"),
        t("forTemples.demo.waiting"),
        t("forTemples.demo.entered"),
        t("forTemples.demo.duplicates"),
      ],
      [booked, waiting, entered, s.repeats],
      [],
      [t("forTemples.demo.booking"), t("forTemples.demo.people"), t("forTemples.demo.gate")],
      ...s.groups.map((n, i) => [group(i), n, status(i)]),
    ];
    const csv = lines
      .map((row) => row.map((cell) => '"' + String(cell).replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    a.download = "mandir-darshan-demo.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const rows = s.groups.map((n, i) => (
    <li key={i} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3">
      <span className="font-semibold tabular-nums">
        {group(i)}{" "}
        <span className="ml-2 font-normal text-text-muted">
          {t("forTemples.demo.people")} · {n}
        </span>
      </span>
      <span className="text-sm font-medium">{status(i)}</span>
    </li>
  ));
  const pilot = (
    <a className={secondary} href="#join">
      {t("forTemples.cta")}
    </a>
  );
  return (
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="scroll-mt-28 overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-5 sm:p-8">
        <div className="flex items-center gap-4">
          <TempleMark size={48} className="hidden text-primary sm:block" />
          <div>
            <p className="eyebrow">{t("crowd.class.SIMULATED")}</p>
            <h2 id="demo-title" className="mt-2 font-serif text-3xl sm:text-4xl">
              {t("forTemples.demo.title")}
            </h2>
            <p className="mt-2 text-sm text-text-muted">{t("forTemples.demo.note")}</p>
          </div>
        </div>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            dispatch({ type: "reset" });
            setSize(3);
            go("booking");
          }}
        >
          <span aria-hidden="true" className="mr-2 text-xl">
            ↺
          </span>
          {t("forTemples.demo.reset")}
        </button>
      </div>
      <div className="grid lg:grid-cols-[17rem_1fr]">
        <div className="grid content-start gap-4 bg-surface-muted p-4 sm:p-6">
          <p className="text-sm font-semibold tabular-nums">06:00 – 07:00 IST</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {stages.map((tab, i) => (
              <button
                type="button"
                key={tab}
                aria-pressed={stage === tab}
                onClick={() => go(tab)}
                className={
                  "flex min-h-12 items-center gap-2 rounded-md p-2 [overflow-wrap:anywhere] text-left text-sm font-semibold " +
                  (stage === tab ? "bg-primary text-on-primary" : "hover:bg-surface")
                }
              >
                <span aria-hidden="true" className="font-serif text-lg">
                  0{i + 1}
                </span>
                {t(`forTemples.demo.${tab}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 p-5 sm:p-8">
          <dl className="grid grid-cols-3 gap-3">
            {(["booked", "waiting", "entered"] as const).map((metric, i) => (
              <div key={metric} className="flex min-w-0 flex-col-reverse justify-end gap-1">
                <dt className="text-sm text-text-muted [overflow-wrap:anywhere]">
                  {t(`forTemples.demo.${metric}`)}
                </dt>
                <dd className="font-serif text-3xl tabular-nums sm:text-4xl">
                  {[booked, waiting, entered][i]}
                  {i === 0 && <span className="text-xl text-text-muted"> / {capacity}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <div aria-hidden="true" className="my-6 grid grid-cols-12 gap-1">
            {Array.from({ length: capacity }, (_, i) => (
              <span
                key={i}
                className={
                  "h-2 rounded-sm " +
                  (i < entered ? "bg-text" : i < booked ? "bg-primary" : "bg-surface-muted")
                }
              />
            ))}
          </div>
          <h3 tabIndex={-1} ref={panel} className="mb-3 scroll-mt-32 font-serif text-2xl">
            {t(`forTemples.demo.${stage}`)}
          </h3>
          <div className="flex flex-col items-start gap-4">
            {stage === "booking" && (
              <>
                <p className="leading-relaxed text-text-muted">{t("forTemples.demo.guide")}</p>
                {left > 0 ? (
                  <fieldset disabled={s.paused} className="min-w-0">
                    <legend className="mb-3 font-medium">{t("forTemples.demo.size")}</legend>
                    <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                      {Array.from({ length: Math.min(6, left) }, (_, i) => (
                        <button
                          key={i}
                          type="button"
                          aria-pressed={count === i + 1}
                          className={(count === i + 1 ? primary : secondary) + " min-w-12"}
                          onClick={() => setSize(i + 1)}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <p>{t("forTemples.demo.full")}</p>
                )}
                <div className="flex flex-wrap gap-3">
                  {left > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={s.paused}
                        className={primary}
                        onClick={() => {
                          dispatch({ type: "book", size: count });
                          go("queue");
                        }}
                      >
                        {t("forTemples.demo.book")}
                      </button>
                      <button type="button" className={secondary} onClick={() => dispatch({ type: "pause" })}>
                        {t(s.paused ? "forTemples.demo.resume" : "forTemples.demo.pause")}
                      </button>
                    </>
                  )}
                  {waiting > 0 && (
                    <button type="button" className={secondary} onClick={() => go("queue")}>
                      {t("forTemples.demo.next")}
                    </button>
                  )}
                </div>
              </>
            )}
            {stage === "queue" && (
              <>
                {waiting > 0 && (
                  <>
                    <div className="w-full rounded-lg border border-border p-4">
                      <p aria-live="polite" className="text-xl font-semibold text-primary">
                        {t("crowd.fc.minutes", { minutes })}
                      </p>
                      <p className="mt-1 text-sm text-text-muted">{t("forTemples.demo.time")}</p>
                      <button
                        type="button"
                        className="min-h-12 font-semibold text-primary underline underline-offset-4"
                        onClick={() => dispatch({ type: "lanes" })}
                      >
                        {t(s.lanes === 1 ? "forTemples.demo.more" : "forTemples.demo.less")}
                      </button>
                    </div>
                    <ol className="w-full">{rows.slice(s.admitted)}</ol>
                  </>
                )}
                <div className="flex flex-wrap gap-3">
                  {waiting > 0 && (
                    <button
                      type="button"
                      className={primary}
                      onClick={() => {
                        if (!s.called) dispatch({ type: "call" });
                        go("gate");
                      }}
                    >
                      {t(s.called ? "forTemples.demo.gate" : "forTemples.demo.call")} · {group(s.admitted)}
                    </button>
                  )}
                  {left > 0 && waiting > 0 && (
                    <button type="button" className={secondary} onClick={() => go("booking")}>
                      {t("forTemples.demo.add")}
                    </button>
                  )}
                </div>
              </>
            )}
            {stage === "gate" && (
              <>
                {s.called ? (
                  <div className="flex flex-wrap items-center gap-5 rounded-lg border border-border p-4">
                    <SampleCode number={s.admitted + 1} />
                    <div>
                      <p className="text-sm text-text-muted">{t("forTemples.demo.called")}</p>
                      <p className="my-2 font-semibold">
                        {group(s.admitted)} · {t("forTemples.demo.people")} · {s.groups[s.admitted]}
                      </p>
                      <button type="button" className={primary} onClick={() => scan(s.admitted)}>
                        {t("forTemples.demo.scan")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p role="status" className="font-semibold text-primary">
                      {s.admitted > 0 &&
                        (blocked
                          ? t("forTemples.demo.blocked")
                          : "✓ " +
                            group(s.admitted - 1) +
                            " · " +
                            t("forTemples.demo.admit", { count: s.groups[s.admitted - 1]! }))}
                    </p>
                    {s.admitted > 0 && (
                      <button type="button" className={secondary} onClick={() => scan(s.admitted - 1)}>
                        {t("forTemples.demo.again")}
                      </button>
                    )}
                    {waiting > 0 && (
                      <button type="button" className={primary} onClick={() => go("queue")}>
                        {t("forTemples.demo.next")}
                      </button>
                    )}
                  </>
                )}
                {booked > 0 && (
                  <button type="button" className={secondary} onClick={() => go("report")}>
                    {t("forTemples.demo.report")}
                  </button>
                )}
              </>
            )}
            {stage === "report" && (
              <>
                <p className="font-semibold">
                  {t("forTemples.demo.duplicates")} · {s.repeats}
                </p>
                {booked > 0 && <ol className="w-full">{rows}</ol>}
                <div className="flex flex-wrap gap-3">
                  {waiting > 0 && (
                    <button type="button" className={primary} onClick={() => go("queue")}>
                      {t("forTemples.demo.next")}
                    </button>
                  )}
                  {booked > 0 && (
                    <button type="button" className={secondary} onClick={download}>
                      {t("forTemples.demo.download")}
                    </button>
                  )}
                  {pilot}
                </div>
              </>
            )}
            {stage !== "booking" && waiting === 0 && (
              <>
                <p>{t(booked ? "forTemples.demo.clear" : "forTemples.demo.empty")}</p>
                {left > 0 && (
                  <button type="button" className={primary} onClick={() => go("booking")}>
                    {t(booked ? "forTemples.demo.add" : "forTemples.demo.booking")}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
