import { Module } from "@nestjs/common";
import { FestivalService } from "./application/festival.service.js";
import { FestivalController } from "./http/festival.controller.js";

export { FestivalService } from "./application/festival.service.js";

/** Festival calendar (R3, ADR-039). */
@Module({
  controllers: [FestivalController],
  providers: [FestivalService],
  exports: [FestivalService],
})
export class CalendarModule {}
