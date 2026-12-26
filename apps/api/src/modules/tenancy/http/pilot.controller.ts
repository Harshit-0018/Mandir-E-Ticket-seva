import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  ChangeBookingModeBody,
  JoinRequest,
  JoinRequestAccepted,
  JoinRequestBody,
  JoinRequestList,
  JoinRequestStatus,
  RecordAuthorisationBody,
  RevokeAuthorisationBody,
  TempleAuthorisation,
  TempleAuthorisationList,
  TempleTenant,
  UpdateJoinRequestBody,
} from "@mds/contracts";
import { z } from "zod";
import { RequirePlatformPermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, Public, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { PilotService } from "../application/pilot.service.js";

const Uuid = z.uuid();
const ListQuery = z.object({
  offset: z.coerce.number().int().min(0).max(2147483647).optional(),
  status: JoinRequestStatus.optional(),
});

/** Pilot readiness (ADR-046). */
@ApiTags("pilot")
@Controller()
export class PilotController {
  constructor(@Inject(PilotService) private readonly pilot: PilotService) {}

  @Get("admin/temples/:id/authorisations")
  @RequirePlatformPermission("platform.temples.read")
  @ApiOperation({ summary: "A temple's written permissions and whether online booking is allowed" })
  @ApiResponse({ status: 200, standardSchema: TempleAuthorisationList })
  list(@Param("id", { schema: Uuid }) id: string): Promise<TempleAuthorisationList> {
    return this.pilot.listAuthorisations(id);
  }

  @Post("admin/temples/:id/authorisations")
  @RequirePlatformPermission("platform.temples.authorise")
  @ApiOperation({ summary: "Record a temple's written permission (the document stays outside the platform)" })
  @ApiResponse({ status: 201, standardSchema: TempleAuthorisation })
  record(
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Body({ schema: RecordAuthorisationBody }) body: RecordAuthorisationBody,
    @RequestId() requestId?: string,
  ): Promise<TempleAuthorisation> {
    return this.pilot.recordAuthorisation(p, id, body, requestId);
  }

  @Post("admin/temples/:id/authorisations/:authId/revoke")
  @HttpCode(200)
  @RequirePlatformPermission("platform.temples.authorise")
  @ApiOperation({ summary: "Revoke a permission (kept on record)" })
  @ApiResponse({ status: 200, standardSchema: TempleAuthorisation })
  revoke(
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Param("authId", { schema: Uuid }) authId: string,
    @Body({ schema: RevokeAuthorisationBody }) body: RevokeAuthorisationBody,
    @RequestId() requestId?: string,
  ): Promise<TempleAuthorisation> {
    return this.pilot.revokeAuthorisation(p, id, authId, body.reason, requestId);
  }

  @Put("admin/temples/:id/booking-mode")
  @RequirePlatformPermission("platform.temples.authorise")
  @ApiOperation({ summary: "Switch online booking on (NATIVE, needs permission) or off (INFO_ONLY)" })
  @ApiResponse({ status: 200, standardSchema: TempleTenant })
  bookingMode(
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Body({ schema: ChangeBookingModeBody }) body: ChangeBookingModeBody,
    @RequestId() requestId?: string,
  ): Promise<TempleTenant> {
    return this.pilot.changeBookingMode(p, id, body, requestId);
  }

  @Post("temple-requests")
  @Public()
  @HttpCode(202)
  @ApiOperation({ summary: '"For temples" form: a temple asks to join' })
  @ApiResponse({ status: 202, standardSchema: JoinRequestAccepted })
  async submit(@Body({ schema: JoinRequestBody }) body: JoinRequestBody) {
    await this.pilot.submitJoinRequest(body);
    return { received: true as const };
  }

  @Get("admin/temple-requests")
  @RequirePlatformPermission("platform.requests.manage")
  @ApiOperation({ summary: "Temple join requests" })
  @ApiResponse({ status: 200, standardSchema: JoinRequestList })
  async requests(@Query({ schema: ListQuery }) q: z.infer<typeof ListQuery>) {
    return { items: await this.pilot.listJoinRequests(q.status, q.offset) };
  }

  @Patch("admin/temple-requests/:id")
  @RequirePlatformPermission("platform.requests.manage")
  @ApiOperation({ summary: "Update a partnership stage, staff note and follow-up" })
  @ApiResponse({ status: 200, standardSchema: JoinRequest })
  update(
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Body({ schema: UpdateJoinRequestBody }) body: UpdateJoinRequestBody,
    @RequestId() requestId?: string,
  ): Promise<JoinRequest> {
    return this.pilot.updateJoinRequest(p, id, body, requestId);
  }
}
