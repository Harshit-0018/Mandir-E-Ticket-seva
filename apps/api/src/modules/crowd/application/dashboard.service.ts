import { Inject, Injectable } from "@nestjs/common";
import type { OpsDashboard } from "@mds/contracts";
import { Clock } from "../../../common/clock.js";
import { BookingService } from "../../booking/index.js";
import {
  AnnouncementService,
  EmergencyService,
  PauseService,
  StaffAlertService,
} from "../../operations/index.js";
import { istToday, ScheduleService } from "../../scheduling/index.js";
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
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
    @Inject(StaffAlertService) private readonly staffAlerts: StaffAlertService,
  ) {}

  async today(templeId: string): Promise<OpsDashboard> {
    const now = this.clock.now();
    const date = istToday(now);
    const [
      bookings,
      admittedLastHour,
      admittedLast15m,
      slots,
      types,
      perSlot,
      crowd,
      pauses,
      announcements,
      alerts,
      emergency,
      staffAlerts,
    ] = await Promise.all([
      this.bookings.dayStats(templeId, date),
      this.checkIns.admittedSince(templeId, new Date(now.getTime() - 3_600_000)),
      this.checkIns.admittedSince(templeId, new Date(now.getTime() - 900_000)),
      this.schedule.listSlots(templeId, date),
      this.schedule.overview(templeId),
      this.bookings.slotDayStats(templeId, date),
      this.observations.current(templeId),
      this.pauses.active(templeId),
      this.announcements.active(templeId),
      this.alerts.active(templeId),
      this.emergencies.current(templeId),
      this.staffAlerts.active(templeId),
    ]);
    const typeName = new Map(types.darshanTypes.map((d) => [d.id, d.nameEn]));
    const sessions = slots.items.map((s) => ({
      slotId: s.id,
      darshanTypeName: typeName.get(s.darshanTypeId) ?? "",
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      localStart: s.localStart,
      localEnd: s.localEnd,
      status: s.status,
      capacity: s.capacity,
      people: perSlot.get(s.id)?.people ?? 0,
      admitted: perSlot.get(s.id)?.admitted ?? 0,
    }));
    return {
      date,
      bookings,
      admittedLastHour,
      admittedLast15m,
      sessions,
      staffAlerts,
      crowd,
      pauses,
      announcements,
      alerts,
      emergency,
    };
  }
}
