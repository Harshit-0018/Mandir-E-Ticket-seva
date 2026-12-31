import { Shutdown } from "../../../common/shutdown.js";
import { Controller, Get, Header, Inject, Logger, Param, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  CrowdForecast,
  CrowdOutlook,
  CrowdPattern,
  CurrentCrowd,
  type LiveEventType,
  Recommendations,
  TempleStatusNow,
} from "@mds/contracts";
import type { Request, Response } from "express";
import { z } from "zod";
import { Public } from "../../../common/auth/decorators.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AnnouncementService } from "../../operations/index.js";
import { AlertService } from "../application/alert.service.js";
import { ForecastService } from "../application/forecast.service.js";
import { InsightsService } from "../application/insights.service.js";
import { ObservationService } from "../application/observation.service.js";
import { OutlookService } from "../application/outlook.service.js";
import { PublicTempleResolver } from "../application/public-temple.resolver.js";

const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);
const Uuid = z.uuid();
const SHORT = "public, max-age=15, s-maxage=15, stale-while-revalidate=30";
const PATTERN = "public, max-age=300, s-maxage=300";
/** Keep proxies from closing idle streams. */
const HEARTBEAT_MS = 25_000;
/** Coalesce bursts of changes into one update per stream. */
const DEBOUNCE_MS = 300;
/** Clients reconnect after this long if the stream drops (EventSource does this by itself). */
const RETRY_MS = 5_000;

/**
 * Public crowd, status and recommendations for published temples (any booking mode), plus the live stream
 * (ADR-010). Every crowd value carries its data class; the stream sends full current state, never deltas, so a
 * reconnecting client is complete after its first two events.
 */
@ApiTags("crowd")
@Public()
@Controller("catalog/temples/:slug")
export class PublicCrowdController {
  private readonly log = new Logger(PublicCrowdController.name);

  constructor(
    @Inject(Shutdown) private readonly shutdown: Shutdown,
    @Inject(PublicTempleResolver) private readonly temples: PublicTempleResolver,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(AnnouncementService) private readonly announcements: AnnouncementService,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(AlertService) private readonly alerts: AlertService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(OutlookService) private readonly outlooks: OutlookService,
  ) {}

  private async statusNow(templeId: string): Promise<TempleStatusNow> {
    const [status, alerts] = await Promise.all([
      this.announcements.statusNow(templeId),
      this.alerts.publicActive(templeId),
    ]);
    return { ...status, alerts };
  }

  @Get("crowd")
  @Header("Cache-Control", SHORT)
  @ApiOperation({ summary: "Current crowd per zone, each value with its data class, time and confidence" })
  @ApiResponse({ status: 200, standardSchema: CurrentCrowd })
  async current(@Param("slug", { schema: Slug }) slug: string): Promise<CurrentCrowd> {
    return this.observations.current(await this.temples.idOf(slug));
  }

  @Get("crowd/outlook")
  @Header("Cache-Control", SHORT)
  @ApiOperation({
    summary:
      "Simple crowd outlook (ADR-051): five-state level now with its source and freshness, waiting range, advice, best window, today by hour and the next seven days",
  })
  @ApiResponse({ status: 200, standardSchema: CrowdOutlook })
  async outlook(@Param("slug", { schema: Slug }) slug: string): Promise<CrowdOutlook> {
    return this.outlooks.outlook(await this.temples.idOf(slug));
  }

  @Get("crowd/pattern")
  @Header("Cache-Control", PATTERN)
  @ApiOperation({ summary: "Typical waiting time by weekday and hour (historical or simulated)" })
  @ApiResponse({ status: 200, standardSchema: CrowdPattern })
  async pattern(@Param("slug", { schema: Slug }) slug: string): Promise<CrowdPattern> {
    return this.insights.pattern(await this.temples.idOf(slug));
  }

  @Get("status")
  @Header("Cache-Control", SHORT)
  @ApiOperation({
    summary: "Announcements, booking pauses and crowd alerts (Green/Yellow/Orange/Red) in effect",
  })
  @ApiResponse({ status: 200, standardSchema: TempleStatusNow })
  async status(@Param("slug", { schema: Slug }) slug: string): Promise<TempleStatusNow> {
    return this.statusNow(await this.temples.idOf(slug));
  }

  @Get("crowd/forecast")
  @Header("Cache-Control", PATTERN)
  @ApiOperation({
    summary:
      "Expected waiting time by hour for the next 14 days (FORECAST, or SIMULATED for demo temples), with festival days and the model's measured accuracy",
  })
  @ApiResponse({ status: 200, standardSchema: CrowdForecast })
  async forecast(@Param("slug", { schema: Slug }) slug: string): Promise<CrowdForecast> {
    return this.forecasts.forecast(await this.temples.idOf(slug));
  }

  @Get("darshan-types/:typeId/recommendations")
  @Header("Cache-Control", SHORT)
  @ApiOperation({
    summary: "Up to three suggested slots on a date, with reasons and the class of data behind them",
  })
  @ApiResponse({ status: 200, standardSchema: Recommendations })
  recommendations(
    @Param("slug", { schema: Slug }) slug: string,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Query({ schema: z.object({ date: z.iso.date() }) }) q: { date: string },
  ): Promise<Recommendations> {
    return this.insights.recommendations(slug, typeId, q.date);
  }

  @Get("live")
  @ApiProduces("text/event-stream")
  @ApiOperation({
    summary:
      "Server-sent events: `crowd` (CurrentCrowd) and `status` (TempleStatusNow), full state on connect and on change",
  })
  async stream(
    @Param("slug", { schema: Slug }) slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const templeId = await this.temples.idOf(slug); // 404 as problem+json before the stream starts
    if (res.destroyed) return;
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    res.write(`retry: ${RETRY_MS}\n\n`);

    let closed = false;
    let seq = 0;
    const timers = new Map<LiveEventType, NodeJS.Timeout>();
    const send = async (type: LiveEventType) => {
      try {
        const data =
          type === "crowd" ? await this.observations.current(templeId) : await this.statusNow(templeId);
        if (closed) return;
        res.write(`id: ${Date.now()}-${seq++}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch (err) {
        this.log.warn({ err }, "Live update failed");
      }
    };
    const schedule = (type: LiveEventType) => {
      if (closed || timers.has(type)) return;
      timers.set(
        type,
        setTimeout(() => {
          timers.delete(type);
          void send(type);
        }, DEBOUNCE_MS),
      );
    };

    const unsubscribe = this.live.subscribe(templeId, schedule);
    const heartbeat = setInterval(() => res.write(`: ping\n\n`), HEARTBEAT_MS);
    const close = () => {
      if (closed) return;
      closed = true;
      unsubscribe();
      clearInterval(heartbeat);
      for (const t of timers.values()) clearTimeout(t);
    };
    const remove = this.shutdown.stream(() => {
      close();
      res.end();
    });
    res.once("close", () => {
      remove();
      close();
    });
    if (closed) return;
    req.on("close", close);
    res.on("error", close);
    await send("crowd");
    if (!closed) await send("status");
  }
}
