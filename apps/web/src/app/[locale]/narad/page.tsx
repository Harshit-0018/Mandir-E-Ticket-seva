import type { Metadata } from "next";
import { NaradChat } from "@/components/narad-chat";
import { NaradIcon } from "@/components/narad-icon";
import { getTemple } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";
import { localePath } from "@/lib/locale";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const { t, lp } = await getI18n();
  const sp = await searchParams;
  return {
    title: t("narad.metaTitle"),
    description: t("narad.metaDescription"),
    alternates: {
      canonical: lp("/narad"),
      languages: { en: localePath("en", "/narad"), hi: localePath("hi", "/narad") },
    },
    robots: sp.temple || sp.q ? { index: false, follow: true } : undefined,
  };
}

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim() : undefined;
}

export default async function NaradPage({ searchParams }: { searchParams: SP }) {
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const slug = one(sp.temple);
  const valid = slug && /^[a-z0-9-]{1,120}$/.test(slug) ? slug : undefined;
  const profile = valid ? await getTemple(valid).catch(() => null) : null;
  const temple = profile
    ? { slug: profile.slug, name: (profile.content.texts[locale] ?? profile.content.texts.en).name }
    : null;
  const question = one(sp.q)?.slice(0, 500);

  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-12">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-sm ring-1 ring-primary/20 sm:size-24">
            <NaradIcon className="size-14 sm:size-16" />
          </span>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">
              {t("narad.tagline")}
            </p>
            <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{t("narad.title")}</h1>
            <p className="max-w-2xl text-lg leading-relaxed">{t("narad.intro")}</p>
            <p className="max-w-2xl text-sm text-text-muted">{t("narad.honesty")}</p>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <NaradChat temple={temple} initialQuestion={question} />
      </div>
    </>
  );
}
