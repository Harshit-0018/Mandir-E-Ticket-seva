import type { Metadata } from "next";
import type { MessageKey } from "@mds/i18n";
import { JoinRequestForm } from "@/components/join-request-form";
import { getI18n } from "@/lib/i18n";
import { languageAlternates } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lp } = await getI18n();
  return {
    title: t("forTemples.metaTitle"),
    description: t("forTemples.metaDescription"),
    alternates: { canonical: lp("/for-temples"), languages: languageAlternates("/for-temples") },
  };
}

const OFFERS = ["booking", "gate", "crowd", "page"] as const;
const OFFER_ICONS: Record<(typeof OFFERS)[number], string> = {
  booking: "M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  gate: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2",
  crowd: "M4 19V9m5 10V5m5 14v-7m5 7v-4",
  page: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
};
const STEPS = [1, 2, 3] as const;
const PROMISES = ["data", "honest", "money", "control"] as const;

/** "For temples" (ADR-046): what a temple gets, how a pilot works, and a request form. */
export default async function ForTemplesPage() {
  const { t } = await getI18n();
  const k = (s: string) => `forTemples.${s}` as MessageKey;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-4 rounded-3xl bg-brand px-6 py-10 text-on-brand sm:px-10 sm:py-14">
        <p className="text-sm font-semibold uppercase tracking-wide opacity-80">{t("forTemples.eyebrow")}</p>
        <h1 className="max-w-3xl font-serif text-3xl font-bold sm:text-5xl">{t("forTemples.title")}</h1>
        <p className="max-w-2xl text-lg opacity-90">{t("forTemples.lead")}</p>
        <div>
          <a
            href="#join"
            className="inline-flex min-h-12 items-center rounded-xl bg-accent px-6 font-semibold text-on-accent hover:brightness-95"
          >
            {t("forTemples.cta")}
          </a>
        </div>
      </header>

      <section aria-labelledby="offer" className="flex flex-col gap-6">
        <h2 id="offer" className="font-serif text-2xl font-bold sm:text-3xl">
          {t("forTemples.offerTitle")}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {OFFERS.map((o) => (
            <li key={o} className="flex gap-4 rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 p-2 text-primary"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={OFFER_ICONS[o]} />
              </svg>
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold">{t(k(`offer.${o}.title`))}</h3>
                <p className="leading-relaxed text-text-muted">{t(k(`offer.${o}.body`))}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps" className="flex flex-col gap-6">
        <h2 id="steps" className="font-serif text-2xl font-bold sm:text-3xl">
          {t("forTemples.stepsTitle")}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((n) => (
            <li key={n} className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-bold text-on-primary"
              >
                {n}
              </span>
              <h3 className="text-lg font-semibold">{t(k(`step${n}.title`))}</h3>
              <p className="leading-relaxed text-text-muted">{t(k(`step${n}.body`))}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="promises" className="flex flex-col gap-4">
        <h2 id="promises" className="font-serif text-2xl font-bold sm:text-3xl">
          {t("forTemples.promisesTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PROMISES.map((p) => (
            <li key={p} className="flex gap-3 leading-relaxed">
              <span aria-hidden="true" className="mt-1 text-primary">
                ✓
              </span>
              {t(k(`promise.${p}`))}
            </li>
          ))}
        </ul>
      </section>

      <section id="join" aria-labelledby="join-title" className="scroll-mt-24">
        <div className="mx-auto flex max-w-2xl flex-col gap-4 rounded-3xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h2 id="join-title" className="font-serif text-2xl font-bold sm:text-3xl">
            {t("forTemples.formTitle")}
          </h2>
          <p className="text-text-muted">{t("forTemples.formLead")}</p>
          <JoinRequestForm />
        </div>
      </section>
    </div>
  );
}
