import { Body, Controller, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { JoinWaitlistBody, WaitlistEntry, WaitlistList } from "@mds/contracts";
import { z } from "zod";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { WaitlistService } from "../application/waitlist.service.js";

const Uuid = z.uuid();

/** Devotee waitlist for full slots (R2, ADR-035). Requires sign-in; entries are the caller's own. */
@ApiTags("booking")
@Controller()
export class WaitlistController {
  constructor(@Inject(WaitlistService) private readonly waitlist: WaitlistService) {}

  @Post("waitlist")
  @ApiOperation({
    summary: "Join the waitlist of a full slot (joining again returns the open entry)",
    description:
      "When places free up they are offered in joining order: the places are held for you and you get an email with a link to finish the booking before the offer expires.",
  })
  @ApiResponse({ status: 201, standardSchema: WaitlistEntry })
  join(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: JoinWaitlistBody }) body: JoinWaitlistBody,
  ): Promise<WaitlistEntry> {
    return this.waitlist.join(p, body);
  }

  @Get("me/waitlist")
  @ApiOperation({ summary: "My waitlist entries (open ones, and closed ones for slots still ahead)" })
  @ApiResponse({ status: 200, standardSchema: WaitlistList })
  async mine(@CurrentPrincipal() p: Principal): Promise<WaitlistList> {
    return { items: await this.waitlist.mine(p) };
  }

  @Post("waitlist/:entryId/leave")
  @HttpCode(200)
  @ApiOperation({ summary: "Leave the waitlist (releases offered places for the next person)" })
  @ApiResponse({ status: 200, standardSchema: WaitlistEntry })
  leave(
    @CurrentPrincipal() p: Principal,
    @Param("entryId", { schema: Uuid }) entryId: string,
  ): Promise<WaitlistEntry> {
    return this.waitlist.leave(p, entryId);
  }
}
