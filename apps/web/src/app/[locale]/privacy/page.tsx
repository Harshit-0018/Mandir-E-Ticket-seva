import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";
import { getI18n } from "@/lib/i18n";
import { localePath } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lp } = await getI18n();
  return {
    title: t("privacy.title"),
    alternates: {
      canonical: lp("/privacy"),
      languages: { en: localePath("en", "/privacy"), hi: localePath("hi", "/privacy") },
    },
  };
}

export default function PrivacyPage() {
  return <InfoPage page="privacy" sections={5} legal />;
}
