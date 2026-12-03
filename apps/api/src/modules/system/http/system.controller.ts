import { Controller, Get, Header, Inject } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { SystemStatus } from "@mds/contracts";
import { RequirePlatformPermission } from "../../../common/auth/access.js";
import { SystemStatusService } from "../application/system-status.service.js";

@ApiTags("platform")
@Controller("admin/system")
export class SystemController {
  constructor(@Inject(SystemStatusService) private readonly system: SystemStatusService) {}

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
}
