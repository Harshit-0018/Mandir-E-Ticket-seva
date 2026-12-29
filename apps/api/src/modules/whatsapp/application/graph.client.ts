import { ProviderGuard } from "../../../infra/provider-guard.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { clip } from "../domain/messages.js";

export const GRAPH = "https://graph.facebook.com";

export type Row = { id: string; title: string; description?: string };

/** Meta signs webhooks: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(raw body, app secret). */
export function metaSignatureValid(raw: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Minimal WhatsApp Cloud API client: text, buttons, lists and an image (ADR-048). No SDK. */
@Injectable()
export class WhatsappGraphClient {
  private readonly log = new Logger(WhatsappGraphClient.name);
  private readonly guard = new ProviderGuard();
  constructor(@Inject(ENV) private readonly env: Env) {}

  private get base() {
    return `${GRAPH}/${this.env.WHATSAPP_GRAPH_VERSION}/${this.env.WHATSAPP_PHONE_NUMBER_ID}`;
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await this.guard.request(() =>
      fetch(`${this.base}${path}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.env.WHATSAPP_ACCESS_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      }),
    );
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.warn(`WhatsApp send failed: HTTP ${res.status}`);
      throw new Error(`WhatsApp API ${res.status}`);
    }
    return json;
  }

  text(to: string, body: string) {
    return this.post("/messages", {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: clip(body, 4000), preview_url: false },
    });
  }

  /** Up to 3 reply buttons. */
  buttons(to: string, body: string, buttons: { id: string; title: string }[]) {
    return this.post("/messages", {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: clip(body, 1024) },
        action: {
          buttons: buttons
            .slice(0, 3)
            .map((b) => ({ type: "reply", reply: { id: b.id, title: clip(b.title, 20) } })),
        },
      },
    });
  }

  /** A list of up to 10 rows. */
  list(to: string, body: string, button: string, rows: Row[]) {
    return this.post("/messages", {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: clip(body, 1024) },
        action: {
          button: clip(button, 20),
          sections: [
            {
              title: clip(button, 24),
              rows: rows.slice(0, 10).map((r) => ({
                id: clip(r.id, 200),
                title: clip(r.title, 24),
                ...(r.description ? { description: clip(r.description, 72) } : {}),
              })),
            },
          ],
        },
      },
    });
  }

  /** Upload a PNG and send it as an image (the QR pass). */
  async image(to: string, png: Buffer, caption: string) {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "image/png");
    form.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "pass.png");
    const res = await this.guard.request(() =>
      fetch(`${this.base}/media`, {
        method: "POST",
        headers: { authorization: `Bearer ${this.env.WHATSAPP_ACCESS_TOKEN}` },
        body: form,
        signal: AbortSignal.timeout(20_000),
      }),
    );
    const json = (await res.json().catch(() => ({}))) as { id?: string };
    if (!res.ok || !json.id) throw new Error(`WhatsApp media upload ${res.status}`);
    return this.post("/messages", {
      messaging_product: "whatsapp",
      to,
      type: "image",
      image: { id: json.id, caption: clip(caption, 1024) },
    });
  }
}
