"use client";

import { useId, useMemo, useState } from "react";
import { useT } from "@/lib/i18n-client";

export interface PickerTemple {
  slug: string;
  name: string;
  place: string;
  demo: boolean;
}

const MAX = 5;

/**
 * Temple checkboxes for the trip planner. A plain form field (name="t") that works without JavaScript; with it,
 * a filter box, chosen-temple chips and the five-temple limit.
 */
export function TripPicker({ temples, chosen }: { temples: PickerTemple[]; chosen: string[] }) {
  const t = useT();
  const id = useId();
  const [selected, setSelected] = useState<string[]>(chosen.slice(0, MAX));
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? temples.filter((x) => `${x.name} ${x.place}`.toLowerCase().includes(s)) : temples;
  }, [q, temples]);
  const full = selected.length >= MAX;
  const toggle = (slug: string) =>
    setSelected((cur) =>
      cur.includes(slug) ? cur.filter((s) => s !== slug) : cur.length >= MAX ? cur : [...cur, slug],
    );

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-lg font-semibold">{t("trip.pickTemples")}</legend>
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t("trip.selected", { count: selected.length })}>
          {selected.map((slug, i) => {
            const x = temples.find((tt) => tt.slug === slug);
            return (
              <li key={slug}>
                <button
                  type="button"
                  onClick={() => toggle(slug)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-primary bg-primary/10 px-3.5 text-sm font-semibold text-primary hover:bg-primary/15"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-5 place-items-center rounded-full bg-primary text-xs text-on-primary"
                  >
                    {i + 1}
                  </span>
                  {x?.name ?? slug}
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">({t("common.close")})</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-text-muted" aria-live="polite">
        {full ? t("trip.maxReached") : t("trip.selected", { count: selected.length })}
      </p>
      <label htmlFor={`${id}-filter`} className="sr-only">
        {t("trip.filter")}
      </label>
      <input
        id={`${id}-filter`}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("trip.filterHint")}
        className="min-h-12 rounded-md border border-border bg-surface px-4 text-base"
      />
      <ul className="grid max-h-48 grid-cols-1 divide-y divide-border overflow-y-auto rounded-md border border-border bg-background px-1">
        {temples.map((x) => {
          const on = selected.includes(x.slug);
          const hidden = !shown.includes(x);
          return (
            <li key={x.slug} hidden={hidden}>
              <label
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-muted ${on ? "bg-primary/10" : ""} ${!on && full ? "opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  name="t"
                  value={x.slug}
                  checked={on}
                  disabled={!on && full}
                  onChange={() => toggle(x.slug)}
                  className="size-5 accent-primary"
                />
                <span className="flex flex-col">
                  <span className="font-semibold leading-tight">
                    {x.name}
                    {x.demo && <span className="block text-xs text-danger">{t("trip.simulated")}</span>}
                  </span>
                  <span className="text-sm text-text-muted">{x.place}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="text-sm text-text-muted">{t("trip.noMatch", { q })}</p>}
    </fieldset>
  );
}
