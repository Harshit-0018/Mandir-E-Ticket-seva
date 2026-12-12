import Link from "next/link";
import { TempleMark } from "@/components/temple-mark";
import { getI18n } from "@/lib/i18n";
import { ui } from "@/lib/ui";

export default async function NotFound() {
  const { t, lp } = await getI18n();
  return (
    <div className="container-page flex max-w-2xl flex-col items-center gap-5 py-20 text-center sm:py-28">
      <span className="flex size-20 items-center justify-center rounded-full border border-border bg-surface">
        <TempleMark size={40} />
      </span>
      <p className="eyebrow">404</p>
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("web.notFoundTitle")}</h1>
      <p className="max-w-md text-lg text-text-muted">{t("web.notFoundBody")}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Link href={lp("/temples")} className={ui.btnPrimary}>
          {t("web.searchTemples")}
        </Link>
        <Link href={lp("/")} className={ui.btnSecondary}>
          {t("web.goHome")}
        </Link>
      </div>
    </div>
  );
}
