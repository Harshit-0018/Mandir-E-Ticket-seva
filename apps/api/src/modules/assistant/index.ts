import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/index.js";
import { CatalogModule } from "../catalog/index.js";
import { CrowdModule } from "../crowd/index.js";
import { PlanningModule } from "../planning/index.js";
import { AiService } from "./application/ai.service.js";
export { AiService };
import { NaradService } from "./application/narad.service.js";
export { NaradService };
import { NaradController } from "./http/narad.controller.js";

/** Narad ji, the grounded pilgrimage assistant (R3, ADR-040). */
@Module({
  imports: [CatalogModule, CrowdModule, CalendarModule, PlanningModule],
  controllers: [NaradController],
  providers: [NaradService, AiService],
  exports: [NaradService, AiService],
})
export class AssistantModule {}
