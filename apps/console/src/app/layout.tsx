import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Console", template: "%s · Mandir Darshan Seva Console" },
  description: "Temple operations and platform administration.",
  robots: { index: false, follow: false },
  applicationName: "MDS Console",
  appleWebApp: { capable: true, title: "MDS Console", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#862D27" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is rendered per request so it can carry its own CSP nonce (ADR-043).
  await connection();
  return (
    <html lang="en">
      <body>
        <OfflineBanner />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
