import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";
import { getI18n } from "@/lib/i18n";
import { localePath } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lp } = await getI18n();
  return {
    title: t("about.title"),
    alternates: {
      canonical: lp("/about"),
      languages: { en: localePath("en", "/about"), hi: localePath("hi", "/about") },
    },
  };
}

export default function AboutPage() {
  return <InfoPage page="about" sections={3} />;
}
