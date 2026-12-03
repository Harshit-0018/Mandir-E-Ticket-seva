import { Body, Controller, Delete, Get, HttpCode, Inject, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AccountExport, DeleteAccountBody, ProblemDetails } from "@mds/contracts";
import type { Response } from "express";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { PrivacyService } from "../application/privacy.service.js";

@ApiTags("account")
@ApiUnauthorizedResponse({ description: "Not signed in" })
@Controller("me")
export class PrivacyController {
  constructor(@Inject(PrivacyService) private readonly privacy: PrivacyService) {}

  @Get("export")
  @ApiOperation({ summary: "Download everything held about me (profile, staff access, bookings) as JSON" })
  @ApiResponse({ status: 200, standardSchema: AccountExport })
  async export(
    @CurrentPrincipal() p: Principal,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccountExport> {
    const data = await this.privacy.export(p);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="mandir-darshan-seva-my-data-${data.exportedAt.slice(0, 10)}.json"`,
    );
    return data;
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({
    summary: "Delete my account",
    description:
      "Cancels upcoming bookings (places return to availability), removes attendee names, signs out everywhere and erases name and email. Refused while the account has temple or platform staff access.",
  })
  @ApiResponse({ status: 204, description: "Deleted" })
  @ApiResponse({
    status: 409,
    description: "Staff access must be removed first",
    standardSchema: ProblemDetails,
  })
  async delete(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: DeleteAccountBody }) _body: DeleteAccountBody,
    @Res({ passthrough: true }) res: Response,
    @RequestId() requestId?: string,
  ): Promise<void> {
    await this.privacy.deleteAccount(p, requestId);
    res.setHeader("Cache-Control", "no-store");
    // Expire the session cookies on this browser too (the sessions themselves are already deleted).
    res.setHeader("Clear-Site-Data", '"cookies"');
  }
}
