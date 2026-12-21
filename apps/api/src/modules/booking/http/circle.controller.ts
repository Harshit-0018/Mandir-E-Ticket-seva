import { Body, Controller, Get, Post, Header, HttpCode, Inject } from "@nestjs/common";
import { ApiTags, ApiResponse, ApiOperation } from "@nestjs/swagger";
import { CircleAction, CircleResult, CircleView } from "@mds/contracts";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { CircleService } from "../application/circle.service.js";
@ApiTags("account")
@Controller("me/circle")
export class CircleController {
  constructor(@Inject(CircleService) private readonly circles: CircleService) {}
  @Get()
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "My family circle with limited visit and queue information" })
  @ApiResponse({ status: 200, standardSchema: CircleView })
  async read(@CurrentPrincipal() p: Principal) {
    return { circle: await this.circles.read(p.userId) };
  }
  @Post()
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Manage a family circle, invitation, shared visit or check-in" })
  @ApiResponse({ status: 200, standardSchema: CircleResult })
  change(@CurrentPrincipal() p: Principal, @Body({ schema: CircleAction }) body: CircleAction) {
    return this.circles.change(p, body);
  }
}
