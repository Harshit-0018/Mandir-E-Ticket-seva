import { Controller, Get, Header, Inject, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { BestTimeQuery, BestTimeToVisit, TripPlan, TripPlanQuery } from "@mds/contracts";
import type { SupportedLocale } from "@mds/contracts";
import { Public } from "../../../common/auth/decorators.js";
import { BestTimeService } from "../application/best-time.service.js";
import { TripPlannerService } from "../application/trip-planner.service.js";

@ApiTags("planning")
@Controller()
export class PlanningController {
  constructor(
    @Inject(TripPlannerService) private readonly planner: TripPlannerService,
    @Inject(BestTimeService) private readonly bestTime: BestTimeService,
  ) {}

  @Get("trips/plan")
  @Public()
  @Header("Cache-Control", "public, max-age=60")
  @ApiOperation({
    summary:
      "Plan a pilgrimage of 1–5 temples: travel order, days, calmer hours (with data class), festivals, booking links",
  })
  @ApiResponse({ status: 200, standardSchema: TripPlan })
  plan(@Query({ schema: TripPlanQuery }) q: TripPlanQuery): Promise<TripPlan> {
    return this.planner.plan(q);
  }

  @Get("catalog/temples/:slug/best-time")
  @Public()
  @Header("Cache-Control", "public, max-age=300")
  @ApiOperation({ summary: "Best time to visit a temple: opening hours, usual waits, festival days" })
  @ApiResponse({ status: 200, standardSchema: BestTimeToVisit })
  best(
    @Param("slug") slug: string,
    @Query({ schema: BestTimeQuery }) q: { locale: SupportedLocale },
  ): Promise<BestTimeToVisit> {
    return this.bestTime.forTemple(slug, q.locale);
  }
}
