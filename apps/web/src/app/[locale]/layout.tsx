import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { clientMessages, isLocale, LOCALES } from "@mds/i18n";
import { NaradFab } from "@/components/narad-fab";
import { OfflineBanner } from "@/components/offline-banner";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getI18n } from "@/lib/i18n";
import { LocaleProvider } from "@/lib/i18n-client";
import { parseTheme, THEME_COOKIE, themeAttribute } from "@/lib/theme";
import "../globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("common.productName"), template: `%s · ${t("common.productName")}` },
    description: t("web.tagline"),
    openGraph: {
      siteName: t("common.productName"),
      type: "website",
      locale: `${locale}_IN`,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F4ED" },
    { media: "(prefers-color-scheme: dark)", color: "#181614" },
  ],
};

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  // Every page is rendered per request so it can carry its own CSP nonce (ADR-043).
  await connection();
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const { t } = await getI18n();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang={raw} data-theme={themeAttribute(theme)}>
      <body className="flex min-h-dvh flex-col">
        <LocaleProvider locale={raw} messages={clientMessages(raw)}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow"
          >
            {t("web.skipToContent")}
          </a>
          <OfflineBanner />
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          <NaradFab />
        </LocaleProvider>
      </body>
    </html>
  );
}
