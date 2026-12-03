import { Controller, Get, Inject, Query } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { Public } from "../../../common/auth/decorators.js";
import { EMAIL_SENDER, type EmailSender } from "../application/email-sender.js";
import { CaptureEmailSender } from "../infra/email-senders.js";

/**
 * Test/E2E helper: read the latest captured email for an address.
 * Responds only when EMAIL_TRANSPORT=capture, which env validation forbids in production;
 * with any other transport it is indistinguishable from an unknown route (404).
 */
@ApiExcludeController()
@Controller("dev/mailbox")
export class DevMailboxController {
  constructor(@Inject(EMAIL_SENDER) private readonly sender: EmailSender) {}

  @Public()
  @Get()
  latest(@Query({ schema: z.object({ to: z.email() }) }) q: { to: string }) {
    if (!(this.sender instanceof CaptureEmailSender))
      throw new AppException("NOT_FOUND", 404, "Resource not found");
    const message = this.sender.latestTo(q.to);
    if (!message) throw new AppException("NOT_FOUND", 404, "No email for this address");
    // Attachments are summarised, not returned.
    const { attachments, ...rest } = message;
    return {
      ...rest,
      attachments: (attachments ?? []).map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        cid: a.cid,
        bytes: a.content.length,
      })),
    };
  }
}
