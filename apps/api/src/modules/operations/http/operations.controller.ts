import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  Announcement,
  AnnouncementInput,
  AnnouncementList,
  BookingPause,
  BookingPauseList,
  CreatePauseBody,
  EndEmergencyBody,
  StartEmergencyBody,
  TempleEmergency,
  TempleEmergencyList,
} from "@mds/contracts";
import { z } from "zod";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { AnnouncementService } from "../application/announcement.service.js";
import { EmergencyService } from "../application/emergency.service.js";
import { PauseService } from "../application/pause.service.js";

const Uuid = z.uuid();

/** Temple workspace: booking pauses (ops officers and up) and announcements (managers and admins). */
@ApiTags("operations")
@Controller("temples/:templeId")
export class OperationsController {
  constructor(
    @Inject(PauseService) private readonly pauses: PauseService,
    @Inject(AnnouncementService) private readonly announcements: AnnouncementService,
    @Inject(EmergencyService) private readonly emergencies: EmergencyService,
  ) {}

  @Get("emergency")
  @RequireTemplePermission("bookings.read")
  @ApiOperation({ summary: "Emergency mode: the one in effect, if any, and recent ones" })
  @ApiResponse({ status: 200, standardSchema: TempleEmergencyList })
  listEmergencies(@CurrentTempleScope() scope: TempleScope): Promise<TempleEmergencyList> {
    return this.emergencies.list(scope.templeId);
  }

  @Post("emergency")
  @RequireTemplePermission("bookings.pause")
  @ApiOperation({
    summary: "Start emergency mode: stop new bookings, show the notice, tell today's devotees",
  })
  @ApiResponse({ status: 201, standardSchema: TempleEmergency })
  startEmergency(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: StartEmergencyBody }) body: StartEmergencyBody,
    @RequestId() requestId?: string,
  ): Promise<TempleEmergency> {
    return this.emergencies.start(scope.templeId, p, body, requestId);
  }

  @Post("emergency/:emergencyId/end")
  @HttpCode(200)
  @RequireTemplePermission("bookings.pause")
  @ApiOperation({ summary: "End emergency mode: bookings reopen and today's devotees are told" })
  @ApiResponse({ status: 200, standardSchema: TempleEmergency })
  endEmergency(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("emergencyId", { schema: Uuid }) emergencyId: string,
    @Body({ schema: EndEmergencyBody }) body: EndEmergencyBody,
    @RequestId() requestId?: string,
  ): Promise<TempleEmergency> {
    return this.emergencies.end(scope.templeId, p, emergencyId, body, requestId);
  }

  @Get("pauses")
  @RequireTemplePermission("bookings.read")
  @ApiOperation({ summary: "Current, upcoming and recent booking pauses" })
  @ApiResponse({ status: 200, standardSchema: BookingPauseList })
  listPauses(@CurrentTempleScope() scope: TempleScope): Promise<BookingPauseList> {
    return this.pauses.list(scope.templeId);
  }

  @Post("pauses")
  @RequireTemplePermission("bookings.pause")
  @ApiOperation({ summary: "Pause new bookings for a darshan type or the whole temple" })
  @ApiResponse({ status: 201, standardSchema: BookingPause })
  pause(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CreatePauseBody }) body: CreatePauseBody,
    @RequestId() requestId?: string,
  ): Promise<BookingPause> {
    return this.pauses.create(scope.templeId, p, body, requestId);
  }

  @Delete("pauses/:pauseId")
  @RequireTemplePermission("bookings.pause")
  @ApiOperation({ summary: "Lift a pause (bookings resume)" })
  @ApiResponse({ status: 200, standardSchema: BookingPause })
  resume(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("pauseId", { schema: Uuid }) pauseId: string,
    @RequestId() requestId?: string,
  ): Promise<BookingPause> {
    return this.pauses.lift(scope.templeId, p, pauseId, requestId);
  }

  @Get("announcements")
  @RequireTemplePermission("temple.read")
  @ApiOperation({ summary: "Announcements (drafts, published and recently ended)" })
  @ApiResponse({ status: 200, standardSchema: AnnouncementList })
  listAnnouncements(@CurrentTempleScope() scope: TempleScope): Promise<AnnouncementList> {
    return this.announcements.list(scope.templeId);
  }

  @Post("announcements")
  @RequireTemplePermission("announcements.manage")
  @ApiOperation({ summary: "Create an announcement (draft, or published at once)" })
  @ApiResponse({ status: 201, standardSchema: Announcement })
  createAnnouncement(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: AnnouncementInput }) body: AnnouncementInput,
    @RequestId() requestId?: string,
  ): Promise<Announcement> {
    return this.announcements.create(scope.templeId, p, body, requestId);
  }

  @Put("announcements/:id")
  @RequireTemplePermission("announcements.manage")
  @ApiOperation({ summary: "Edit an announcement; publish: true publishes a draft" })
  @ApiResponse({ status: 200, standardSchema: Announcement })
  updateAnnouncement(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Body({ schema: AnnouncementInput }) body: AnnouncementInput,
    @RequestId() requestId?: string,
  ): Promise<Announcement> {
    return this.announcements.update(scope.templeId, p, id, body, requestId);
  }

  @Delete("announcements/:id")
  @RequireTemplePermission("announcements.manage")
  @ApiOperation({ summary: "Withdraw an announcement (kept for the record)" })
  @ApiResponse({ status: 200, standardSchema: Announcement })
  withdraw(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @RequestId() requestId?: string,
  ): Promise<Announcement> {
    return this.announcements.withdraw(scope.templeId, p, id, requestId);
  }
}
