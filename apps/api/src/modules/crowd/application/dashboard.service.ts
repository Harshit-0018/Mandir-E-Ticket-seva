import { Inject, Injectable } from "@nestjs/common";
import type { OpsDashboard } from "@mds/contracts";
import { Clock } from "../../../common/clock.js";
import { BookingService } from "../../booking/index.js";
import { AnnouncementService, EmergencyService, PauseService } from "../../operations/index.js";
import { istToday } from "../../scheduling/index.js";
import { CheckInStatsService } from "../../ticketing/index.js";
import { AlertService } from "./alert.service.js";
import { ObservationService } from "./observation.service.js";

/** Today at a glance for temple staff: bookings, admissions, crowd, pauses and announcements. */
@Injectable()
export class DashboardService {
  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(CheckInStatsService) private readonly checkIns: CheckInStatsService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(PauseService) private readonly pauses: PauseService,
    @Inject(AnnouncementService) private readonly announcements: AnnouncementService,
    @Inject(AlertService) private readonly alerts: AlertService,
    @Inject(EmergencyService) private readonly emergencies: EmergencyService,
  ) {}

  async today(templeId: string): Promise<OpsDashboard> {
    const now = this.clock.now();
    const date = istToday(now);
    const [bookings, admittedLastHour, crowd, pauses, announcements, alerts, emergency] = await Promise.all([
      this.bookings.dayStats(templeId, date),
      this.checkIns.admittedSince(templeId, new Date(now.getTime() - 3_600_000)),
      this.observations.current(templeId),
      this.pauses.active(templeId),
      this.announcements.active(templeId),
      this.alerts.active(templeId),
      this.emergencies.current(templeId),
    ]);
    return { date, bookings, admittedLastHour, crowd, pauses, announcements, alerts, emergency };
  }
}
