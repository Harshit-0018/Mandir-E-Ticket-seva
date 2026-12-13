import { Controller, Get, Headers, HttpCode, Inject, Post, Query, Req, Res } from "@nestjs/common";
import { ApiExcludeEndpoint } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { Public } from "../../../common/auth/decorators.js";
import { ENV } from "../../../config/config.module.js";
import { type Env, whatsappEnabled } from "../../../config/env.js";
import { WhatsappConversationService, type Inbound } from "../application/conversation.service.js";
import { metaSignatureValid } from "../application/graph.client.js";

/** Only the parts of Meta's webhook payload we use; everything else is ignored. */
const Payload = z.object({
  object: z.string(),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              field: z.string(),
              value: z
                .object({
                  metadata: z.object({ phone_number_id: z.string() }).optional(),
                  messages: z
                    .array(
                      z.object({
                        id: z.string().max(200),
                        from: z.string().regex(/^\d{5,20}$/),
                        type: z.string(),
                        text: z.object({ body: z.string() }).optional(),
                        interactive: z
                          .object({
                            button_reply: z.object({ id: z.string().max(256) }).optional(),
                            list_reply: z.object({ id: z.string().max(256) }).optional(),
                          })
                          .optional(),
                      }),
                    )
                    .optional(),
                })
                .passthrough(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

const VerifyQuery = z.object({
  "hub.mode": z.string().optional(),
  "hub.verify_token": z.string().optional(),
  "hub.challenge": z.string().max(200).optional(),
});

/** WhatsApp Cloud API webhook (ADR-048). Off (404) until the four WhatsApp settings exist. */
@Controller("whatsapp")
export class WhatsappController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(WhatsappConversationService) private readonly convo: WhatsappConversationService,
  ) {}

  private assertOn() {
    if (!whatsappEnabled(this.env)) throw new AppException("NOT_FOUND", 404, "WhatsApp is not enabled");
  }

  /** Meta's one-time check when the webhook address is saved. */
  @Get("webhook")
  @Public()
  @ApiExcludeEndpoint()
  verify(@Query({ schema: VerifyQuery }) q: z.infer<typeof VerifyQuery>, @Res() res: Response) {
    this.assertOn();
    if (
      q["hub.mode"] === "subscribe" &&
      q["hub.verify_token"] === this.env.WHATSAPP_VERIFY_TOKEN &&
      q["hub.challenge"]
    ) {
      res.status(200).type("text/plain").send(q["hub.challenge"]);
      return;
    }
    throw new AppException("FORBIDDEN", 403, "Verification failed");
  }

  /** Incoming messages. Answered at once; the conversation runs in order per number in the background. */
  @Post("webhook")
  @Public()
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async receive(@Req() req: Request, @Headers("x-hub-signature-256") signature: string | undefined) {
    this.assertOn();
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    if (!metaSignatureValid(raw, signature, this.env.WHATSAPP_APP_SECRET ?? "")) {
      throw new AppException("UNAUTHENTICATED", 401, "Bad signature");
    }
    let json: unknown;
    try {
      json = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new AppException("VALIDATION_FAILED", 400, "Body is not JSON");
    }
    const parsed = Payload.safeParse(json);
    if (!parsed.success || parsed.data.object !== "whatsapp_business_account") return { ok: true };
    const inbound: Inbound[] = [];
    for (const e of parsed.data.entry)
      for (const ch of e.changes) {
        if (ch.field !== "messages") continue;
        if (ch.value.metadata && ch.value.metadata.phone_number_id !== this.env.WHATSAPP_PHONE_NUMBER_ID)
          continue;
        for (const m of ch.value.messages ?? []) {
          const reply = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id;
          const text = m.text?.body;
          inbound.push({
            id: m.id,
            from: m.from,
            ...(text ? { text: text.slice(0, 1000) } : {}),
            ...(reply ? { reply } : {}),
          });
        }
      }
    for (const m of await this.convo.firstSeen(inbound)) this.convo.enqueue(m);
    return { ok: true };
  }
}
