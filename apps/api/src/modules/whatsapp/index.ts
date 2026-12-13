import { Module } from "@nestjs/common";
import { AssistantModule } from "../assistant/index.js";
import { BookingModule } from "../booking/index.js";
import { CatalogModule } from "../catalog/index.js";
import { IdentityModule } from "../identity/index.js";
import { OperationsModule } from "../operations/index.js";
import { PassesModule } from "../passes/index.js";
import { SchedulingModule } from "../scheduling/index.js";
import { WhatsappConversationService } from "./application/conversation.service.js";
import { WhatsappEmergencyHandler } from "./application/emergency.handler.js";
import { WhatsappGraphClient } from "./application/graph.client.js";
import { WhatsappController } from "./http/whatsapp.controller.js";

export { WhatsappConversationService } from "./application/conversation.service.js";

/** Book darshan and ask Narad ji on WhatsApp (ADR-048). Off until its four settings exist. */
@Module({
  imports: [
    AssistantModule,
    BookingModule,
    CatalogModule,
    IdentityModule,
    OperationsModule,
    PassesModule,
    SchedulingModule,
  ],
  controllers: [WhatsappController],
  providers: [WhatsappConversationService, WhatsappGraphClient, WhatsappEmergencyHandler],
  exports: [WhatsappConversationService],
})
export class WhatsappModule {}
