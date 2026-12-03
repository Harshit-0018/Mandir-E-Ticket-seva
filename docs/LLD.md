# Low-Level Design — Plan & Core Algorithms (v0.1)

**Status:** Draft. Sections marked ✅ are designed here for review; sections marked 🔜 are detailed in Stage 5 (LLD finalisation) before implementation of that module.
**Last updated:** 2026-11-28

---

## 1. Repository layout (planned)

```
mandir-darshan-seva/
├── apps/
│   ├── web/              # Next.js public site (devotee)
│   ├── console/          # Next.js temple console + platform admin + scanner PWA
│   ├── api/              # NestJS modular monolith (+ worker entrypoint)
│   └── mobile/           # Expo app (R2)
├── services/
│   └── intelligence/     # Python (uv): simulator (R1), forecasting (R3)
├── packages/
│   ├── contracts/        # Zod schemas, enums (DataClass, BookingStatus…), error codes
│   ├── api-client/       # Generated OpenAPI types + typed fetch client
│   ├── design-tokens/    # Colour/type/spacing/motion tokens → CSS vars, Tailwind, RN
│   ├── ui-web/           # Shared React components for web + console (shadcn-based)
│   ├── i18n/             # ICU message catalogues (en, hi, …)
│   └── config/           # tsconfig, eslint, prettier, vitest presets
├── infra/                # docker-compose, Dockerfiles, IaC (later)
├── docs/                 # This documentation set
└── CLAUDE.md
```

## 2. Module internal structure (✅ convention)

```
apps/api/src/modules/booking/
├── booking.module.ts
├── http/            # controllers, request/response mapping (contracts schemas)
├── application/     # use cases: CreateHold, ConfirmBooking, CancelBooking, ListMyBookings
├── domain/          # Booking aggregate, BookingStatus state machine, policies (pure TS)
├── infra/           # Drizzle repositories, SQL, outbox writer
├── events/          # domain event types emitted
└── __tests__/       # unit (domain), integration (Testcontainers)
```
Dependency rule: `http → application → domain`; `infra` implements interfaces declared in `application`. Lint-enforced.

## 3. Booking domain (✅ implemented in M4 — see ADR-030)

### 3.1 Booking state machine

```mermaid
stateDiagram-v2
  [*] --> HELD: create hold
  HELD --> EXPIRED: ttl elapsed (sweeper/lazy)
  HELD --> RELEASED: user abandons
  HELD --> CONFIRMED: confirm (free)
  HELD --> PAYMENT_PENDING: confirm (paid, R4)
  PAYMENT_PENDING --> CONFIRMED: payment captured (webhook)
  PAYMENT_PENDING --> EXPIRED: payment timeout
  CONFIRMED --> CANCELLED_BY_USER: before cutoff
  CONFIRMED --> CANCELLED_BY_TEMPLE: temple action (with reason)
  CONFIRMED --> PARTIALLY_CHECKED_IN: admit < pax
  CONFIRMED --> CHECKED_IN: admit = pax
  PARTIALLY_CHECKED_IN --> CHECKED_IN
  CONFIRMED --> NO_SHOW: slot window ended, 0 admitted
  PARTIALLY_CHECKED_IN --> COMPLETED_PARTIAL: window ended
```
Implementation note: hold and booking are separate tables (`booking_holds`, `bookings`); the diagram shows the user-visible lifecycle. Refund states (R4) attach to a `payments` aggregate, not the booking.

### 3.2 Capacity invariant (✅)
Table `slot_inventory(slot_id PK, capacity int, held int, booked int, status, version)` with:
```sql
CHECK (capacity >= 0 AND held >= 0 AND booked >= 0 AND held + booked <= capacity)
```
> Capacity reductions below `held + booked` are rejected by the constraint; the ops "reduce capacity" use case sets `capacity = GREATEST(new, held + booked)` and reports the shortfall, or pauses the slot.

