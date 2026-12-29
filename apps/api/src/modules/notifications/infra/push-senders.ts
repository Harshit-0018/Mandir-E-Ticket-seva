import { ProviderGuard } from "../../../infra/provider-guard.js";
import { Logger } from "@nestjs/common";
import type { PushMessage, PushResult, PushSender } from "../application/push-sender.js";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
/** Expo accepts up to 100 messages per request. */
const BATCH = 100;

/**
 * Expo's free push service (ADR-041): one HTTPS call reaches Android (FCM) and iOS (APNs). The optional access
 * token turns on Expo's "enhanced security", so only our server can send to our app's tokens.
 */
export class ExpoPushSender implements PushSender {
  private readonly guard = new ProviderGuard();
  constructor(
    private readonly accessToken?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(messages: PushMessage[]): Promise<PushResult[]> {
    const results: PushResult[] = [];
    for (let i = 0; i < messages.length; i += BATCH) {
      const batch = messages.slice(i, i + BATCH);
      const res = await this.guard.request(() =>
        this.fetchImpl(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
          },
          body: JSON.stringify(
            batch.map((m) => ({
              to: m.to,
              title: m.title,
              body: m.body,
              data: m.data,
              sound: "default",
              priority: "high",
              channelId: "default",
            })),
          ),
          signal: AbortSignal.timeout(10_000),
        }),
      );
      if (!res.ok) throw new Error(`Expo push responded ${res.status}`);
      const json = (await res.json()) as {
        data?: { status: "ok" | "error"; message?: string; details?: { error?: string } }[];
      };
      const tickets = json.data ?? [];
      batch.forEach((_, j) => {
        const t = tickets[j];
        results.push(
          t?.status === "ok"
            ? { ok: true, deviceGone: false }
            : {
                ok: false,
                deviceGone: t?.details?.error === "DeviceNotRegistered",
                error: t?.details?.error ?? t?.message ?? "no ticket",
              },
        );
      });
    }
    return results;
  }
}

/** Tests and E2E: keeps the last messages in memory (like the capture email sender). */
export class CapturePushSender implements PushSender {
  readonly sent: (PushMessage & { at: string })[] = [];

  send(messages: PushMessage[]): Promise<PushResult[]> {
    for (const m of messages) this.sent.push({ ...m, at: new Date().toISOString() });
    while (this.sent.length > 500) this.sent.shift();
    return Promise.resolve(messages.map(() => ({ ok: true, deviceGone: false })));
  }
}

/** Development without a phone: logs instead of sending. */
export class LogPushSender implements PushSender {
  private readonly log = new Logger("Push");

  send(messages: PushMessage[]): Promise<PushResult[]> {
    for (const m of messages) this.log.log(`[push] ${m.title} — ${m.body} (${m.data.path})`);
    return Promise.resolve(messages.map(() => ({ ok: true, deviceGone: false })));
  }
}
