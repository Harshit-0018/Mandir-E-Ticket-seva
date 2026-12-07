import type { Metadata } from "next";
import { NaradChat } from "@/components/narad-chat";
import { getTemple } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";
import { languageAlternates } from "@/lib/locale";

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
      languages: languageAlternates("/narad"),
    },
    robots: sp.temple || sp.q ? { index: false, follow: true } : undefined,
  };
}

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim() : undefined;
}

export default async function NaradPage({ searchParams }: { searchParams: SP }) {
  const { locale } = await getI18n();
  const sp = await searchParams;
  const slug = one(sp.temple);
  const valid = slug && /^[a-z0-9-]{1,120}$/.test(slug) ? slug : undefined;
  const profile = valid ? await getTemple(valid).catch(() => null) : null;
  const temple = profile
    ? { slug: profile.slug, name: (profile.content.texts[locale] ?? profile.content.texts.en).name }
    : null;
  const question = one(sp.q)?.slice(0, 500);

  return <NaradChat temple={temple} initialQuestion={question} />;
}