**Acquire hold** (single round trip, inside a transaction):
```sql
UPDATE slot_inventory
   SET held = held + $pax, version = version + 1
 WHERE slot_id = $slot
   AND status = 'OPEN'
   AND held + booked + $pax <= capacity
RETURNING capacity, held, booked;
-- 0 rows → 409 SLOT_FULL or SLOT_NOT_OPEN (disambiguated by a follow-up read)
INSERT INTO booking_holds (id, slot_id, user_id, pax, expires_at, status) VALUES (…, now() + $ttl, 'ACTIVE');
```
**Confirm:**
```sql
SELECT … FROM booking_holds WHERE id = $hold AND user_id = $user FOR UPDATE;
-- assert status = 'ACTIVE' AND expires_at > now()
UPDATE slot_inventory SET held = held - $pax, booked = booked + $pax WHERE slot_id = $slot;
UPDATE booking_holds SET status = 'CONSUMED' WHERE id = $hold;
INSERT INTO bookings … ; INSERT INTO booking_attendees … ; INSERT INTO outbox …;
```
**Release expired holds** (worker every 30 s, batch 500):
```sql
WITH expired AS (
  SELECT id, slot_id, pax FROM booking_holds
   WHERE status = 'ACTIVE' AND expires_at <= now()
   ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED)
UPDATE booking_holds h SET status = 'EXPIRED' FROM expired e WHERE h.id = e.id
RETURNING e.slot_id, e.pax;  -- then decrement held per slot in same tx
```
Plus **lazy release**: availability reads compute `held_effective` excluding expired holds, so expiry is visible immediately even if the sweeper lags.

### 3.3 Booking rules evaluated in `BookingPolicy` (pure domain)
booking window open/close; `pax ≤ max_group_size`; per-user limits (active holds per darshan type = 1; bookings per day per temple ≤ N); temple not paused; slot not in the past; booking mode `NATIVE` or `DEMO` only.

### 3.4 Idempotency (✅)
`idempotency_keys(key, user_id, route, request_hash, response_status, response_body, created_at)`; unique `(user_id, route, key)`; 24 h retention. Same key + different body → `422 IDEMPOTENCY_KEY_REUSED`.

## 4. Scheduling (✅ implemented in M3 — see ADR-029)
- `darshan_types` (per temple): name (i18n), description, duration, `max_group_size`, `booking_window_days`, `cancellation_cutoff_minutes`, `requires_booking`, `is_paid` (R4), `status`.
- `schedule_templates`: weekly rules `{weekday, start_time, end_time, slot_minutes, capacity}` with validity range.
- `schedule_exceptions`: date-specific overrides (closed / custom slots / capacity factor / note), e.g., festivals.
- **Materialisation job** (daily + on change): generates `slots` + `slot_inventory` for the next `booking_window_days`. Idempotent (unique `(darshan_type_id, starts_at)`). Changing a template never deletes slots with bookings; affected slots are flagged for admin review.
- Overlap prevention for templates: exclusion constraint on `tsrange` per darshan type.

## 5. Ticketing (✅ implemented in M5 — see ADR-031)
- Token: PASETO v4.public (Ed25519). Claims: `v`, `kid`, `bid` (booking public id, 12-char base32), `tid`, `sid`, `pax`, `iat`, `exp` (= slot end + grace). ~180–220 bytes → QR version ~10, error correction M.
- Validation order: parse → signature/kid → `tid` matches staff temple → booking lookup → status → date & window (`starts_at − early_grace` … `ends_at + late_grace`, temple-configurable) → remaining pax → record check-in.
- `check_ins(id, booking_id, temple_id, admitted, staff_user_id, device_id, scanned_at, result)`; failures also recorded (for fraud/ops analysis). Constraint: `bookings.admitted ≤ bookings.pax`.
- Rate limit per device; replay of the same token after full admission → `ALREADY_USED` with time of first use.

## 6. Crowd intelligence (✅ R1 algorithms; ✅ implemented in M6 — see ADR-032)

### 6.1 Provenance types
```ts
type DataClass = 'OBSERVED' | 'ESTIMATED' | 'HISTORICAL' | 'FORECAST' | 'SIMULATED';
interface ProvenancedValue<T> {
  value: T; dataClass: DataClass; asOf: string; // ISO
  sourceIds: string[]; confidence?: number;     // 0..1 for non-OBSERVED
  sampleSize?: number; method?: string;         // e.g. "littles-law-v1"
  stale: boolean;                               // asOf older than freshness threshold
}
```
Taint rule: `deriveClass(inputs) = SIMULATED if any input SIMULATED else (as per method)`.

