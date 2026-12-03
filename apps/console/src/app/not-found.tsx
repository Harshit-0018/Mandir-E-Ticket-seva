import Link from "next/link";
import { t } from "@/lib/i18n";

export default function ConsoleNotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-20">
      <h1 className="text-2xl font-semibold">{t("console.notFoundTitle")}</h1>
      <Link href="/" className="font-medium text-primary underline-offset-4 hover:underline">
        {t("console.goHome")}
      </Link>
    </main>
  );
}
