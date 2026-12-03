import { Module } from "@nestjs/common";
import { AnnouncementService } from "./application/announcement.service.js";
import { PauseService } from "./application/pause.service.js";
import { OperationsController } from "./http/operations.controller.js";

export { AnnouncementService } from "./application/announcement.service.js";
export { PauseService } from "./application/pause.service.js";

/** Temple operations (M6): booking pauses and announcements. */
@Module({
  controllers: [OperationsController],
  providers: [PauseService, AnnouncementService],
  exports: [PauseService, AnnouncementService],
})
export class OperationsModule {}
