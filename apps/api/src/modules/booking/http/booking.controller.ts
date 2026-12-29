import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  Booking,
  BookingList,
  BookingPass,
  CancelBookingBody,
  ConfirmBookingBody,
  CreateHoldBody,
  Hold,
  IdempotencyKey,
  MyBookingsQuery,
  TempleBookingList,
  TempleBookingsQuery,
} from "@mds/contracts";
import type { Response } from "express";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { BookingLane } from "../application/booking-lane.js";
import { BookingService } from "../application/booking.service.js";
import { IdempotencyService } from "../application/idempotency.service.js";

const Uuid = z.uuid();
const Ref = z
  .string()
  .regex(/^[0-9A-Za-z]{10}$/)
  .transform((s) => s.toUpperCase());
const IDEMPOTENCY_HEADER = {
  name: "Idempotency-Key",
  required: true,
  description: "Unique per intended action; retries with the same key replay the first response.",
};

function requireKey(raw: string | undefined): string {
  const parsed = IdempotencyKey.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(
      "VALIDATION_FAILED",
      400,
      "Idempotency-Key header required",
      "Send a unique Idempotency-Key header (8–128 letters, digits, '-' or '_').",
      [{ path: "Idempotency-Key", message: parsed.error.issues[0]?.message ?? "Required" }],
    );
  }
  return parsed.data;
}

/** Devotee booking: holds, confirmation, my bookings, cancellation. Requires sign-in. */
@ApiTags("booking")
@Controller()
export class BookingController {
  private readonly holds: BookingLane<Hold>;
  private readonly confirmations: BookingLane<Booking>;
  constructor(
    @Inject(BookingService) private readonly booking: BookingService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(ENV) env: Env,
  ) {
    const limit = Math.max(1, Math.floor((env.DB_POOL_MAX - 1) / 2));
    const backlog = Math.max(48, limit * 12);
    this.holds = new BookingLane(limit, backlog);
    this.confirmations = new BookingLane(limit, backlog);
  }

  @Post("holds")
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: "Hold places on a slot for a few minutes while the booking is completed" })
  @ApiResponse({ status: 201, standardSchema: Hold })
  async createHold(
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Body({ schema: CreateHoldBody }) body: CreateHoldBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Hold> {
    const validated = requireKey(key);
    const r = await this.holds.run(
      p.userId,
      validated,
      body,
      () =>
        this.idempotency.run(p.userId, "POST /holds", validated, body, 201, (tx) =>
          this.booking.createHold(tx, p, body),
        ),
      res,
      () => res.setHeader("Retry-After", "2"),
    );
    if (r.replayed) res.setHeader("Idempotent-Replayed", "true");
    return r.body;
  }

  @Get("holds/:holdId")
  @ApiOperation({ summary: "A hold of the signed-in user (to resume after a reload)" })
  @ApiResponse({ status: 200, standardSchema: Hold })
  getHold(
    @CurrentPrincipal() p: Principal,
    @Param("holdId", { schema: Uuid }) holdId: string,
  ): Promise<Hold> {
    return this.booking.getHold(p, holdId);
  }

  @Delete("holds/:holdId")
  @HttpCode(204)
  @ApiOperation({ summary: "Release a hold (no-op if it already ended)" })
  async releaseHold(
    @CurrentPrincipal() p: Principal,
    @Param("holdId", { schema: Uuid }) holdId: string,
  ): Promise<void> {
    await this.booking.releaseHold(p, holdId);
  }

  @Post("bookings")
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: "Confirm a hold as a booking with attendee details" })
  @ApiResponse({ status: 201, standardSchema: Booking })
  async confirm(
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Body({ schema: ConfirmBookingBody }) body: ConfirmBookingBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Booking> {
    const validated = requireKey(key);
    const r = await this.confirmations.run(
      p.userId,
      validated,
      body,
      () =>
        this.idempotency.run(p.userId, "POST /bookings", validated, body, 201, (tx) =>
          this.booking.confirm(tx, p, body),
        ),
      res,
      () => res.setHeader("Retry-After", "2"),
    );
    if (r.replayed) res.setHeader("Idempotent-Replayed", "true");
    return r.body;
  }

  @Get("me/bookings")
  @ApiOperation({ summary: "My upcoming or past bookings" })
  @ApiResponse({ status: 200, standardSchema: BookingList })
  async mine(
    @CurrentPrincipal() p: Principal,
    @Query({ schema: MyBookingsQuery }) q: MyBookingsQuery,
  ): Promise<BookingList> {
    return { items: await this.booking.myBookings(p, q.when) };
  }

  @Get("bookings/:ref")
  @ApiOperation({ summary: "One of my bookings" })
  @ApiResponse({ status: 200, standardSchema: Booking })
  get(@CurrentPrincipal() p: Principal, @Param("ref", { schema: Ref }) ref: string): Promise<Booking> {
    return this.booking.getBooking(p, ref);
  }

  @Get("bookings/:ref/pass")
  @ApiOperation({ summary: "Entry pass (signed QR token) of one of my confirmed bookings" })
  @ApiResponse({ status: 200, standardSchema: BookingPass })
  pass(@CurrentPrincipal() p: Principal, @Param("ref", { schema: Ref }) ref: string): Promise<BookingPass> {
    return this.booking.getPass(p, ref);
  }

  @Post("bookings/:ref/cancel")
  @HttpCode(200)
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: "Cancel one of my bookings before the cancellation cut-off" })
  @ApiResponse({ status: 200, standardSchema: Booking })
  async cancel(
    @CurrentPrincipal() p: Principal,
    @Headers("idempotency-key") key: string | undefined,
    @Param("ref", { schema: Ref }) ref: string,
    @Body({ schema: CancelBookingBody }) body: CancelBookingBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Booking> {
    const r = await this.idempotency.run(
      p.userId,
      `POST /bookings/${ref}/cancel`,
      requireKey(key),
      body,
      200,
      (tx) => this.booking.cancel(tx, p, ref, body.reason),
    );
    if (r.replayed) res.setHeader("Idempotent-Replayed", "true");
    return r.body;
  }
}

/** Temple workspace: bookings on a date (contains attendee names — `bookings.read`). */
@ApiTags("booking")
@Controller("temples/:templeId/bookings")
export class TempleBookingsController {
  constructor(@Inject(BookingService) private readonly booking: BookingService) {}

  @Get()
  @RequireTemplePermission("bookings.read")
  @ApiOperation({ summary: "Bookings on a date, optionally for one darshan type or reference" })
  @ApiResponse({ status: 200, standardSchema: TempleBookingList })
  list(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: TempleBookingsQuery }) q: z.infer<typeof TempleBookingsQuery>,
  ): Promise<TempleBookingList> {
    return this.booking.templeBookings(scope.templeId, q);
  }
}
