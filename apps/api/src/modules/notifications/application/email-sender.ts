export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Inline images (referenced from html as cid:<cid>) or files. */
  attachments?: { filename: string; content: Buffer; contentType: string; cid?: string }[];
}

/** Channel adapter interface (ADR-020). Implementations live in infra/. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_SENDER = Symbol("EMAIL_SENDER");
