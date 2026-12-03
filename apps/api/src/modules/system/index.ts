import { Module } from "@nestjs/common";
import { SystemStatusService } from "./application/system-status.service.js";
import { SystemController } from "./http/system.controller.js";

/** Platform operations status (M8, ADR-034). */
@Module({ controllers: [SystemController], providers: [SystemStatusService] })
export class SystemModule {}
