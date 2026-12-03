import { writeFileSync } from "node:fs";
import QRCode from "qrcode";

/**
 * Writes a Y4M video (one frame, looped by Chrome) showing `text` as a QR code, for Chrome's
 * --use-file-for-fake-video-capture. Pure Node: luma = QR pixels, chroma = neutral grey.
 */
export function writeQrVideo(path: string, text: string, size = 480): void {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 4;
  const scale = Math.floor((size * 0.8) / (n + 2 * quiet));
  const offset = Math.floor((size - scale * (n + 2 * quiet)) / 2);
  const y = Buffer.alloc(size * size, 255);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (!qr.modules.get(row, col)) continue;
      const x0 = offset + (col + quiet) * scale;
      const y0 = offset + (row + quiet) * scale;
      for (let dy = 0; dy < scale; dy++) y.fill(0, (y0 + dy) * size + x0, (y0 + dy) * size + x0 + scale);
    }
  }
  const chroma = Buffer.alloc((size / 2) * (size / 2), 128);
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from(`YUV4MPEG2 W${size} H${size} F10:1 Ip A1:1 C420jpeg\n`),
      Buffer.from("FRAME\n"),
      y,
      chroma,
      chroma,
    ]),
  );
}
