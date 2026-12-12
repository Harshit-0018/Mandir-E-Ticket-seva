"use client";

import { useT } from "@/lib/i18n-client";

/** People → Names → Your pass, with the current step marked for screen readers. */
export function BookingSteps({ current }: { current: 1 | 2 | 3 }) {
  const t = useT();
  const steps = [t("book.step.people"), t("book.step.names"), t("book.step.pass")];
  return (
    <nav aria-label={t("book.stepsLabel")}>
      <ol className="flex items-center gap-2">
        {steps.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          const now = n === current;
          return (
            <li key={label} className="flex flex-1 flex-col gap-2" aria-current={now ? "step" : undefined}>
              <span
                aria-hidden="true"
                className={`h-1 rounded-full ${done || now ? "bg-primary" : "bg-border"}`}
              />
              <span
                className={`flex items-center gap-2 text-sm font-semibold ${now ? "text-text" : "text-text-muted"}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-6 items-center justify-center rounded-full text-xs ${
                    done
                      ? "bg-primary text-on-primary"
                      : now
                        ? "border border-primary bg-surface text-primary"
                        : "border border-border bg-surface text-text-muted"
                  }`}
                >
                  {done ? "✓" : n}
                </span>
                <span className="sr-only">{t("book.stepOf", { n })}: </span>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Number of people with large − / + buttons around a plain number field (typing still works). */
export function PaxStepper({
  id,
  value,
  max,
  onChange,
  label,
  help,
}: {
  id: string;
  value: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  help?: string;
}) {
  const t = useT();
  const set = (n: number) => onChange(Math.min(max, Math.max(1, n)));
  const btn =
    "flex size-14 shrink-0 items-center justify-center rounded-md text-3xl font-medium disabled:opacity-40";
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="flex max-w-sm items-center gap-3 rounded-lg border border-border bg-surface p-2">
        <button
          type="button"
          aria-label={t("book.fewer")}
          aria-controls={id}
          disabled={value <= 1}
          onClick={() => set(value - 1)}
          className={`${btn} border border-border bg-surface hover:bg-surface-muted`}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={value}
          aria-describedby={help ? `${id}-help` : undefined}
          onChange={(e) => set(Number(e.target.value) || 1)}
          className="min-h-14 w-full min-w-0 [appearance:textfield] bg-transparent text-center font-serif text-4xl text-text focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          aria-label={t("book.more")}
          aria-controls={id}
          disabled={value >= max}
          onClick={() => set(value + 1)}
          className={`${btn} bg-primary text-on-primary hover:bg-primary-hover`}
        >
          +
        </button>
      </div>
      {help && (
        <p id={`${id}-help`} className="text-sm text-text-muted">
          {help}
        </p>
      )}
    </div>
  );
}
