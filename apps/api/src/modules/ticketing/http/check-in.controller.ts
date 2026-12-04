import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Query, Res } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  AdmitBody,
  GateOptions,
  IdempotencyKey,
  OfflinePack,
  OfflinePackQuery,
  ScanOutcome,
  VerifyScanBody,
} from "@mds/contracts";
import type { Response } from "express";
import { AppException } from "../../../common/app-exception.js";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { IdempotencyService } from "../../booking/index.js";
import { TempleGatesService } from "../../catalog/index.js";
import { CheckInService } from "../application/check-in.service.js";

/** Gate scanner (`checkin.perform`: gate staff, ops officers, managers, admins). */
@ApiTags("check-in")
@Controller("temples/:templeId")
export class CheckInController {
  constructor(
    @Inject(CheckInService) private readonly checkIn: CheckInService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(TempleGatesService) private readonly gates: TempleGatesService,
  ) {}

  @Get("gates")
  @RequireTemplePermission("checkin.perform")
  @ApiOperation({ summary: "Active entry gates, for the scanner's gate picker" })
  @ApiResponse({ status: 200, standardSchema: GateOptions })
  listGates(@CurrentTempleScope() scope: TempleScope): Promise<GateOptions> {
    return this.gates.listActive(scope.templeId);
  }

  @Get("check-ins/offline-pack")
  @RequireTemplePermission("checkin.perform")
  @ApiOperation({
    summary: "Today's (or tomorrow's) pass keys and bookings without names, for scanning without a network",
  })
  @ApiResponse({ status: 200, standardSchema: OfflinePack })
  offlinePack(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Query({ schema: OfflinePackQuery }) q: OfflinePackQuery,
  ): Promise<OfflinePack> {
    return this.checkIn.offlinePack(scope.templeId, p, q.date);
  }

  @Post("check-ins/verify")
  @HttpCode(200)
  @RequireTemplePermission("checkin.perform")
  @ApiOperation({ summary: "Check a scanned pass or typed reference without admitting anyone" })
  @ApiResponse({ status: 200, standardSchema: ScanOutcome })
  verify(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: VerifyScanBody }) body: VerifyScanBody,
  ): Promise<ScanOutcome> {
    return this.checkIn.verify(scope.templeId, p, body);
  }

  @Post("check-ins")
  @HttpCode(200)
  @RequireTemplePermission("checkin.perform")
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    description: "One per admission attempt; retries replay the result.",
  })
  @ApiOperation({ summary: "Admit people on a pass; refused scans return a non-VALID result" })
  @ApiResponse({ status: 200, standardSchema: ScanOutcome })
  async admit(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Body({ schema: AdmitBody }) body: AdmitBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ScanOutcome> {
    const k = IdempotencyKey.safeParse(key);
    if (!k.success) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Idempotency-Key header required",
        "Send a unique Idempotency-Key header.",
        [{ path: "Idempotency-Key", message: "Required" }],
      );
    }
    const r = await this.idempotency.run(
      p.userId,
      `POST /temples/${scope.templeId}/check-ins`,
      k.data,
      body,
      200,
      (tx) => this.checkIn.admit(tx, scope.templeId, p, body),
    );
    if (r.replayed) res.setHeader("Idempotent-Replayed", "true");
    return r.body;
  }
}
