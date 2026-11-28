import { Body, Controller, Get, Inject, Patch } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { MeResponse, UpdateMeBody } from "@mds/contracts";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { MeService } from "../application/me.service.js";

@ApiTags("account")
@ApiUnauthorizedResponse({ description: "Not signed in" })
@Controller("me")
export class MeController {
  constructor(@Inject(MeService) private readonly me: MeService) {}

  @Get()
  @ApiOperation({ summary: "Current user, platform roles and temple memberships" })
  @ApiResponse({ status: 200, standardSchema: MeResponse })
  get(@CurrentPrincipal() p: Principal): Promise<MeResponse> {
    return this.me.get(p);
  }

  @Patch()
  @ApiOperation({ summary: "Update name or preferred language" })
  @ApiResponse({ status: 200, standardSchema: MeResponse })
  update(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: UpdateMeBody }) body: UpdateMeBody,
    @RequestId() requestId?: string,
  ): Promise<MeResponse> {
    return this.me.update(p, body, requestId);
  }
}
