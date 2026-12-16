import { Body, Controller, Get, Header, HttpCode, Inject, Post } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { RetryOutboxBody, RetryOutboxResult, SystemStatus } from "@mds/contracts";
import { RequirePlatformPermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { OutboxRetryService } from "../application/outbox-retry.service.js";
import { SystemStatusService } from "../application/system-status.service.js";

@ApiTags("platform")
@Controller("admin/system")
export class SystemController {
  constructor(
    @Inject(SystemStatusService) private readonly system: SystemStatusService,
    @Inject(OutboxRetryService) private readonly retries: OutboxRetryService,
  ) {}

  @Get()
  @RequirePlatformPermission("platform.system.read")
  @Header("Cache-Control", "no-store")
  @ApiOperation({
    summary: "Platform health: dependencies, background jobs, outbox, recent server errors, totals",
  })
  @ApiResponse({ status: 200, standardSchema: SystemStatus })
  status(): Promise<SystemStatus> {
    return this.system.status();
  }

  @Post("outbox/retry")
  @HttpCode(200)
  @RequirePlatformPermission("platform.system.manage")
  @ApiOperation({ summary: "Send failed outgoing messages again (all, or one kind); audited" })
  @ApiResponse({ status: 200, standardSchema: RetryOutboxResult })
  retry(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: RetryOutboxBody }) body: RetryOutboxBody,
    @RequestId() requestId?: string,
  ): Promise<RetryOutboxResult> {
    return this.retries.retry(p, body.eventType, requestId);
  }
}
