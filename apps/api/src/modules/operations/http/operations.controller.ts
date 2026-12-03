import { Body, Controller, Delete, Get, Inject, Param, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  Announcement,
  AnnouncementInput,
  AnnouncementList,
  BookingPause,
  BookingPauseList,
  CreatePauseBody,
} from "@mds/contracts";
import { z } from "zod";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { AnnouncementService } from "../application/announcement.service.js";
import { PauseService } from "../application/pause.service.js";

const Uuid = z.uuid();

/** Temple workspace: booking pauses (ops officers and up) and announcements (managers and admins). */
@ApiTags("operations")
@Controller("temples/:templeId")
export class OperationsController {
  constructor(
    @Inject(PauseService) private readonly pauses: PauseService,
    @Inject(AnnouncementService) private readonly announcements: AnnouncementService,
  ) {}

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
