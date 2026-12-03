import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";
import { getI18n } from "@/lib/i18n";
import { localePath } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lp } = await getI18n();
  return {
    title: t("terms.title"),
    alternates: {
      canonical: lp("/terms"),
      languages: { en: localePath("en", "/terms"), hi: localePath("hi", "/terms") },
    },
  };
}

export default function TermsPage() {
  return <InfoPage page="terms" sections={4} legal />;
}
