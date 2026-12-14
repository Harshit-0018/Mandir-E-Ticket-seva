"use client";

import { Button } from "@mds/ui-web";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

function standalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/**
 * "Install on this phone": shown only when the browser offers installation (Android Chrome, desktop
 * Chrome and Edge) and the console is not already open as an installed app. iPhones get a one-line hint
 * instead, because Safari has no install button for websites.
 */
export function InstallApp({ showIosHint = false }: { showIosHint?: boolean }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (standalone()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (prompt)
    return (
      <div className="flex flex-col gap-1">
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            await prompt.prompt();
            await prompt.userChoice.catch(() => undefined);
            setPrompt(null);
          }}
        >
          {t("pwa.install")}
        </Button>
        <p className="text-xs text-text-muted">{t("pwa.installHelp")}</p>
      </div>
    );
  if (ios && showIosHint) return <p className="text-sm text-text-muted">{t("pwa.iosHint")}</p>;
  return null;
}
