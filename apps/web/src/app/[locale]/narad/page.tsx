import { DemoLine } from "@/components/demo-line";
import { NaradTrip } from "@mds/contracts";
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
    robots: sp.temple || sp.temples || sp.q ? { index: false, follow: true } : undefined,
  };
}

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim() : undefined;
}

export default async function NaradPage({ searchParams }: { searchParams: SP }) {
  const { locale, t } = await getI18n();
  const sp = await searchParams;
  const slug = one(sp.temple);
  const valid = slug && /^[a-z0-9-]{1,120}$/.test(slug) ? slug : undefined;
  const profile = valid ? await getTemple(valid).catch(() => null) : null;
  const temple = profile
    ? { slug: profile.slug, name: (profile.content.texts[locale] ?? profile.content.texts.en).name }
    : null;
  const parsed = NaradTrip.safeParse({
    temples: one(sp.temples)?.split(","),
    from: one(sp.from),
    to: one(sp.to),
    party: Number(one(sp.party)),
    pace: one(sp.pace),
    start: one(sp.start),
    end: one(sp.end),
  });
  const trip = parsed.success && parsed.data.temples.length ? parsed.data : undefined;
  const question = trip ? t("trip.submit") : one(sp.q)?.slice(0, 500);

  return (
    <>
      {profile?.bookingMode === "DEMO" && (
        <DemoLine key={profile.id} id={profile.id} slug={profile.slug} compact />
      )}
      <NaradChat initialTrip={trip} temple={temple} initialQuestion={question} />
    </>
  );
}
