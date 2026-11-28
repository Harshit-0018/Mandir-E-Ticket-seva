import { Module } from "@nestjs/common";
import { InvitationEmailHandler } from "./application/invitation-email.handler.js";
import { TenancyService } from "./application/tenancy.service.js";
import { TenancyController } from "./http/tenancy.controller.js";

export { TenancyService, INVITATION_CREATED } from "./application/tenancy.service.js";

@Module({
  controllers: [TenancyController],
  providers: [TenancyService, InvitationEmailHandler],
  exports: [TenancyService],
})
export class TenancyModule {}
