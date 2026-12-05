import { Controller, Get, Header, Inject, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { FestivalList, FestivalQuery } from "@mds/contracts";
import { Public } from "../../../common/auth/decorators.js";
import { FestivalService } from "../application/festival.service.js";

@ApiTags("catalog")
@Controller("catalog/festivals")
export class FestivalController {
  constructor(@Inject(FestivalService) private readonly festivals: FestivalService) {}

  @Get()
  @Public()
  @Header("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
  @ApiOperation({
    summary: "Festival calendar 2026–2028 (dates with how they were obtained and their source)",
  })
  @ApiResponse({ status: 200, standardSchema: FestivalList })
  list(@Query({ schema: FestivalQuery }) q: FestivalQuery): Promise<FestivalList> {
    return this.festivals.list(q);
  }
}
