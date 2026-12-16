import { Inject, Injectable } from "@nestjs/common";
import type { Principal } from "../../../common/auth/principal.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { AuditService } from "../../audit/index.js";
import { OutboxAdmin } from "../../outbox/index.js";

/** "Send again" for failed outgoing messages, recorded in the platform audit log (ADR-058). */
@Injectable()
export class OutboxRetryService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(OutboxAdmin) private readonly outbox: OutboxAdmin,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  retry(actor: Principal, eventType: string | undefined, requestId?: string): Promise<{ requeued: number }> {
    return this.db.transaction(async (tx) => {
      const requeued = await this.outbox.retry(tx, eventType);
      await this.audit.record(tx, {
        actor,
        action: "platform.outbox_retried",
        entity: "outbox",
        entityId: eventType ?? null,
        after: { eventType: eventType ?? "all", requeued },
        requestId,
      });
      return { requeued };
    });
  }
}
