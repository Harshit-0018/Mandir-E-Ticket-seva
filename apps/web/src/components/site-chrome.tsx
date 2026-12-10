import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { LanguageSwitch } from "@/components/language-switch";
import { MainNav } from "@/components/main-nav";
import { MobileMenu } from "@/components/mobile-menu";
import { ThemeSwitch } from "@/components/theme-switch";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { getI18n } from "@/lib/i18n";

export async function SiteHeader() {
  const { t, lp } = await getI18n();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background print:static">
      <div className="container-page relative flex min-h-[4.5rem] items-center gap-3 py-2 xl:gap-6">
        <Link href={lp("/")} className="mr-auto flex min-h-11 min-w-0 items-center gap-2.5 xl:mr-0">
          <svg
            aria-hidden="true"
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="shrink-0 text-primary"
          >
            <path d="M16 3v3.5M10.5 28V15.5L16 7l5.5 8.5V28M5 28h22M13.5 28v-4.5a2.5 2.5 0 0 1 5 0V28" />
            <path d="M8 28v-6l2.5-3M24 28v-6l-2.5-3" />
          </svg>
          <span className="font-serif text-lg leading-[1.1] font-medium tracking-[-0.01em] text-text sm:text-[1.4rem] sm:leading-none">
            {t("common.productName")}
          </span>
        </Link>
        <nav aria-label={t("web.mainNav")} className="hidden flex-1 justify-center xl:flex">
          <MainNav />
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={lp("/for-temples")}
            className="hidden min-h-11 items-center px-2 text-sm font-medium text-text-muted underline-offset-4 hover:text-text hover:underline xl:inline-flex"
          >
            {t("forTemples.nav")}
          </Link>
          <div className="hidden sm:block">
            <ThemeSwitch initial={theme} />
          </div>
          <LanguageSwitch />
          <AccountNav />
          <Link
            href={lp("/trip-planner")}
            className="hidden min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover md:inline-flex"
          >
            {t("web.navPlanVisit")}
          </Link>
          <MobileMenu theme={theme} />
        </div>
      </div>
    </header>
  );
}

/** Contact address for questions and data-protection grievances; shown only when configured. */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export async function SiteFooter() {
  const { t, lp } = await getI18n();
  const link =
    "inline-flex min-h-9 items-center text-on-brand-muted underline-offset-4 transition-colors hover:text-on-brand hover:underline focus-visible:outline-on-brand";
  const heading = "text-xs font-semibold tracking-[0.12em] text-on-brand uppercase";
  const columns: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
    {
      title: t("footer.colExplore"),
      links: [
        { href: lp("/temples"), label: t("web.navTemples") },
        { href: lp("/trip-planner"), label: t("trip.nav") },
        { href: lp("/festivals"), label: t("web.navFestivals") },
        { href: lp("/narad"), label: t("web.navNarad") },
      ],
    },
    {
      title: t("footer.colVisits"),
      links: [
        { href: lp("/bookings"), label: t("account.myBookings") },
        { href: lp("/account"), label: t("account.link") },
      ],
    },
    {
      title: t("footer.colAbout"),
      links: [
        { href: lp("/about"), label: t("footer.about") },
        { href: lp("/for-temples"), label: t("forTemples.nav") },
        { href: lp("/privacy"), label: t("footer.privacy") },
        { href: lp("/terms"), label: t("footer.terms") },
        ...(CONTACT_EMAIL
          ? [
              {
                href: `mailto:${CONTACT_EMAIL}`,
                label: t("footer.contact", { email: CONTACT_EMAIL }),
                external: true,
              },
            ]
          : []),
      ],
    },
  ];
  return (
    <footer className="mt-20 bg-brand text-on-brand-muted print:hidden">
      <div className="container-page grid gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
        <div className="flex max-w-sm flex-col gap-4">
          <p className="font-serif text-2xl text-on-brand">{t("web.footerRights")}</p>
          <p className="text-sm leading-relaxed">{t("web.tagline")}</p>
          <span aria-hidden="true" className="h-px w-10 bg-accent" />
          <p className="text-sm leading-relaxed">{t("web.footerHonesty")}</p>
        </div>
        <nav aria-label={t("footer.nav")} className="grid gap-8 sm:grid-cols-3">
          {columns.map((col) => (
            <div key={col.title} className="flex flex-col gap-3">
              <h2 className={`font-sans ${heading}`}>{col.title}</h2>
              <ul className="flex flex-col gap-0.5 text-sm">
                {col.links.map((l) => (
                  <li key={l.href}>
                    {l.external ? (
                      <a href={l.href} className={link}>
                        {l.label}
                      </a>
                    ) : (
                      <Link href={l.href} className={link}>
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-on-brand/15">
        {/* Bottom padding leaves room for the floating Narad ji button. */}
        <div className="container-page flex flex-col gap-2 pt-6 pb-24 text-xs leading-relaxed sm:flex-row sm:justify-between sm:gap-8">
          <p>{t("footer.languages")}</p>
          <p>{t("footer.photoCredits")}</p>
        </div>
      </div>
    </footer>
  );
}
