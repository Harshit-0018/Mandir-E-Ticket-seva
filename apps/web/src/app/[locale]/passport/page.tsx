import { allTemples } from "@/lib/planning";
import { getI18n } from "@/lib/i18n";
import { Passport } from "@/components/passport";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("passport.title"), robots: { index: false, follow: false } };
}
export default async function PassportPage({ searchParams }: { searchParams: Promise<{ temple?: string }> }) {
  const { locale } = await getI18n(),
    { temple } = await searchParams;
  const places = await allTemples(locale)
    .then((rows) =>
      rows
        .filter((r) => r.bookingMode !== "DEMO")
        .map(({ slug, name, city, bookingMode }) => ({ slug, name, city, bookingMode })),
    )
    .catch(() => null);
  return <Passport places={places} initial={places?.find((p) => p.slug === temple)?.slug ?? ""} />;
}
