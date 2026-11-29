import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  CreateTemplatesBody,
  DarshanType,
  DarshanTypeInput,
  DarshanTypeSchedule,
  DarshanTypeStatusBody,
  ScheduleExceptionInput,
  ScheduleOverview,
  Slot,
  SlotList,
  UpdateTemplateBody,
} from "@mds/contracts";
import { z } from "zod";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { ScheduleService } from "../application/schedule.service.js";

const Uuid = z.uuid();
const SlotQuery = z.object({ date: z.iso.date(), darshanTypeId: z.uuid().optional() });

/** Temple workspace: darshan types, weekly time windows, date exceptions and the resulting slots. */
@ApiTags("schedule")
@Controller("temples/:templeId")
export class ScheduleController {
  constructor(@Inject(ScheduleService) private readonly schedule: ScheduleService) {}

  @Get("schedule")
  @RequireTemplePermission("schedule.read")
  @ApiOperation({ summary: "Darshan types of the temple and whether it can have schedules" })
  @ApiResponse({ status: 200, standardSchema: ScheduleOverview })
  overview(@CurrentTempleScope() scope: TempleScope): Promise<ScheduleOverview> {
    return this.schedule.overview(scope.templeId);
  }

  @Post("darshan-types")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Create a darshan type (starts as DRAFT)" })
  @ApiResponse({ status: 201, standardSchema: DarshanType })
  create(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: DarshanTypeInput }) body: DarshanTypeInput,
    @RequestId() requestId?: string,
  ): Promise<DarshanType> {
    return this.schedule.createType(scope.templeId, p, body, requestId);
  }

  @Get("darshan-types/:typeId")
  @RequireTemplePermission("schedule.read")
  @ApiOperation({ summary: "A darshan type with its weekly windows, upcoming exceptions and slot summary" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  get(
    @CurrentTempleScope() scope: TempleScope,
    @Param("typeId", { schema: Uuid }) typeId: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.getSchedule(scope.templeId, typeId);
  }

  @Put("darshan-types/:typeId")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Update a darshan type; slots are regenerated if it is active" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  update(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Body({ schema: DarshanTypeInput }) body: DarshanTypeInput,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.updateType(scope.templeId, typeId, p, body, requestId);
  }

  @Post("darshan-types/:typeId/status")
  @HttpCode(200)
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Activate (generate slots) or deactivate (remove unbooked future slots)" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  setStatus(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Body({ schema: DarshanTypeStatusBody }) body: DarshanTypeStatusBody,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.setStatus(scope.templeId, typeId, p, body.status, requestId);
  }

  @Post("darshan-types/:typeId/templates")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Add a weekly time window on one or more weekdays" })
  @ApiResponse({ status: 201, standardSchema: DarshanTypeSchedule })
  addTemplates(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Body({ schema: CreateTemplatesBody }) body: CreateTemplatesBody,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.addTemplates(scope.templeId, typeId, p, body, requestId);
  }

  @Put("darshan-types/:typeId/templates/:templateId")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Change a weekly time window" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  updateTemplate(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Param("templateId", { schema: Uuid }) templateId: string,
    @Body({ schema: UpdateTemplateBody }) body: UpdateTemplateBody,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.updateTemplate(scope.templeId, typeId, templateId, p, body, requestId);
  }

  @Delete("darshan-types/:typeId/templates/:templateId")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Remove a weekly time window" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  deleteTemplate(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Param("templateId", { schema: Uuid }) templateId: string,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.deleteTemplate(scope.templeId, typeId, templateId, p, requestId);
  }

  @Post("darshan-types/:typeId/exceptions")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Close a date, change its capacity, or set custom timings" })
  @ApiResponse({ status: 201, standardSchema: DarshanTypeSchedule })
  addException(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Body({ schema: ScheduleExceptionInput }) body: ScheduleExceptionInput,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.addException(scope.templeId, typeId, p, body, requestId);
  }

  @Delete("darshan-types/:typeId/exceptions/:exceptionId")
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Remove a date exception (the weekly schedule applies again)" })
  @ApiResponse({ status: 200, standardSchema: DarshanTypeSchedule })
  deleteException(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("typeId", { schema: Uuid }) typeId: string,
    @Param("exceptionId", { schema: Uuid }) exceptionId: string,
    @RequestId() requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    return this.schedule.deleteException(scope.templeId, typeId, exceptionId, p, requestId);
  }

  @Get("slots")
  @RequireTemplePermission("schedule.read")
  @ApiOperation({ summary: "Slots on a date with exact capacity and review flags" })
  @ApiResponse({ status: 200, standardSchema: SlotList })
  slots(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: SlotQuery }) q: z.infer<typeof SlotQuery>,
  ): Promise<SlotList> {
    return this.schedule.listSlots(scope.templeId, q.date, q.darshanTypeId);
  }

  @Post("slots/:slotId/acknowledge")
  @HttpCode(200)
  @RequireTemplePermission("schedule.manage")
  @ApiOperation({ summary: "Mark a flagged slot as reviewed" })
  @ApiResponse({ status: 200, standardSchema: Slot })
  acknowledge(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("slotId", { schema: Uuid }) slotId: string,
    @RequestId() requestId?: string,
  ): Promise<Slot> {
    return this.schedule.acknowledgeSlot(scope.templeId, slotId, p, requestId);
  }
}
