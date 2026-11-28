import { Global, Module } from "@nestjs/common";
import { OutboxDispatcher, OutboxWriter } from "./application/outbox.js";
import { OutboxWorker } from "./application/outbox-worker.js";

export {
  OutboxDispatcher,
  OutboxWriter,
  type DeliveredEvent,
  type OutboxEvent,
  type OutboxHandler,
} from "./application/outbox.js";
export { OutboxWorker } from "./application/outbox-worker.js";

@Global()
@Module({
  providers: [OutboxWriter, OutboxDispatcher, OutboxWorker],
  exports: [OutboxWriter, OutboxDispatcher, OutboxWorker],
})
export class OutboxModule {}
