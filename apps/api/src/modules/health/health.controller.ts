import { Controller, Get, HttpStatus, Inject, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { HealthLive, HealthReady } from "@mds/contracts";
import type { Response } from "express";
import { Public } from "../../common/auth/decorators.js";
import { HealthService } from "./health.service.js";

@ApiTags("system")
@Public()
@Controller("health")
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get("live")
  @ApiOperation({ summary: "Liveness probe — the process is running" })
  @ApiResponse({ status: 200, description: "Alive", standardSchema: HealthLive })
  live(): HealthLive {
    return this.health.live();
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness probe — database, PostGIS and cache are reachable" })
  @ApiResponse({ status: 200, description: "Ready", standardSchema: HealthReady })
  @ApiResponse({ status: 503, description: "A dependency is down", standardSchema: HealthReady })
  async ready(@Res({ passthrough: true }) res: Response): Promise<HealthReady> {
    const result = await this.health.ready();
    if (result.status !== "ready") res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
