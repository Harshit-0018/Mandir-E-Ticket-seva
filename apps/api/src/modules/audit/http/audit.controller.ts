import { Controller, Get, Inject, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AuditPage, AuditQuery } from "@mds/contracts";
import {
  CurrentTempleScope,
  RequirePlatformPermission,
  RequireTemplePermission,
} from "../../../common/auth/access.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { AuditService } from "../application/audit.service.js";

@ApiTags("audit")
@Controller()
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get("temples/:templeId/audit")
  @RequireTemplePermission("audit.read")
  @ApiOperation({ summary: "Audit log for one temple, newest first" })
  @ApiResponse({ status: 200, standardSchema: AuditPage })
  forTemple(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: AuditQuery }) q: AuditQuery,
  ): Promise<AuditPage> {
    return this.audit.listForTemple(scope, q);
  }

  @Get("admin/audit")
  @RequirePlatformPermission("platform.audit.read")
  @ApiOperation({ summary: "Platform-wide audit log, newest first" })
  @ApiResponse({ status: 200, standardSchema: AuditPage })
  all(@Query({ schema: AuditQuery }) q: AuditQuery): Promise<AuditPage> {
    return this.audit.listAll(q);
  }
}
