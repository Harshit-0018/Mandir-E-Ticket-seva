import { Global, Module } from "@nestjs/common";
import { OutboxDispatcher, OutboxWriter } from "./application/outbox.js";
import { OutboxWorker } from "./application/outbox-worker.js";
import { OutboxAdmin } from "./application/outbox-admin.js";

export {
  OutboxDispatcher,
  OutboxWriter,
  type DeliveredEvent,
  type OutboxEvent,
  type OutboxHandler,
} from "./application/outbox.js";
export { OutboxWorker } from "./application/outbox-worker.js";
export { OutboxAdmin, sanitiseError } from "./application/outbox-admin.js";

@Global()
@Module({
  providers: [OutboxWriter, OutboxDispatcher, OutboxWorker, OutboxAdmin],
  exports: [OutboxWriter, OutboxDispatcher, OutboxWorker, OutboxAdmin],
})
export class OutboxModule {}
