import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { CROWD_LOW_EVENT, CrowdLowPayload } from "@mds/contracts";
import { crowdLowCopy, PushService } from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";

/** Sends "crowd is low now" to everyone who asked (ADR-054). Best effort: PushService never throws. */
@Injectable()
export class CrowdWatchPushHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(CROWD_LOW_EVENT, async (event) => {
      const p = CrowdLowPayload.safeParse(event.payload);
      if (!p.success) return;
      const f = p.data;
      await this.push.notifyUsers(
        f.userIds,
        "CROWD_LOW",
        (locale) =>
          crowdLowCopy(locale, {
            templeName: f.templeNames[locale] ?? f.templeNames.en ?? f.templeSlug,
            source: f.source,
            waitMin: f.waitMin,
            waitMax: f.waitMax,
            demo: f.demo,
          }),
        `/crowd/${f.templeSlug}`,
      );
    });
  }
}
