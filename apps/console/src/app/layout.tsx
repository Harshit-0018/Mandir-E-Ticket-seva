import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import {
  CONSOLE_THEME_COOKIE,
  consolePalettes,
  consoleThemeCss,
  parseConsoleTheme,
} from "@/lib/console-theme";
import { SessionProvider } from "@/lib/session";
import { parseCollapsed, parseSidebarWidth, SIDEBAR_COOKIE, SIDEBAR_WIDTH_COOKIE } from "@/lib/shell-prefs";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Console", template: "%s · Mandir Darshan Seva Console" },
  description: "Temple operations and platform administration.",
  robots: { index: false, follow: false },
  applicationName: "MDS Console",
  appleWebApp: { capable: true, title: "MDS Console", statusBarStyle: "black-translucent" },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = parseConsoleTheme((await cookies()).get(CONSOLE_THEME_COOKIE)?.value);
  return { themeColor: consolePalettes[theme].background };
}

const THEME_CSS = consoleThemeCss();

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is rendered per request so it can carry its own CSP nonce (ADR-043).
  await connection();
  // The colour theme is read on the server so the first paint already has the person's choice (ADR-057).
  const jar = await cookies();
  const theme = parseConsoleTheme(jar.get(CONSOLE_THEME_COOKIE)?.value);
  const collapsed = parseCollapsed(jar.get(SIDEBAR_COOKIE)?.value);
  const width = parseSidebarWidth(jar.get(SIDEBAR_WIDTH_COOKIE)?.value);
  return (
    <html
      lang="en"
      data-theme={theme}
      data-sidebar={collapsed ? "collapsed" : "expanded"}
      style={{ ["--sidebar-w" as string]: `${width}px` }}
    >
      <head>
        {/* Static CSS built from our own palettes (no user input), allowed by the console's style-src. */}
        <style id="console-theme" dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      </head>
      <body>
        <OfflineBanner />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
