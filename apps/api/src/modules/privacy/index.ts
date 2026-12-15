import { WhatsappModule } from "../whatsapp/index.js";
import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { CrowdModule } from "../crowd/index.js";
import { PrivacyService } from "./application/privacy.service.js";
import { PrivacyController } from "./http/privacy.controller.js";

/** DPDP rights of the signed-in person: data export and account deletion (M7, ADR-033). */
@Module({
  imports: [BookingModule, CrowdModule, WhatsappModule],
  controllers: [PrivacyController],
  providers: [PrivacyService],
})
export class PrivacyModule {}
