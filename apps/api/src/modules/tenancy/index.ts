import { Module } from "@nestjs/common";
import { InvitationEmailHandler } from "./application/invitation-email.handler.js";
import { TenancyService } from "./application/tenancy.service.js";
import { JoinRequestEmailHandler } from "./application/join-request-email.handler.js";
import { PilotService } from "./application/pilot.service.js";
import { PilotController } from "./http/pilot.controller.js";
import { TenancyController } from "./http/tenancy.controller.js";

export { TenancyService, INVITATION_CREATED } from "./application/tenancy.service.js";
export { PilotService, JOIN_REQUEST_RECEIVED } from "./application/pilot.service.js";

@Module({
  controllers: [TenancyController, PilotController],
  providers: [TenancyService, InvitationEmailHandler, PilotService, JoinRequestEmailHandler],
  exports: [TenancyService],
})
export class TenancyModule {}
