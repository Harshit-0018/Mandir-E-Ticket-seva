import { Controller, Get, Header, Inject, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  AvailabilityCalendar,
  DayAvailability,
  PublicDarshanTypes,
  PublicSlot,
  SupportedLocale,
} from "@mds/contracts";
import { z } from "zod";
import { Public } from "../../../common/auth/decorators.js";
import { AvailabilityService } from "../application/availability.service.js";

const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);
const Uuid = z.uuid();
/** Schedules change at any time and availability with every booking (M4): cache only briefly. */
const CACHE = "public, max-age=15, s-maxage=15, stale-while-revalidate=30";

@ApiTags("availability")
@Public()
@Controller("catalog/temples/:slug/darshan-types")
export class AvailabilityController {
  constructor(@Inject(AvailabilityService) private readonly availability: AvailabilityService) {}

  @Get()
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Active darshan types of a temple that has slots on this platform" })
  @ApiResponse({ status: 200, standardSchema: PublicDarshanTypes })
  list(
    @Param("slug", { schema: Slug }) slug: string,
    @Query({ schema: z.object({ locale: SupportedLocale.default("en") }) }) q: { locale: SupportedLocale },
  ): Promise<PublicDarshanTypes> {
    return this.availability.darshanTypes(slug, q.locale);
  }

  @Get(":typeId/calendar")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Availability per day across the booking window" })
  @ApiResponse({ status: 200, standardSchema: AvailabilityCalendar })
  calendar(
    @Param("slug", { schema: Slug }) slug: string,
    @Param("typeId", { schema: Uuid }) typeId: string,
  ): Promise<AvailabilityCalendar> {
    return this.availability.calendar(slug, typeId);
  }

  @Get(":typeId/availability")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Slots on a date with a remaining-capacity bucket" })
  @ApiResponse({ status: 200, standardSchema: DayAvailability })
  day(
    @Param("slug", { schema: Slug }) slug: string,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Query({ schema: z.object({ date: z.iso.date() }) }) q: { date: string },
  ): Promise<DayAvailability> {
    return this.availability.day(slug, typeId, q.date);
  }
}

@ApiTags("availability")
@Public()
@Controller("catalog/slots")
export class PublicSlotController {
  constructor(@Inject(AvailabilityService) private readonly availability: AvailabilityService) {}

  @Get(":slotId")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "One bookable slot with its temple and darshan type" })
  @ApiResponse({ status: 200, standardSchema: PublicSlot })
  get(
    @Param("slotId", { schema: Uuid }) slotId: string,
    @Query({ schema: z.object({ locale: SupportedLocale.default("en") }) }) q: { locale: SupportedLocale },
  ): Promise<PublicSlot> {
    return this.availability.slot(slotId, q.locale);
  }
}
