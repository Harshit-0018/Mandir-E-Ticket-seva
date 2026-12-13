import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Hold, PublicDarshanType, TempleSummary } from "@mds/contracts";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import QRCode from "qrcode";
import { AppException } from "../../../common/app-exception.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { NaradService } from "../../assistant/index.js";
import { BookingService } from "../../booking/index.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { AUTH, type Auth } from "../../identity/index.js";
import { users } from "../../identity/infra/schema.js";
import { PassTokenService } from "../../passes/index.js";
import { AvailabilityService } from "../../scheduling/index.js";
import { clip, detectLocale, LANGUAGE_WORD, wa, type WaLocale } from "../domain/messages.js";
import { whatsappInbound, whatsappLinks, whatsappSessions } from "../infra/schema.js";
import { type Row, WhatsappGraphClient } from "./graph.client.js";

/** One incoming message, already reduced to what the conversation needs. */
export type Inbound = { id: string; from: string; text?: string; reply?: string };

type Sel = { slug: string; temple: string; typeId?: string; type?: string; date?: string };
type State =
  | { s: "idle" }
  | { s: "email"; next: Next; sends: number }
  | { s: "code"; next: Next; email: string; sends: number; tries: number }
  | ({ s: "temple" | "type" | "date" | "slot" } & Sel)
  | ({ s: "pax"; slotId: string; time: string; max: number } & Required<Sel>)
  | ({ s: "names"; holdId: string; pax: number; time: string } & Required<Sel>)
  | ({ s: "confirm"; holdId: string; pax: number; time: string; names: string[] } & Required<Sel>);
type Next = "book" | "bookings";
type Actor = { userId: string; email: string; name: string };

const SESSION_TTL_HOURS = 24;
const INBOUND_KEEP_DAYS = 7;
const MAX_OTP_SENDS = 3;
const MAX_CODE_TRIES = 5;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
const GREETING = /^(hi|hello|hey|menu|start|namaste|namaskar|नमस्ते|வணக்கம்)\W*$/i;

/**
 * The WhatsApp conversation (ADR-048): a small state machine over tap-to-choose lists and buttons that books
 * through the same BookingService as the website, so capacity, authorisation and demo rules all still apply.
 * Anything that is not part of a booking step goes to Narad ji.
 */
