#!/usr/bin/env node
/**
 * Booking load test (M4 acceptance): sustained hold traffic on ONE slot must never oversell it.
 *
 * Against a running API started with EMAIL_TRANSPORT=capture and high auth rate limits, on a database
 * seeded with `db:seed:demo`:
 *   1. signs in USERS devotees (email OTP through the test mailbox);
 *   2. sends RPS hold requests per second for SECONDS seconds to one slot (more people than places;
 *      each new hold replaces that user's previous one, so holds keep churning);
 *   3. samples the slot's inventory throughout and checks held + booked <= capacity;
 *   4. confirms every remaining hold and checks the final counts against the holds/bookings tables.
 *
 * Usage: API_URL=http://localhost:4000 DATABASE_URL=postgres://… node scripts/load-booking.mjs
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const API = process.env.API_URL ?? "http://localhost:4000";
const ORIGIN = process.env.ORIGIN ?? "http://localhost:3000";
const USERS = Number(process.env.USERS ?? 200);
const RPS = Number(process.env.RPS ?? 200);
const SECONDS = Number(process.env.SECONDS ?? 15);
const sql = postgres(process.env.DATABASE_URL, { max: 2 });

async function signIn(email) {
  const post = (path, body, cookie) =>
    fetch(`${API}/v1/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
  const sent = await post("/email-otp/send-verification-otp", { email, type: "sign-in" });
  if (!sent.ok) throw new Error(`send OTP ${sent.status}`);
  const mail = await (await fetch(`${API}/v1/dev/mailbox?to=${encodeURIComponent(email)}`)).json();
  const otp = /\b(\d{6})\b/.exec(mail.subject)[1];
  const res = await post("/sign-in/email-otp", { email, otp });
  if (!res.ok) throw new Error(`sign in ${res.status}`);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const call = async (cookie, method, path, body) => {
  const t0 = performance.now();
  const res = await fetch(`${API}/v1${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "idempotency-key": randomUUID() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, json, ms: performance.now() - t0 };
};

const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0;
};

// Target: the earliest future slot of the demo Ganesh temple's general darshan, tomorrow or later.
const [slot] = await sql`
  select s.id, i.capacity from slots s
    join slot_inventory i on i.slot_id = s.id
    join darshan_types d on d.id = s.darshan_type_id
    join temples t on t.id = s.temple_id
   where t.slug = 'demo-ganesh-mandir-pune' and d.code = 'general' and s.status = 'OPEN'
     and s.starts_at > now() + interval '1 day' and i.held = 0 and i.booked = 0
   order by s.starts_at limit 1`;
if (!slot) throw new Error("No empty demo slot found. Run db:seed:demo first.");
console.log(`Slot ${slot.id}: capacity ${slot.capacity}; ${USERS} devotees; ${RPS} req/s for ${SECONDS}s`);

const cookies = [];
for (let i = 0; i < USERS; i += 20) {
  cookies.push(
    ...(await Promise.all(
      Array.from({ length: Math.min(20, USERS - i) }, (_, j) =>
        signIn(`load-${randomUUID().slice(0, 8)}-${i + j}@load.example`),
      ),
    )),
  );
}
console.log(`Signed in ${cookies.length} devotees`);

// Phase 1: sustained hold traffic.
const results = [];
const inflight = new Set();
let violations = 0;
let maxTaken = 0;
const sampler = setInterval(async () => {
  const [inv] = await sql`select capacity, held, booked from slot_inventory where slot_id = ${slot.id}`;
  maxTaken = Math.max(maxTaken, inv.held + inv.booked);
  if (inv.held + inv.booked > inv.capacity) violations++;
}, 100);

const start = performance.now();
const total = RPS * SECONDS;
for (let n = 0; n < total; n++) {
  const due = start + (n * 1000) / RPS;
  const wait = due - performance.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const p = call(cookies[n % cookies.length], "POST", "/holds", { slotId: slot.id, pax: 1 + (n % 2) }).then(
    (r) => {
      results.push(r);
      inflight.delete(p);
    },
  );
  inflight.add(p);
}
await Promise.all(inflight);
const elapsed = (performance.now() - start) / 1000;
clearInterval(sampler);

const byStatus = results.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
const lat = results.map((r) => r.ms);
console.log(
  `Holds: ${results.length} requests in ${elapsed.toFixed(1)}s = ${(results.length / elapsed).toFixed(0)} req/s; statuses ${JSON.stringify(byStatus)}; latency p50 ${pct(lat, 50).toFixed(0)} ms, p95 ${pct(lat, 95).toFixed(0)} ms, p99 ${pct(lat, 99).toFixed(0)} ms`,
);

// Phase 2: everyone holding places confirms at once.
const active =
  await sql`select h.id, h.pax, h.user_id from booking_holds h where h.slot_id = ${slot.id} and h.status = 'ACTIVE'`;
const sessionByUser = new Map();
for (const c of cookies) {
  const me = await (await fetch(`${API}/v1/me`, { headers: { cookie: c } })).json();
  sessionByUser.set(me.id, c);
}
const confirms = await Promise.all(
  active.map((h) =>
    call(sessionByUser.get(h.user_id), "POST", "/bookings", {
      holdId: h.id,
      attendees: Array.from({ length: h.pax }, (_, i) => ({
        displayName: `Load ${i + 1}`,
        ageBand: "ADULT",
      })),
    }),
  ),
);
const okConfirms = confirms.filter((c) => c.status === 201).length;

const [inv] = await sql`select capacity, held, booked from slot_inventory where slot_id = ${slot.id}`;
const [{ booked }] =
  await sql`select coalesce(sum(pax), 0)::int as booked from bookings where slot_id = ${slot.id} and status = 'CONFIRMED'`;
const [{ held }] =
  await sql`select coalesce(sum(pax), 0)::int as held from booking_holds where slot_id = ${slot.id} and status = 'ACTIVE'`;
console.log(
  `Confirmed ${okConfirms}/${active.length} holds. Inventory: capacity ${inv.capacity}, held ${inv.held}, booked ${inv.booked}. Tables: held ${held}, booked ${booked}. Peak taken ${maxTaken}.`,
);

const checks = {
  "never above capacity while under load": violations === 0 && maxTaken <= inv.capacity,
  "final booked <= capacity": inv.booked <= inv.capacity,
  "inventory booked matches bookings table": inv.booked === booked,
  "inventory held matches active holds": inv.held === held,
  "no server errors": !results.some((r) => r.status >= 500) && !confirms.some((c) => c.status >= 500),
  [`sustained >= ${Math.floor(RPS * 0.95)} req/s`]: results.length / elapsed >= RPS * 0.95,
};
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
await sql.end();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
