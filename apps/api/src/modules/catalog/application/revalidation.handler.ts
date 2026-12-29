import { ProviderGuard } from "../../../infra/provider-guard.js";
import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { TEMPLE_PUBLISHED } from "./content.service.js";

/**
 * When content is published, asks the website to refresh its cached pages (ISR tags).
 * Delivered through the outbox, so a website outage is retried rather than lost.
 */
@Injectable()
export class RevalidationHandler implements OnModuleInit {
  private readonly logger = new Logger(RevalidationHandler.name);

  private readonly guard = new ProviderGuard();
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    for (const type of [TEMPLE_PUBLISHED, "tenancy.visibility_changed"])
      this.dispatcher.register(type, async (event) => {
        const { slug } = z.object({ slug: z.string() }).parse(event.payload);
        if (!this.env.WEB_REVALIDATE_SECRET) {
          this.logger.debug(`WEB_REVALIDATE_SECRET not set; skipping website refresh for ${slug}`);
          return;
        }
        const res = await this.guard.request(() =>
          fetch(`${(this.env.WEB_INTERNAL_URL ?? this.env.WEB_URL).replace(/\/$/, "")}/api/revalidate`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-revalidate-secret": this.env.WEB_REVALIDATE_SECRET,
            },
            body: JSON.stringify({ tags: ["catalog", `temple:${slug}`] }),
            signal: AbortSignal.timeout(5000),
          }),
        );
        if (!res.ok) throw new Error(`Website revalidation failed with HTTP ${res.status}`);
      });
  }
}
