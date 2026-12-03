"use client";

import type { BookingPass } from "@mds/contracts";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** The booking's signed QR pass. Rendered on the device; the token holds no personal data. */
export function EntryPass({
  bookingRef,
  pax,
  admitted,
}: {
  bookingRef: string;
  pax: number;
  admitted: number;
}) {
  const [pass, setPass] = useState<BookingPass | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .GET("/v1/bookings/{ref}/pass", { params: { path: { ref: bookingRef } } })
      .then(async ({ data }) => {
        if (!live) return;
        if (!data) return setFailed(true);
        setPass(data);
        // Dark modules on white with a quiet zone: scans reliably in sunlight and on dimmed screens.
        const s = await QRCode.toString(data.token, {
          type: "svg",
          errorCorrectionLevel: "M",
          margin: 2,
          color: { dark: "#000000", light: "#ffffff" },
        });
        if (live) setSvg(s);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [bookingRef]);

  return (
    <section
      aria-labelledby="pass-heading"
      className="flex flex-col items-center gap-3 rounded-lg border-2 border-primary/40 bg-surface p-5 text-center sm:p-6"
    >
      <h2 id="pass-heading" className="text-xl font-semibold">
        {t("pass.title")}
      </h2>
      {failed ? (
        <p role="status">{t("pass.unavailable")}</p>
      ) : !svg || !pass ? (
        <p role="status" className="text-text-muted">
          {t("pass.loading")}
        </p>
      ) : (
        <>
          {pass.demo && (
            <p className="rounded-md bg-warning/15 px-3 py-1 text-sm font-medium">{t("pass.demo")}</p>
          )}
          <div
            role="img"
            aria-label={t("pass.qrLabel", { ref: pass.ref })}
            className="w-full max-w-[18rem] rounded-md bg-white p-1 [&>svg]:h-auto [&>svg]:w-full"
            // The SVG is generated locally by the qrcode library from the signed token (no external markup).
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="font-mono text-2xl tracking-widest">{pass.ref}</p>
          <p className="text-sm">{t("pass.help")}</p>
          <p className="text-sm text-text-muted">
            {t("pass.validity", {
              from: timeFmt.format(new Date(pass.validFrom)),
              until: timeFmt.format(new Date(pass.validUntil)),
            })}
          </p>
          {admitted > 0 && <p className="text-sm font-medium">{t("pass.entered", { admitted, pax })}</p>}
          <p className="text-xs text-text-muted">
            {t("pass.brightness")} {t("pass.fallback")}
          </p>
        </>
      )}
    </section>
  );
}
