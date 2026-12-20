import { Body, Controller, Get, Header, Headers, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { DemoBoard, QueueGate, QueueChange, QueueResult } from "@mds/contracts";
import { z } from "zod";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { DemoQueueService } from "../application/demo-queue.service.js";
const id = z.string().regex(/^[A-Z0-9]{10}$/);
@ApiTags("booking")
@Controller()
export class DemoQueueController {
  constructor(@Inject(DemoQueueService) private readonly queue: DemoQueueService) {}
  @Header("Cache-Control", "private, no-store")
  @Get("me/demo-queue/:ref")
  @ApiOperation({ summary: "Today's demo queue and your own token" })
  @ApiResponse({ status: 200, standardSchema: DemoBoard })
  mine(@Param("ref", { schema: id }) ref: string, @CurrentPrincipal() p: Principal) {
    return this.queue.read(ref, p.userId);
  }
  @Post("me/demo-queue/:ref")
  @HttpCode(200)
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiOperation({ summary: "Join or leave the simulated family queue" })
  @ApiResponse({ status: 200, standardSchema: QueueResult })
  change(
    @Param("ref", { schema: id }) ref: string,
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Body({ schema: QueueChange }) body: QueueChange,
  ) {
    return this.queue.change(ref, p, key, body);
  }
  @Header("Cache-Control", "private, no-store")
  @Get("temples/:templeId/demo-queue")
  @RequireTemplePermission("checkin.perform")
  @ApiOperation({ summary: "Demo gate board without private tokens" })
  @ApiResponse({ status: 200, standardSchema: DemoBoard })
  gate(@CurrentTempleScope() s: TempleScope) {
    return this.queue.read(s.templeId);
  }
  @Post("temples/:templeId/demo-queue")
  @HttpCode(200)
  @RequireTemplePermission("checkin.perform")
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiOperation({ summary: "Call the next group or simulate a single QR redemption" })
  @ApiResponse({ status: 200, standardSchema: QueueResult })
  run(
    @CurrentTempleScope() s: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Body({ schema: QueueGate }) body: QueueGate,
  ) {
    return this.queue.change(s.templeId, p, key, body);
  }
}
