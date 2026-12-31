import { ReviewIdle } from "./application/review-idle.js";
export { ReviewIdle };
import { AssistantModule } from "../assistant/index.js";
import { Module } from "@nestjs/common";
import { OpsTimers } from "./application/ops-timers.js";
import { OutboxRetryService } from "./application/outbox-retry.service.js";
import { SystemStatusService } from "./application/system-status.service.js";
import { SystemController } from "./http/system.controller.js";

export { OpsTimers } from "./application/ops-timers.js";

/** Platform operations status (M8, ADR-034) and free-hosting housekeeping (ADR-058). */
@Module({
  imports: [AssistantModule],
  controllers: [SystemController],
  providers: [ReviewIdle, SystemStatusService, OutboxRetryService, OpsTimers],
  exports: [ReviewIdle, OpsTimers],
})
export class SystemModule {}
