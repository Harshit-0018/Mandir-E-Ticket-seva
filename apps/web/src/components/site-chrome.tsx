import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { LanguageSwitch } from "@/components/language-switch";
import { getI18n } from "@/lib/i18n";

export async function SiteHeader() {
  const { t, lp } = await getI18n();
  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
        <Link href={lp("/")} className="flex items-center gap-2 font-serif text-lg font-semibold text-text">
          <span aria-hidden="true" className="text-primary">
            ॐ
          </span>
          {t("common.productName")}
        </Link>
        <nav aria-label={t("web.mainNav")}>
          <ul className="flex flex-wrap items-center gap-1">
            <li>
              <Link
                href={lp("/temples")}
                className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted"
              >
                {t("web.navTemples")}
              </Link>
            </li>
            <AccountNav />
            <li>
              <LanguageSwitch />
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const { t } = await getI18n();
  return (
    <footer className="mt-16 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-text-muted sm:px-6">
        <p className="font-medium text-text">{t("web.footerRights")}</p>
        <p>{t("web.tagline")}</p>
        <p>{t("web.footerHonesty")}</p>
      </div>
    </footer>
  );
}
