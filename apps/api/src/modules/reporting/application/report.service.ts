import { Inject, Injectable } from "@nestjs/common";
import { type DailyReportRow, REPORT_MAX_DAYS, type TempleReport } from "@mds/contracts";
import { sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { round1, totals, validRange } from "../domain/report.js";

type Raw = {
  date: string;
  slots: number;
  capacity: number;
  bookings: number;
  booked_pax: number;
  cancelled: number;
  admitted: number;
  no_shows: number;
  crowd_reports: number;
  wait_reports: number;
  avg_wait: number | null;
  simulated: number;
};

/**
 * Read-only daily operations report (M7). Reporting is a read model over other modules' tables
 * (ADR-033); it never writes. Dates are IST calendar days; contains no personal data.
 */
@Injectable()
export class ReportService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async daily(templeId: string, from: string, to: string): Promise<TempleReport> {
    if (!validRange(from, to)) {
      throw new AppException(
        "REPORT_RANGE_TOO_LONG",
        400,
        "Choose a shorter period",
        `A report covers 1 to ${REPORT_MAX_DAYS} days, with "from" on or before "to".`,
      );
    }
    const rows = await this.db.execute<Raw>(sql`
      with days as (
        select d::date as day from generate_series(${from}::date, ${to}::date, interval '1 day') d
      ),
      s as (
        select sl.local_date as day, count(*)::int as slots, coalesce(sum(inv.capacity), 0)::int as capacity
          from slots sl join slot_inventory inv on inv.slot_id = sl.id
         where sl.temple_id = ${templeId} and sl.local_date between ${from}::date and ${to}::date
         group by sl.local_date
      ),
      b as (
        select local_date::date as day,
               count(*) filter (where status in ('CONFIRMED','NO_SHOW'))::int as bookings,
               coalesce(sum(pax) filter (where status in ('CONFIRMED','NO_SHOW')), 0)::int as booked_pax,
               count(*) filter (where status in ('CANCELLED_BY_USER','CANCELLED_BY_TEMPLE'))::int as cancelled,
               coalesce(sum(admitted), 0)::int as admitted,
               count(*) filter (where status = 'NO_SHOW')::int as no_shows
          from bookings
         where temple_id = ${templeId} and local_date between ${from} and ${to}
         group by local_date
      ),
      c as (
        select (observed_at at time zone 'Asia/Kolkata')::date as day,
               count(*)::int as crowd_reports,
               count(*) filter (where metric = 'WAIT_MINUTES')::int as wait_reports,
               avg(value) filter (where metric = 'WAIT_MINUTES') as avg_wait,
               count(*) filter (where data_class = 'SIMULATED')::int as simulated
          from crowd_observations
         where temple_id = ${templeId}
           and observed_at >= (${from}::date::timestamp at time zone 'Asia/Kolkata')
           and observed_at < ((${to}::date + 1)::timestamp at time zone 'Asia/Kolkata')
         group by 1
      )
      select to_char(days.day, 'YYYY-MM-DD') as date,
             coalesce(s.slots, 0) as slots, coalesce(s.capacity, 0) as capacity,
             coalesce(b.bookings, 0) as bookings, coalesce(b.booked_pax, 0) as booked_pax,
             coalesce(b.cancelled, 0) as cancelled, coalesce(b.admitted, 0) as admitted,
             coalesce(b.no_shows, 0) as no_shows,
             coalesce(c.crowd_reports, 0) as crowd_reports, coalesce(c.wait_reports, 0) as wait_reports,
             c.avg_wait, coalesce(c.simulated, 0) as simulated
        from days
        left join s on s.day = days.day
        left join b on b.day = days.day
        left join c on c.day = days.day
       order by days.day`);

    const daily = rows.map((r) => ({
      date: r.date,
      slots: Number(r.slots),
      capacity: Number(r.capacity),
      bookings: Number(r.bookings),
      bookedPax: Number(r.booked_pax),
      cancelled: Number(r.cancelled),
      admitted: Number(r.admitted),
      noShows: Number(r.no_shows),
      crowdReports: Number(r.crowd_reports),
      avgReportedWaitMinutes: r.avg_wait === null ? null : round1(Number(r.avg_wait)),
      waitReports: Number(r.wait_reports),
    }));
    const reports = rows.reduce((n, r) => n + Number(r.crowd_reports), 0);
    const simulated = rows.reduce((n, r) => n + Number(r.simulated), 0);
    return {
      templeId,
      from,
      to,
      timeZone: "Asia/Kolkata",
      // Provenance (ADR-017): the database keeps simulated readings to demo temples only.
      crowdDataClass: reports === 0 ? null : simulated > 0 ? "SIMULATED" : "OBSERVED",
      generatedAt: this.clock.now().toISOString(),
      rows: daily.map(({ waitReports: _w, ...row }): DailyReportRow => row),
      totals: totals(daily),
    };
  }
}