### 6.2 Wait-time estimate v1 (transparent, explainable)
Inputs (latest within freshness window): observed queue length `L` (people) for zone; service throughput `μ` (people/min) — from recent check-in rate at that gate if `NATIVE`, else temple-configured nominal throughput.
`W ≈ L / μ` (Little's law, steady-state approximation). Output as a range `[W·(1−u), W·(1+u)]` where `u` grows with observation age and throughput variance (e.g. `u = 0.2 + 0.3·age/threshold`, capped 0.6). Confidence = `1 − u`. If a staff-reported wait exists and is fresher, it is shown as `OBSERVED` directly.

### 6.3 Crowd level
Temple-configured thresholds on occupancy ratio or queue length → `LOW | MODERATE | HIGH | VERY_HIGH`. No thresholds configured → only numeric/qualitative staff input shown.

### 6.4 Historical pattern
Nightly job aggregates to `crowd_hourly_stats(temple_id, zone_id, weekday, hour, p50, p90, n, data_class, window_start, window_end)` over trailing 8 weeks (excluding flagged festival days, which are aggregated separately by festival key).

### 6.5 Slot recommendation v1 (rules-based)
For a requested date and darshan type, score each OPEN slot:
`score = 0.6·(1 − norm(expected_crowd_at_slot)) + 0.3·(remaining_capacity_ratio) + 0.1·(user_preference_fit)`
`expected_crowd` from forecasts (R3) else historical stats else booking load ratio. Return top 3 with machine-generated reason strings and the `dataClass` of the basis. Weights configurable, versioned (`method: "rec-rules-v1"`).

### 6.6 Simulator (R1)
Generates `SIMULATED` observations per demo temple from parameterised profiles (weekday curve, hour curve, festival multipliers seeded from footfall sheets' "peak days" text, noise). Writes through the same ingestion path with `source_type = SIMULATOR` so the provenance pipeline is exercised end-to-end.

### 6.7 As implemented (M6)
- Code: `apps/api/src/modules/crowd` — `domain/estimator.ts` (§6.2–6.3), `domain/patterns.ts` (§6.4–6.5), `domain/simulator.ts` (§6.6), application services for observations/snapshots, insights, simulator, dashboard and the worker sweeper; `modules/operations` for pauses and announcements; `infra/live` for change signals.
- Throughput μ: admissions at the gate (or all gates) in the last 15 minutes when at least 5, else the temple's nominal rate (default 20/min). Level confidence `max(0.4, 0.9 − 0.3·age/threshold)`.
- Freshness default 30 minutes (per temple, 5–240); values older than 6 hours are not shown.
- Hourly patterns use the snapshot wait mid-point, IST weekday × hour, trailing 8 weeks; cells need ≥ 3 readings to be shown; pattern confidence `min(0.95, 1 − 1/√(median n + 1))`.
- Festival-separated statistics and user preferences in recommendations are deferred (R2: festival calendar; R2: devotee preferences).

## 7. Background jobs (✅ list)
| Queue | Job | Schedule/trigger |
|---|---|---|
| `booking` | release-expired-holds | every 30 s |
| `booking` | mark-no-shows | every 15 min (slots whose window ended) |
| `scheduling` | materialise-slots | daily 00:30 IST + on template change |
| `notifications` | dispatch-outbox | continuous poll (1 s) / LISTEN-NOTIFY |
| `notifications` | send-reminders | hourly (bookings starting in 24 h) |
| `crowd` | recompute-snapshot | ✅ in the observation's transaction (M6) |
| `crowd` | aggregate-hourly-stats, ensure partitions, live demo simulation | ✅ worker `CrowdSweeper`: hourly / hourly / every 10 min (M6) |
| `maintenance` | purge-idempotency-keys, purge-expired-otp | daily |
| intelligence | forecast (R3); the R1 simulator runs in the API worker (ADR-032) | cron |

## 8. Error model (✅)
RFC 9457 problem details with stable `code`:
`VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, SLOT_FULL, SLOT_NOT_OPEN, BOOKING_WINDOW_CLOSED, GROUP_TOO_LARGE, HOLD_EXPIRED, HOLD_LIMIT_REACHED, BOOKING_LIMIT_REACHED, CANCELLATION_CUTOFF_PASSED, TEMPLE_PAUSED, BOOKING_MODE_NOT_SUPPORTED, IDEMPOTENCY_KEY_REUSED, TICKET_INVALID_SIGNATURE, TICKET_ALREADY_USED, TICKET_WRONG_TEMPLE, TICKET_OUTSIDE_WINDOW, TICKET_CANCELLED, RATE_LIMITED, CONFLICT`.
Codes live in `packages/contracts` and are localised in clients.

## 9. To be detailed in Stage 5 (🔜)
- Content/review workflow state machine and diff format.
- Notification templates & localisation pipeline.
- Console page-by-page component specs.
- Report queries and export formats.
- Search ranking (trigram + weights + geo boost).
- Audit event catalogue (complete list).
- Scanner PWA offline design (R2).
- Payments aggregate & webhook handling (R4).
