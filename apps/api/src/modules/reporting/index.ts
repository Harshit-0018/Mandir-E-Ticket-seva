import { Module } from "@nestjs/common";
import { ReportService } from "./application/report.service.js";
import { ReportController } from "./http/report.controller.js";

/** Read-only temple reports (M7, ADR-033). */
@Module({ controllers: [ReportController], providers: [ReportService] })
export class ReportingModule {}
