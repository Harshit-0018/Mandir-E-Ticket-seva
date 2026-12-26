import { Yatra } from "@/components/yatra";
import { getI18n } from "@/lib/i18n";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("yatra.title"), robots: { index: false, follow: false } };
}
export default function MyYatraPage() {
  return <Yatra />;
}
