import { Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailSender } from "../application/email-sender.js";

export class SmtpEmailSender implements EmailSender {
  private readonly transport: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transport = nodemailer.createTransport(smtpUrl);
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
