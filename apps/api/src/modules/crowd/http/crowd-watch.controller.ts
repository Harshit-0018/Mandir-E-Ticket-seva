import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { CreateCrowdWatch, CrowdWatch, CrowdWatchList } from "@mds/contracts";
import { z } from "zod";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { CrowdWatchService } from "../application/crowd-watch.service.js";

const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);

/** "Notify me when crowd is low" for the signed-in devotee (ADR-054). */
@ApiTags("crowd")
@Controller("me/crowd-watches")
export class CrowdWatchController {
  constructor(@Inject(CrowdWatchService) private readonly watches: CrowdWatchService) {}

  @Get()
  @ApiOperation({ summary: "Temples I asked to be told about when the crowd is low today" })
  @ApiResponse({ status: 200, standardSchema: CrowdWatchList })
  list(@CurrentPrincipal() p: Principal): Promise<CrowdWatchList> {
    return this.watches.list(p.userId);
  }

  @Post()
  @ApiOperation({ summary: "Tell me once today when the crowd at this temple is low" })
  @ApiResponse({ status: 201, standardSchema: CrowdWatch })
  watch(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CreateCrowdWatch }) body: CreateCrowdWatch,
  ): Promise<CrowdWatch> {
    return this.watches.watch(p.userId, body.templeSlug);
  }

  @Delete(":slug")
  @HttpCode(204)
  @ApiOperation({ summary: "Stop waiting for a low crowd at this temple" })
  async unwatch(
    @CurrentPrincipal() p: Principal,
    @Param("slug", { schema: Slug }) slug: string,
  ): Promise<void> {
    await this.watches.unwatch(p.userId, slug);
  }
}
