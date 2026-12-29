import { ProviderGuard } from "../../../infra/provider-guard.js";
import { Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailSender } from "../application/email-sender.js";

export class SmtpEmailSender implements EmailSender {
  private readonly transport: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    const url = new URL(smtpUrl);
    for (const [name, value] of Object.entries({
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    })) {
      if (!url.searchParams.has(name)) url.searchParams.set(name, String(value));
    }
    this.transport = nodemailer.createTransport(url.toString());
  }

  async send(m: EmailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
      attachments: m.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
        cid: a.cid,
      })),
    });
  }
}

/** Development only: prints emails to the log (env validation forbids it in production). */
export class LogEmailSender implements EmailSender {
  private readonly logger = new Logger("Email");

  send(m: EmailMessage): Promise<void> {
    this.logger.warn(`[dev email] to=${m.to} subject="${m.subject}"\n${m.text}`);
    return Promise.resolve();
  }
}

/** Tests/E2E only: keeps emails in memory, readable through the dev mailbox endpoint. */
export class CaptureEmailSender implements EmailSender {
  readonly sent: (EmailMessage & { at: string })[] = [];

  send(m: EmailMessage): Promise<void> {
    this.sent.push({ ...m, at: new Date().toISOString() });
    if (this.sent.length > 500) this.sent.shift();
    return Promise.resolve();
  }

  latestTo(email: string): (EmailMessage & { at: string }) | undefined {
    return [...this.sent].reverse().find((m) => m.to === email.toLowerCase());
  }
}

/**
 * Brevo transactional email over HTTPS (port 443). For hosts that block outbound SMTP ports, such as
 * free cloud instances (ADR-038). Inline images are sent as attachments, and the HTML says so, because
 * the API does not support `cid:` references.
 */
export class BrevoEmailSender implements EmailSender {
  private readonly guard = new ProviderGuard();
  private readonly sender: { name?: string; email: string };

  constructor(
    private readonly apiKey: string,
    from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    const m = /^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/.exec(from);
    this.sender = m
      ? { ...(m[1] ? { name: m[1].trim() } : {}), email: m[2]!.trim() }
      : { email: from.trim() };
  }

  async send(m: EmailMessage): Promise<void> {
    const inline = (m.attachments ?? []).filter((a) => a.cid);
    let html = m.html;
    for (const a of inline) {
      html = html?.replace(
        new RegExp(`<img[^>]*src="cid:${a.cid}"[^>]*>`, "g"),
        `<strong>Your QR pass is attached to this email (${a.filename}).</strong>`,
      );
    }
    const res = await this.guard.request(() =>
      this.fetchImpl("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": this.apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: this.sender,
          to: [{ email: m.to }],
          subject: m.subject,
          textContent: m.text,
          ...(html ? { htmlContent: html } : {}),
          ...(m.attachments?.length
            ? {
                attachment: m.attachments.map((a) => ({
                  name: a.filename,
                  content: a.content.toString("base64"),
                })),
              }
            : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      }),
    );
    if (!res.ok) {
      throw new Error(`Brevo refused the email: ${res.status}`);
    }
  }
}
