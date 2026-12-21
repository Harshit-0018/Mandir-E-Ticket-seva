import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type AccountExport,
  MembershipSummary,
  PlatformRole,
  SupportedLocale,
  BookingMode,
  TempleRole,
} from "@mds/contracts";
import { and, asc, eq } from "drizzle-orm";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { AuditService } from "../../audit/index.js";
import {
  DemoQueueService,
  BookingService,
  CircleService,
  SavedAttendeesService,
  WaitlistService,
} from "../../booking/index.js";
import { CrowdWatchService } from "../../crowd/index.js";
import { UserLifecycleService } from "../../identity/index.js";
import { PushService } from "../../notifications/index.js";
import { WhatsappConversationService } from "../../whatsapp/index.js";
import { memberships, temples } from "../../tenancy/infra/schema.js";

/**
 * The person's rights over their own data (India's DPDP Act; ADR-033): a full export, and deletion
 * that cancels what is still upcoming and erases what identifies them, in one transaction.
 */
@Injectable()
export class PrivacyService {
  private readonly logger = new Logger(PrivacyService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(DemoQueueService) private readonly demo: DemoQueueService,
    @Inject(WaitlistService) private readonly waitlist: WaitlistService,
    @Inject(UserLifecycleService) private readonly users: UserLifecycleService,
    @Inject(PushService) private readonly push: PushService,
    @Inject(WhatsappConversationService) private readonly whatsapp: WhatsappConversationService,
    @Inject(CircleService) private readonly circles: CircleService,
    @Inject(SavedAttendeesService) private readonly saved: SavedAttendeesService,
    @Inject(CrowdWatchService) private readonly watches: CrowdWatchService,
  ) {}

  async export(p: Principal): Promise<AccountExport> {
    const [
      profile,
      bookings,
      demoQueue,
      waitlist,
      rows,
      notificationDevices,
      circle,
      savedAttendees,
      whatsappNumbers,
      crowdWatches,
    ] = await Promise.all([
      this.users.profile(p.userId),
      this.bookings.exportForUser(p.userId),
      this.demo.exportForUser(p.userId),
      this.waitlist.exportForUser(p.userId),
      this.db
        .select({
          membershipId: memberships.id,
          templeId: temples.id,
          templeSlug: temples.slug,
          templeName: temples.name,
          bookingMode: temples.bookingMode,
          role: memberships.role,
        })
        .from(memberships)
        .innerJoin(temples, eq(temples.id, memberships.templeId))
        .where(and(eq(memberships.userId, p.userId), eq(memberships.status, "ACTIVE")))
        .orderBy(asc(temples.name)),
      this.push.devicesForExport(p.userId),
      this.circles.exportForUser(p.userId),
      this.saved.exportForUser(p.userId),
      this.whatsapp.linksForExport(p.userId),
      this.watches.exportForUser(p.userId),
    ]);
    return {
      exportedAt: this.clock.now().toISOString(),
      profile: {
        ...profile,
        preferredLocale: SupportedLocale.parse(profile.preferredLocale),
        createdAt: profile.createdAt.toISOString(),
      },
      memberships: rows.map((r) =>
        MembershipSummary.parse({
          ...r,
          bookingMode: BookingMode.parse(r.bookingMode),
          role: TempleRole.parse(r.role),
        }),
      ),
      platformRoles: p.platformRoles.map((r) => PlatformRole.parse(r)),
      bookings,
      demoQueue,
      waitlist,
      circle,
      savedAttendees,
      notificationDevices,
      whatsappNumbers,
      crowdWatches,
    };
  }

  async deleteAccount(p: Principal, requestId?: string): Promise<void> {
    const now = this.clock.now();
    const result = await this.db.transaction(async (tx) => {
      const { email } = await this.users.lockForDeletion(tx, p.userId);
      // Cancellation audit rows name the account by id only (empty email is stored as null); the email is about to disappear.
      const actor = { userId: p.userId, email: "", name: "" };
      await this.circles.erase(tx, p.userId);
      await this.demo.remove(tx, p.userId);
      const leftWaitlist = await this.waitlist.closeForDeletedUser(tx, p.userId);
      const closed = await this.bookings.closeForDeletedUser(tx, actor);
      await this.push.removeAllForUser(tx, p.userId);
      const whatsappUnlinked = await this.whatsapp.removeAllForUser(tx, p.userId);
      const savedPeople = await this.saved.removeAllForUser(tx, p.userId);
      await this.watches.removeAllForUser(tx, p.userId);
      await this.users.anonymise(tx, p.userId, email, now);
      await this.audit.record(tx, {
        actor,
        action: "user.deleted",
        entity: "user",
        entityId: p.userId,
        after: {
          cancelledBookings: closed.cancelled,
          releasedHolds: closed.holdsReleased,
          leftWaitlist,
          savedPeople,
          whatsappUnlinked,
        },
        requestId,
      });
      return closed;
    });
    this.logger.log(`account ${p.userId} deleted (${result.cancelled} bookings cancelled)`);
  }
}
