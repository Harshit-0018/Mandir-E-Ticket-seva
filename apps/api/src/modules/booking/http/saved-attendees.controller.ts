import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Attendee, SavedAttendee, SavedAttendeeList } from "@mds/contracts";
import { z } from "zod";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { SavedAttendeesService } from "../application/saved-attendees.service.js";

const Uuid = z.uuid();

/** Family members saved for quick booking. Requires sign-in; only the caller's own. */
@ApiTags("account")
@Controller("me/attendees")
export class SavedAttendeesController {
  constructor(@Inject(SavedAttendeesService) private readonly saved: SavedAttendeesService) {}

  @Get()
  @ApiOperation({ summary: "People saved on my account for quick booking (name and age band)" })
  @ApiResponse({ status: 200, standardSchema: SavedAttendeeList })
  list(@CurrentPrincipal() p: Principal): Promise<SavedAttendeeList> {
    return this.saved.list(p.userId);
  }

  @Post()
  @ApiOperation({ summary: "Save a person (up to 12; names must differ)" })
  @ApiResponse({ status: 201, standardSchema: SavedAttendee })
  create(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: Attendee }) body: Attendee,
  ): Promise<SavedAttendee> {
    return this.saved.create(p, body);
  }

  @Put(":attendeeId")
  @ApiOperation({ summary: "Change a saved person's name or age band" })
  @ApiResponse({ status: 200, standardSchema: SavedAttendee })
  update(
    @CurrentPrincipal() p: Principal,
    @Param("attendeeId", { schema: Uuid }) id: string,
    @Body({ schema: Attendee }) body: Attendee,
  ): Promise<SavedAttendee> {
    return this.saved.update(p, id, body);
  }

  @Delete(":attendeeId")
  @HttpCode(204)
  @ApiOperation({ summary: "Remove a saved person" })
  @ApiResponse({ status: 204, description: "Removed" })
  async remove(
    @CurrentPrincipal() p: Principal,
    @Param("attendeeId", { schema: Uuid }) id: string,
  ): Promise<void> {
    await this.saved.remove(p, id);
  }
}
