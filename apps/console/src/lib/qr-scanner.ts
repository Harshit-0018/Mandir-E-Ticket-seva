"use client";

import jsQR from "jsqr";

/** Minimal typing for the Barcode Detection API (Chrome/Android, not yet in TypeScript's DOM lib). */
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: {
      new (options: { formats: string[] }): BarcodeDetectorLike;
      getSupportedFormats(): Promise<string[]>;
    };
  }
}

/**
 * Reads QR codes from a playing <video>. Uses the browser's BarcodeDetector where it supports QR codes,
 * otherwise decodes canvas frames with jsQR (Safari, Firefox). Calls `onCode` once per distinct code.
 */
export async function startQrLoop(
  video: HTMLVideoElement,
  onCode: (code: string) => void,
): Promise<() => void> {
  let detector: BarcodeDetectorLike | null = null;
  try {
    if (window.BarcodeDetector && (await window.BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
      detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    }
  } catch {
    detector = null;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let stopped = false;
  let busy = false;

  const tick = async () => {
    if (stopped || busy || video.readyState < 2) return;
    busy = true;
    try {
      let code: string | null = null;
      if (detector) {
        code = (await detector.detect(video))[0]?.rawValue ?? null;
      } else if (ctx && video.videoWidth) {
        // Decode a centred square at most 640 px wide: fast enough on low-end phones.
        const size = Math.min(video.videoWidth, video.videoHeight, 640);
        canvas.width = size;
        canvas.height = size;
        const sx = (video.videoWidth - size) / 2;
        const sy = (video.videoHeight - size) / 2;
        ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
        const img = ctx.getImageData(0, 0, size, size);
        code = jsQR(img.data, size, size, { inversionAttempts: "dontInvert" })?.data ?? null;
      }
      if (code && !stopped) onCode(code);
    } catch {
      // Ignore a bad frame; the next one usually decodes.
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), 200);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

/** A stable random id for this browser, so scans can be traced to a device (not to a person). */
export function deviceId(): string {
  try {
    const k = "mds.scanner.device";
    const existing = window.localStorage.getItem(k);
    if (existing) return existing;
    const id = `web-${crypto.randomUUID().slice(0, 12)}`;
    window.localStorage.setItem(k, id);
    return id;
  } catch {
    return "web-unknown";
  }
}