@Injectable()
export class WhatsappConversationService {
  private readonly log = new Logger(WhatsappConversationService.name);
  /** Messages from one number are handled in order; different numbers run side by side. */
  private readonly chains = new Map<string, Promise<void>>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(WhatsappGraphClient) private readonly graph: WhatsappGraphClient,
    @Inject(BookingService) private readonly booking: BookingService,
    @Inject(AvailabilityService) private readonly availability: AvailabilityService,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(NaradService) private readonly narad: NaradService,
    @Inject(PassTokenService) private readonly passes: PassTokenService,
  ) {}

  /** Record message ids; returns only the messages not seen before (Meta retries deliveries). */
  async firstSeen(messages: Inbound[]): Promise<Inbound[]> {
    if (messages.length === 0) return [];
    const rows = await this.db
      .insert(whatsappInbound)
      .values(messages.map((m) => ({ messageId: m.id })))
      .onConflictDoNothing()
      .returning({ id: whatsappInbound.messageId });
    const fresh = new Set(rows.map((r) => r.id));
    return messages.filter((m) => fresh.has(m.id));
  }

  enqueue(m: Inbound): void {
    const prev = this.chains.get(m.from) ?? Promise.resolve();
    const next = prev
      .then(() => this.handle(m))
      .catch((e: unknown) => this.log.error(`WhatsApp message failed: ${(e as Error).message}`));
    this.chains.set(m.from, next);
    void next.finally(() => {
      if (this.chains.get(m.from) === next) this.chains.delete(m.from);
    });
  }

  /** Resolves once every queued message has been handled (tests and graceful shutdown). */
  async idle(): Promise<void> {
    while (this.chains.size > 0) await Promise.all([...this.chains.values()]);
  }

  async handle(m: Inbound): Promise<void> {
    await this.forgetOld();
    const session = await this.load(m.from);
    const locale = m.text ? detectLocale(m.text, session.locale) : session.locale;
    const ctx = { to: m.from, locale };
    try {
      const state = await this.step(ctx, session.state, m);
      await this.save(m.from, locale, state);
    } catch (e) {
      this.log.warn(`WhatsApp step failed: ${(e as Error).message}`);
      await this.graph.text(m.from, wa(locale, "error"));
      await this.save(m.from, locale, { s: "idle" });
    }
  }

  // ---------- the conversation ----------

  private async step(c: Ctx, st: State, m: Inbound): Promise<State> {
    const text = m.text?.trim() ?? "";
    const reply = m.reply ?? "";

    if (GREETING.test(text) || LANGUAGE_WORD.test(text) || reply === "menu") {
      await this.releaseIfHeld(m.from, st);
      await this.menu(c);
      return { s: "idle" };
    }
    if (/^book$/i.test(text) || reply === "menu:book") {
      await this.releaseIfHeld(m.from, st);
      return this.needLink(c, "book");
    }
    if (/^(my bookings|bookings)$/i.test(text) || reply === "menu:bookings")
      return this.needLink(c, "bookings");
    if (reply === "menu:ask") {
      await this.graph.text(c.to, wa(c.locale, "askPrompt"));
      return { s: "idle" };
    }

    switch (st.s) {
      case "email":
        return this.onEmail(c, st, text);
      case "code":
        return this.onCode(c, st, text);
      case "temple":
        if (reply.startsWith("t:")) return this.pickType(c, reply.slice(2));
        if (text) return this.pickTemple(c, text);
        break;
      case "type":
        if (reply.startsWith("d:")) return this.pickDate(c, st, reply.slice(2));
        break;
      case "date":
        if (reply.startsWith("day:")) return this.pickSlot(c, st, reply.slice(4));
        break;
      case "slot":
        if (reply.startsWith("s:")) return this.pickPax(c, st, reply.slice(2));
        if (reply.startsWith("day:")) return this.pickSlot(c, st, reply.slice(4));
        break;
      case "pax":
        if (reply.startsWith("p:")) return this.hold(c, st, Number(reply.slice(2)));
        break;
      case "names":
        if (/^cancel$/i.test(text) || reply === "c:no") return this.cancel(c, m.from, st);
        if (text) return this.onNames(c, st, text);
        break;
      case "confirm":
        if (reply === "c:yes") return this.confirm(c, m.from, st);
        if (reply === "c:no" || /^cancel$/i.test(text)) return this.cancel(c, m.from, st);
        break;
      case "idle":
        break;
    }
    if (text) {
      await this.ask(c, text, "slug" in st ? st.slug : undefined);
      return st.s === "idle" || st.s === "temple" ? { s: "idle" } : st;
    }
    await this.menu(c);
    return { s: "idle" };
  }

  private async menu(c: Ctx) {
    await this.graph.buttons(c.to, wa(c.locale, "welcome"), [
      { id: "menu:book", title: wa(c.locale, "menuBook") },
      { id: "menu:bookings", title: wa(c.locale, "menuBookings") },
      { id: "menu:ask", title: wa(c.locale, "menuAsk") },
    ]);
  }

  private async ask(c: Ctx, question: string, temple?: string) {
    const r = await this.narad.ask({
      question: clip(question, 500),
      locale: c.locale,
      ...(temple ? { temple } : {}),
    });
    const parts = [r.answer];
    for (const s of r.sections.slice(0, 4)) {
      const head = s.tone === "notice" ? `⚠️ *${s.title}*` : `*${s.title}*`;
      const src = s.source
        ? `\n_${wa(c.locale, "sources")}: ${s.source.title}${s.source.url ? ` ${s.source.url}` : ""}_`
        : "";
      parts.push(`${head}\n${s.lines.map((l) => `• ${l}`).join("\n")}${src}`);
    }
    if (r.suggestions.length)
      parts.push(
        r.suggestions
          .slice(0, 3)
          .map((q) => `→ ${q}`)
          .join("\n"),
      );
    parts.push(wa(c.locale, "more"));
    await this.graph.text(c.to, parts.join("\n\n"));
  }

  // ---------- linking (email code, reusing the website's sign-in codes) ----------

  private async needLink(c: Ctx, next: Next): Promise<State> {
    const actor = await this.actorFor(c.to);
    if (actor) return next === "book" ? this.listTemples(c) : this.showBookings(c, actor);
    await this.graph.text(c.to, wa(c.locale, "linkEmail"));
    return { s: "email", next, sends: 0 };
  }

  private async onEmail(c: Ctx, st: Extract<State, { s: "email" }>, text: string): Promise<State> {
    const email = text.toLowerCase();
    if (!EMAIL.test(email)) {
      await this.graph.text(c.to, wa(c.locale, "linkBadEmail"));
      return st;
    }
    if (st.sends >= MAX_OTP_SENDS) {
      await this.menu(c);
      return { s: "idle" };
    }
    await this.auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
    await this.graph.text(c.to, wa(c.locale, "linkCodeSent", { email }));
    return { s: "code", next: st.next, email, sends: st.sends + 1, tries: 0 };
  }

  private async onCode(c: Ctx, st: Extract<State, { s: "code" }>, text: string): Promise<State> {
    const otp = text.replace(/\s/g, "");
    if (EMAIL.test(text.trim()))
      return this.onEmail(c, { s: "email", next: st.next, sends: st.sends }, text.trim());
    let userId: string | null = null;
    if (/^\d{6}$/.test(otp)) {
      try {
        const r = await this.auth.api.signInEmailOTP({ body: { email: st.email, otp } });
        userId = r.user.id;
      } catch {
        userId = null;
      }
    }
    if (!userId) {
      if (st.tries + 1 >= MAX_CODE_TRIES) {
        await this.menu(c);
        return { s: "idle" };
      }
      await this.graph.text(c.to, wa(c.locale, "linkBadCode"));
      return { ...st, tries: st.tries + 1 };
    }
    await this.db
      .insert(whatsappLinks)
      .values({ waId: c.to, userId })
      .onConflictDoUpdate({ target: whatsappLinks.waId, set: { userId, linkedAt: sql`now()` } });
    await this.graph.text(c.to, wa(c.locale, "linked", { email: st.email }));
    const actor = await this.actorFor(c.to);
    if (!actor) return { s: "idle" };
    return st.next === "book" ? this.listTemples(c) : this.showBookings(c, actor);
  }

  private async actorFor(waId: string): Promise<Actor | null> {
    const [row] = await this.db
      .select({ userId: users.id, email: users.email, name: users.name })
      .from(whatsappLinks)
      .innerJoin(users, eq(users.id, whatsappLinks.userId))
      .where(and(eq(whatsappLinks.waId, waId), isNull(users.deletedAt)));
    return row ?? null;
  }

  // ---------- booking steps ----------

  private async bookable(c: Ctx, q?: string): Promise<TempleSummary[]> {
    const base = { page: 1, pageSize: 10, locale: c.locale, radiusKm: 50, ...(q ? { q: clip(q, 100) } : {}) };
    const [real, demo] = await Promise.all([
      this.catalog.search({ ...base, bookingMode: "NATIVE" }),
      this.catalog.search({ ...base, bookingMode: "DEMO" }),
    ]);
    return [...real.items, ...demo.items].slice(0, 10);
  }

  private templeRows(list: TempleSummary[]): Row[] {
    return list.map((t) => ({
      id: `t:${t.slug}`,
      title: t.name,
      description: `${t.city}${t.bookingMode === "DEMO" ? " · DEMO" : ""}`,
    }));
  }

  private async listTemples(c: Ctx): Promise<State> {
    const list = await this.bookable(c);
    if (list.length === 0) {
      await this.graph.text(c.to, wa(c.locale, "noTemples"));
      return { s: "idle" };
    }
    await this.graph.list(c.to, wa(c.locale, "pickTemple"), wa(c.locale, "choose"), this.templeRows(list));
    return { s: "temple", slug: "", temple: "" };
  }

  /** Typed text while choosing a temple searches by name. */
  private async pickTemple(c: Ctx, q: string): Promise<State> {
    const list = await this.bookable(c, q);
    if (list.length === 0) {
      await this.ask(c, q);
      return { s: "idle" };
    }
    if (list.length === 1) return this.pickType(c, list[0]!.slug);
    await this.graph.list(c.to, wa(c.locale, "pickTemple"), wa(c.locale, "choose"), this.templeRows(list));
    return { s: "temple", slug: "", temple: "" };
  }

  private async pickType(c: Ctx, slug: string): Promise<State> {
    const profile = await this.catalog.profile(slug, c.locale);
    const temple = (profile.content.texts[profile.textsLocale] ?? profile.content.texts.en).name;
    const types = (await this.availability.darshanTypes(slug, c.locale)).items;
    if (types.length === 0) {
      await this.graph.text(c.to, wa(c.locale, "noTypes", { temple }));
      return { s: "idle" };
    }
    const rows: Row[] = types.slice(0, 10).map((t: PublicDarshanType) => ({
      id: `d:${t.id}`,
      title: t.name,
      description: t.pricePaise > 0 ? formatRupees(t.pricePaise, c.locale) : `${t.durationMinutes} min`,
    }));
    await this.graph.list(c.to, wa(c.locale, "pickType", { temple }), wa(c.locale, "choose"), rows);
    return { s: "type", slug, temple };
  }

  private async pickDate(c: Ctx, st: Sel, typeId: string): Promise<State> {
    const types = (await this.availability.darshanTypes(st.slug, c.locale)).items;
    const type = types.find((t) => t.id === typeId);
    if (!type) return this.pickType(c, st.slug);
    const cal = await this.availability.calendar(st.slug, typeId);
    const days = cal.days.filter((d) => d.state === "AVAILABLE" || d.state === "FILLING_FAST").slice(0, 10);
    if (days.length === 0) {
      await this.graph.text(c.to, wa(c.locale, "noDates"));
      return { s: "idle" };
    }
    const rows = days.map((d) => ({
      id: `day:${d.date}`,
      title: dateLabel(d.date, c.locale),
      description: d.note ?? undefined,
    }));
    await this.graph.list(c.to, wa(c.locale, "pickDate"), wa(c.locale, "choose"), rows);
    return { s: "date", slug: st.slug, temple: st.temple, typeId, type: type.name };
  }

  private async pickSlot(c: Ctx, st: Sel, date: string): Promise<State> {
    if (!st.typeId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return this.listTemples(c);
    const day = await this.availability.day(st.slug, st.typeId, date);
    const open = day.pause ? [] : day.slots.filter((s) => s.state !== "FULL").slice(0, 10);
    const label = dateLabel(date, c.locale);
    if (open.length === 0) {
      await this.graph.text(c.to, wa(c.locale, "noSlots", { date: label }));
      return this.pickDate(c, st, st.typeId);
    }
    const rows = open.map((s) => ({
      id: `s:${s.slotId}`,
      title: `${s.localStart}–${s.localEnd}`,
      description: s.state === "FILLING_FAST" ? "Filling fast" : undefined,
    }));
    await this.graph.list(c.to, wa(c.locale, "pickSlot", { date: label }), wa(c.locale, "choose"), rows);
    return { s: "slot", slug: st.slug, temple: st.temple, typeId: st.typeId, type: st.type, date };
  }

  private async pickPax(c: Ctx, st: Sel, slotId: string): Promise<State> {
    if (!st.typeId || !st.date) return this.listTemples(c);
    const types = (await this.availability.darshanTypes(st.slug, c.locale)).items;
    const type = types.find((t) => t.id === st.typeId);
    const day = await this.availability.day(st.slug, st.typeId, st.date);
    const slot = day.slots.find((s) => s.slotId === slotId);
    if (!type || !slot) return this.pickSlot(c, st, st.date);
    if (type.pricePaise > 0) {
      // Paid darshan is paid on the website (Razorpay checkout), never inside chat (ADR-048).
      await this.graph.text(
        c.to,
        wa(c.locale, "paid", {
          price: formatRupees(type.pricePaise, c.locale),
          link: this.web(c.locale, `/book?slot=${slotId}`),
        }),
      );
      return { s: "idle" };
    }
    const max = Math.min(type.maxGroupSize, 10);
    const rows = Array.from({ length: max }, (_, i) => ({ id: `p:${i + 1}`, title: String(i + 1) }));
    await this.graph.list(c.to, wa(c.locale, "pickPax"), wa(c.locale, "choose"), rows);
    return {
      s: "pax",
      slug: st.slug,
      temple: st.temple,
      typeId: st.typeId,
      type: st.type ?? type.name,
      date: st.date,
      slotId,
      time: `${slot.localStart}–${slot.localEnd}`,
      max,
    };
  }

  private async hold(c: Ctx, st: Extract<State, { s: "pax" }>, pax: number): Promise<State> {
    const actor = await this.actorFor(c.to);
    if (!actor) return this.needLink(c, "book");
    if (!Number.isInteger(pax) || pax < 1 || pax > st.max) return st;
    let hold: Hold;
    try {
      hold = await this.db.transaction((tx: Tx) =>
        this.booking.createHold(tx, actor, { slotId: st.slotId, pax }),
      );
    } catch (e) {
      if (e instanceof AppException) {
        await this.graph.text(c.to, `${e.detail ?? e.title}\n${wa(c.locale, "more")}`);
        return this.pickSlot(c, st, st.date);
      }
      throw e;
    }
    await this.graph.text(
      c.to,
      wa(c.locale, "held", {
        pax,
        min: Math.max(1, Math.floor(hold.expiresInSeconds / 60)),
        temple: st.temple,
        type: st.type,
        date: dateLabel(st.date, c.locale),
        time: st.time,
      }),
    );
    const { max: _max, slotId: _slot, ...rest } = st;
    return { ...rest, s: "names", holdId: hold.id, pax };
  }

  private async onNames(c: Ctx, st: Extract<State, { s: "names" }>, text: string): Promise<State> {
    const names = text
      .split(/[,،\n]/)
      .map((n) => n.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    if (names.length !== st.pax || names.some((n) => n.length > 80)) {
      await this.graph.text(c.to, wa(c.locale, "badNames", { pax: st.pax }));
      return st;
    }
    await this.graph.buttons(c.to, wa(c.locale, "confirmAsk", { names: names.join(", ") }), [
      { id: "c:yes", title: wa(c.locale, "confirm") },
      { id: "c:no", title: wa(c.locale, "cancel") },
    ]);
    return { ...st, s: "confirm", names };
  }

  private async confirm(c: Ctx, waId: string, st: Extract<State, { s: "confirm" }>): Promise<State> {
    const actor = await this.actorFor(waId);
    if (!actor) return this.needLink(c, "book");
    const attendees = st.names.map((displayName) => ({ displayName, ageBand: "ADULT" as const }));
    let ref: string;
    let demo: boolean;
    try {
      const b = await this.db.transaction((tx: Tx) =>
        this.booking.confirm(tx, actor, { holdId: st.holdId, attendees }),
      );
      ref = b.ref;
      demo = b.slot.temple.bookingMode === "DEMO";
    } catch (e) {
      if (e instanceof AppException && (e.status === 409 || e.status === 410 || e.status === 404)) {
        await this.graph.text(c.to, wa(c.locale, "holdExpired"));
        return { s: "idle" };
      }
      throw e;
    }
    const link = this.web(c.locale, `/bookings/${ref}`);
    const caption = wa(c.locale, "booked", {
      ref,
      temple: st.temple,
      type: st.type,
      date: dateLabel(st.date, c.locale),
      time: st.time,
      pax: st.pax,
      link,
    });
    const pass = await this.booking.getPass(actor, ref);
    const png = await QRCode.toBuffer(pass.token, { errorCorrectionLevel: "M", margin: 2, scale: 6 });
    await this.graph.image(c.to, png, demo ? `${caption}\n\n${wa(c.locale, "demo")}` : caption);
    return { s: "idle" };
  }

  private async cancel(c: Ctx, waId: string, st: State): Promise<State> {
    await this.releaseIfHeld(waId, st);
    await this.graph.text(c.to, wa(c.locale, "cancelled"));
    return { s: "idle" };
  }

  private async releaseIfHeld(waId: string, st: State) {
    if (st.s !== "names" && st.s !== "confirm") return;
    const actor = await this.actorFor(waId);
    if (actor) await this.booking.releaseHold(actor, st.holdId);
  }

  private async showBookings(c: Ctx, actor: Actor): Promise<State> {
    const list = await this.booking.myBookings(actor, "upcoming");
    if (list.length === 0) {
      await this.graph.text(c.to, wa(c.locale, "noBookings"));
      return { s: "idle" };
    }
    const lines = list
      .slice(0, 10)
      .map(
        (b) =>
          `• ${b.ref}: ${b.slot.temple.name}, ${dateLabel(b.slot.localDate, c.locale)} ${b.slot.localStart} (${b.pax})\n  ${this.web(c.locale, `/bookings/${b.ref}`)}`,
      );
    await this.graph.text(c.to, `${wa(c.locale, "bookingsHead")}\n\n${lines.join("\n")}`);
    return { s: "idle" };
  }

  // ---------- storage ----------

  private web(locale: WaLocale, path: string) {
    return `${this.env.WEB_URL.replace(/\/$/, "")}${locale === "en" ? "" : `/${locale}`}${path}`;
  }

  private async load(waId: string): Promise<{ locale: WaLocale; state: State }> {
    const [row] = await this.db.select().from(whatsappSessions).where(eq(whatsappSessions.waId, waId));
    if (!row) return { locale: "en", state: { s: "idle" } };
    return { locale: row.locale as WaLocale, state: row.state as State };
  }

  private async save(waId: string, locale: WaLocale, state: State) {
    await this.db
      .insert(whatsappSessions)
      .values({ waId, locale, state })
      .onConflictDoUpdate({ target: whatsappSessions.waId, set: { locale, state, updatedAt: sql`now()` } });
  }

  /** Chats silent for a day are forgotten; message ids are kept a week for de-duplication. */
  private async forgetOld() {
    await this.db
      .delete(whatsappSessions)
      .where(lt(whatsappSessions.updatedAt, sql`now() - make_interval(hours => ${SESSION_TTL_HOURS})`));
    await this.db
      .delete(whatsappInbound)
      .where(lt(whatsappInbound.receivedAt, sql`now() - make_interval(days => ${INBOUND_KEEP_DAYS})`));
  }

  /** Account deletion (M7): unlink every WhatsApp number of the person. */
  async removeAllForUser(tx: Tx, userId: string): Promise<number> {
    const rows = await tx.delete(whatsappLinks).where(eq(whatsappLinks.userId, userId)).returning();
    return rows.length;
  }

  /** Data export: linked numbers. */
  async linksForExport(userId: string): Promise<{ number: string; linkedAt: string }[]> {
    const rows = await this.db.select().from(whatsappLinks).where(eq(whatsappLinks.userId, userId));
    return rows.map((r) => ({ number: `+${r.waId}`, linkedAt: r.linkedAt.toISOString() }));
  }
}

type Ctx = { to: string; locale: WaLocale };

const formatRupees = (paise: number, locale: WaLocale) =>
  `₹${(paise / 100).toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`, { maximumFractionDigits: 2 })}`;

function dateLabel(iso: string, locale: WaLocale): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const tag = locale === "en" ? "en-IN" : locale === "hi" ? "hi-IN" : "ta-IN";
  return new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(d);
}
