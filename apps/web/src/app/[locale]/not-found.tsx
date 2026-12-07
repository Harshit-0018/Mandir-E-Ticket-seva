import Link from "next/link";
import { getI18n } from "@/lib/i18n";

export default async function NotFound() {
  const { t, lp } = await getI18n();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-20 sm:px-6">
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">{t("web.notFoundTitle")}</h1>
      <p className="text-text-muted">{t("web.notFoundBody")}</p>
      <div className="flex flex-wrap gap-3">
        <Link
          href={lp("/temples")}
          className="inline-flex min-h-12 items-center rounded-xl bg-primary px-5 font-medium text-on-primary"
        >
          {t("web.searchTemples")}
        </Link>
        <Link
          href={lp("/")}
          className="inline-flex min-h-12 items-center rounded-md border border-border px-5 font-medium hover:bg-surface-muted"
        >
          {t("web.goHome")}
        </Link>
      </div>
    </div>
  );
}
