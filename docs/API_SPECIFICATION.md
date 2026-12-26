# API Architecture & Endpoint Inventory (v0.1)

**Status:** Draft — conventions for approval; full OpenAPI 3.1 document is generated from code (`/v1/openapi.json`) once implemented. Request/response schemas finalised in Stage 6.
**Last updated:** 2026-11-28

---

## 1. Conventions

| Topic | Convention |
|---|---|
| Base | `https://api.<domain>/v1` ; console and web call the same API |
| Style | Resource-oriented REST, JSON, `camelCase` fields |
| Auth | Session cookie (web/console, `HttpOnly; Secure; SameSite=Lax`, CSRF token on unsafe methods) or `Authorization: Bearer <session>` (mobile) |
| Tenant scope | Console routes under `/v1/temples/{templeId}/…`; membership checked on every call |
| Validation | Zod schemas from `packages/contracts` |
| Errors | RFC 9457 `application/problem+json` with `code` (see LLD §8), `detail`, `instance`, `errors[]` for field issues, `traceId` |
| Idempotency | `Idempotency-Key` header required on `POST /holds`, `POST /bookings`, `POST …/cancel`, `POST …/check-ins` |
| Pagination | Cursor: `?limit=&cursor=` → `{items, nextCursor}` |
| Filtering | Explicit query params, no generic query language |
| Localisation | `Accept-Language` (en, hi, …) for localised fields; `?locale=` override |
| Time | ISO 8601 UTC; slot responses also include `localStart` with temple timezone |
| Caching | `ETag` + `Cache-Control` on public reads; `no-store` on personal data |
| Rate limits | Per IP and per user; `429` + `Retry-After`; stricter on OTP and holds |
| Versioning | URI major version; additive changes only within v1; deprecations announced with `Deprecation`/`Sunset` headers |
| Provenance | Every crowd value returned as a `ProvenancedValue` (LLD §6.1) |
| Docs | OpenAPI 3.1 served at `/v1/openapi.json`; Scalar/Redoc UI on staging only |

## Implementation status
✅ = implemented and tested. Everything else in this inventory is planned.
- ✅ M0: `GET /health/live`, `GET /health/ready`, `GET /openapi.json`, Swagger UI `/docs` (non-production)
- ✅ M1: `/auth/*` (Better Auth: `email-otp/send-verification-otp`, `sign-in/email-otp`, `get-session`, `sign-out`), `GET/PATCH /me`, `POST/GET /admin/temples`, `GET /admin/audit`, `GET /temples/{templeId}/members`, `POST /temples/{templeId}/invitations`, `DELETE /temples/{templeId}/invitations/{invitationId}`, `PATCH /temples/{templeId}/members/{membershipId}`, `GET /temples/{templeId}/audit`, `POST /invitations/accept`
- ✅ M2 public (no auth, cacheable): `GET /catalog/temples` (q, state, deity, bookingMode, near=lat,lng, radiusKm, page, pageSize), `GET /catalog/temples/{slug}` (locale with English fallback; `textsMachineTranslated` and `content.translationStatus` mark unchecked machine translations, ADR-053), `GET /catalog/temples/{slug}/nearby`, `GET /catalog/facets`, `GET /catalog/sitemap` (non-demo only)
- ✅ M2 content workflow: `GET /temples/{templeId}/content`, `PUT …/content/draft`, `POST …/content/submit`, `POST …/content/withdraw` (permission `content.edit`); platform equivalents under `/admin/temples/{id}/content…` (`platform.content.edit`); `GET /admin/content/reviews`, `GET/POST /admin/content/reviews/{revisionId}` (`platform.content.review`)
- ✅ M3 temple workspace: `GET /temples/{templeId}/schedule`, `POST /temples/{templeId}/darshan-types`, `GET/PUT …/darshan-types/{typeId}`, `POST …/{typeId}/status`, `POST …/{typeId}/templates`, `PUT/DELETE …/templates/{templateId}`, `POST …/{typeId}/exceptions`, `DELETE …/exceptions/{exceptionId}` (`schedule.read` / `schedule.manage`), `GET /temples/{templeId}/slots?date&darshanTypeId`, `POST /temples/{templeId}/slots/{slotId}/acknowledge`
- ✅ M3 public: `GET /catalog/temples/{slug}/darshan-types`, `GET …/darshan-types/{typeId}/calendar`, `GET …/darshan-types/{typeId}/availability?date` (NATIVE/DEMO published temples only; remaining-capacity buckets, no counts)
- ✅ M4 devotee (signed in): `POST /holds` 🔑, `GET /holds/{holdId}`, `DELETE /holds/{holdId}`, `POST /bookings` 🔑, `GET /me/bookings?when=upcoming|past`, `GET /bookings/{ref}`, `POST /bookings/{ref}/cancel` 🔑 (🔑 = `Idempotency-Key` header required; replays carry `Idempotent-Replayed: true`)
- ✅ R2 waitlist (signed in): `POST /waitlist` (idempotent: returns the open entry), `GET /me/waitlist`, `POST /waitlist/{entryId}/leave`; errors `SLOT_HAS_PLACES`, `WAITLIST_LIMIT_REACHED` (ADR-035)
- ✅ M4 temple workspace: `GET /temples/{templeId}/bookings?date&darshanTypeId&ref` (`bookings.read`); public `GET /catalog/slots/{slotId}`
- ✅ M5: `GET /bookings/{ref}/pass` (owner), `GET /temples/{templeId}/gates`, `POST /temples/{templeId}/check-ins/verify`, `POST /temples/{templeId}/check-ins` 🔑 (`checkin.perform`). Check-in results are returned as `200` with `result` ∈ VALID, ALREADY_USED, CANCELLED, NO_SHOW, TOO_EARLY, TOO_LATE, WRONG_TEMPLE, INVALID, NOT_FOUND; asking to admit more than remain is `422`.
- ✅ M6 public (no auth): `GET /catalog/temples/{slug}/crowd` (current snapshot per zone, every value a `ProvenancedValue`), `GET …/crowd/pattern` (weekday × hour waiting-time heatmap, `HISTORICAL` or `SIMULATED`), `GET …/status` (announcements in effect, temple-wide and per-type booking pauses), `GET …/darshan-types/{typeId}/recommendations?date` (top 3 slots, reasons, `basis` and `basisDataClass`), `GET …/live` (Server-Sent Events `crowd` and `status`, full state on connect and on change, heartbeat every 25 s, `retry: 5000`). Day availability now carries `pause`. Published temples of any booking mode; unknown slugs are `404` before any stream starts.
- ✅ M6 temple workspace: `GET /temples/{templeId}/dashboard` (`crowd.read`), `GET …/crowd/current`, `GET …/crowd/observations?from&to` (default last 24 h, max 31 days), `POST …/crowd/observations` (`crowd.record`; metric QUEUE_LENGTH / WAIT_MINUTES / DENSITY_LEVEL 1–4, optional gate, up to 2 h late), `GET …/crowd/pattern`, `GET/PUT …/crowd/settings` (PUT: `temple.settings.manage`), `GET …/crowd/sources`, `POST …/crowd/simulate` (DEMO temples only, else `422`), `GET/POST …/pauses`, `DELETE …/pauses/{pauseId}` (`bookings.pause`), `GET/POST …/announcements`, `PUT/DELETE …/announcements/{id}` (`announcements.manage`; DELETE withdraws). Holding or confirming while paused is `409 TEMPLE_PAUSED` with the reason in `detail`.
- ✅ M7 devotee (signed in): `GET /me/export` (JSON download of profile, staff access and bookings), `DELETE /me` with body `{"confirm":"DELETE"}` → `204` and `Clear-Site-Data: "cookies"`; `409 ACCOUNT_HAS_STAFF_ACCESS` while the person holds temple or platform staff access (ADR-033 §4).
- ✅ M7 temple workspace: `GET /temples/{templeId}/reports/daily?from&to[&format=csv]` (`reports.read`; 1–92 IST days, else `400 REPORT_RANGE_TOO_LONG`; no personal data; `crowdDataClass` labels the crowd columns).
- ✅ M8 platform: `GET /admin/system` (`platform.system.read`): dependency checks, background-job heartbeats, outbox backlog, 5xx in 24 h, totals, version. Every endpoint (except `/health/*`) is subject to a per-IP limit when `API_RATE_LIMIT=true` → `429 RATE_LIMITED` with `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`. All responses carry `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy` and a deny-all CSP. Public nearby lists keep demo and real temples apart; browsing without a query lists real temples first.
- ✅ R3 crowd intelligence v2 (ADR-042): public `GET /catalog/temples/{slug}/crowd/forecast` (14 days hourly, `FORECAST` or `SIMULATED`, with the model's held-out accuracy); `status` now carries `alerts` (Green/Yellow/Orange/Red; CROWD_RISING, CROWD_EASING, FESTIVAL_PEAK, FORECAST_PEAK) and every crowd zone a `vigilance`; recommendations `rec-rules-v2` (basis `FORECAST`, `reasonCodes`, `festival`). Temple workspace: `GET …/crowd/forecast`, `GET …/crowd/model-runs` (`crowd.read`), `GET …/crowd/alerts?state=active|recent` (`crowd.read`), `POST …/crowd/alerts/{alertId}/acknowledge` (`crowd.record`, idempotent), `GET/POST …/crowd/counter-keys`, `POST …/crowd/counter-keys/{keyId}/revoke` (`temple.settings.manage`; the key is returned once); crowd settings gain `alertWaitMinutes`; the dashboard carries `alerts`. Devices: `POST /ingest/crowd` with `Authorization: Bearer mdsck_…` → `202 {accepted}`; `401` for a missing, wrong or revoked key, `403` when a gate-pinned key names another gate, `429` above 30 batches a minute per key. `GET /admin/system` lists the `forecast` job.
- ✅ Console control room (Dec 2026): the dashboard also carries `sessions` (today's slots in start order: darshan type, times, status, capacity, `people` booked and `admitted` so far) and `admittedLast15m`.
- ✅ Gate to office alerts (ADR-052): `GET …/staff-alerts` (`crowd.read`; open and resolved in the last 12 h), `POST …/staff-alerts` (`crowd.record`; `{kind, gateId?, note?}`; an open alert of the same kind and gate is returned instead of a duplicate; a gate of another temple is `400`), `POST …/staff-alerts/{alertId}/resolve` (`crowd.record`, idempotent). The dashboard carries open `staffAlerts`.
- ✅ Google sign-in (ADR-045; hidden unless both Google keys are set): `GET /sign-in/options` → `{google, googleMobileStartUrl}`; website uses Better Auth `POST /auth/sign-in/social {provider:"google"}` and `GET /auth/callback/google`; app: `GET /sign-in/google/mobile?challenge` (302 to Google), `GET /sign-in/google/mobile/finish` (302 to `mandirdarshan://auth?code=` or `?error=`), `POST /sign-in/google/mobile/exchange {code, verifier}` → `{token}` (single use, 2 minutes; else `401 UNAUTHENTICATED`). Start/finish/exchange return 404 when Google is off.
- ✅ Pilot readiness (ADR-046): public `POST /temple-requests` → `202 {received:true}` (consent required; `429 RATE_LIMITED` after 3 per email per day); platform `GET /admin/temple-requests?status`, `PATCH /admin/temple-requests/{id}` (`platform.requests.manage`); `GET /admin/temples/{id}/authorisations` (`platform.temples.read`) → permissions with state ACTIVE/EXPIRED/REVOKED and `bookingAuthorised`; `POST /admin/temples/{id}/authorisations`, `POST …/authorisations/{authId}/revoke {reason}`, `PUT /admin/temples/{id}/booking-mode {bookingMode: INFO_ONLY|NATIVE}` (`platform.temples.authorise`). `409 TEMPLE_NOT_AUTHORISED` when switching on (or creating NATIVE) without an active booking permission, and on holds/confirmations once it has expired; revoking the last permission while NATIVE is `409 CONFLICT`.
- ✅ Paid darshan (ADR-047, Razorpay test mode): public `GET /payments/options` → `{enabled, mode}`; signed in: `POST /payments/orders {holdId, attendees}` → Checkout parameters (`orderId`, `keyId`, `amountPaise`, `holdExpiresAt`, `appCheckoutUrl`), `POST /payments/verify {orderId, paymentId, signature}` → `{status, bookingRef, refundReason}`, `GET /bookings/{ref}/payment`; Razorpay: `POST /payments/webhook` (signed); app: `GET /payments/app-checkout?order=` (HTML), `POST /payments/app-callback` (signed form post → `mandirdarshan://payment?...`). Darshan types carry `pricePaise`; holds `amountPaise` (price × people); bookings and temple booking lists `amountPaise`. `POST /bookings` for a paid hold → `402 PAYMENT_REQUIRED`; no keys → `503 PAYMENTS_UNAVAILABLE`; bad signature → `400 PAYMENT_INVALID`; a price on a non-demo temple → `422`.
- ✅ WhatsApp (ADR-048): Meta only — `GET /whatsapp/webhook?hub.mode&hub.verify_token&hub.challenge` → the challenge as text (403 wrong token); `POST /whatsapp/webhook` (raw JSON, `X-Hub-Signature-256` required, 401 otherwise) → `200 {ok:true}` at once, replies go out through the Graph API. Both 404 while the four `WHATSAPP_*` settings are missing. Not in OpenAPI (Meta-facing). `GET /me/export` now includes `whatsappNumbers[{number, linkedAt}]`.
- ✅ Emergency mode (ADR-049): `GET /temples/{id}/emergency` → `{current, recent[]}`; `POST /temples/{id}/emergency {message 5–500}` → 201 (409 if already on; `bookings.pause`); `POST /temples/{id}/emergency/{eid}/end {message?}` → 200 (404 if not active). `TempleStatusNow.emergency {message, startedAt} | null`; `OpsDashboard.emergency`. Push kind `EMERGENCY`.
- ✅ Telugu (ADR-050): every `locale` parameter and `SupportedLocale` accept `te`; temple `texts.te`, darshan type `nameTe`/`descriptionTe`; festival names objects carry `te` (optional on stored crowd alerts).
- M6 notes: "zones" are gates (`gateId`, null = whole temple); data sources are created automatically (staff, check-ins, simulator) and listed per temple instead of `/admin/data-sources`; slot capacity changes remain the M3 date exceptions (`CAPACITY`).
- M2 note: public catalog routes live under `/catalog/…` (not `/temples/…`) so they never collide with the authenticated temple workspace routes.
- M1 note: staff are added via email invitations (not a `/members` POST); `/me/attendees` is not built yet; `/me/delete-request` became `DELETE /me` in M7 (immediate, confirmed by typing DELETE).

## 2. Endpoint inventory — Release 1

### Public / devotee
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/temples` | Search & filter (q, state, deity, tag, bookingMode, near=lat,lng,radiusKm) | public |
| GET | `/temples/{slug}` | Profile (published content, sources, facilities, gates) | public |
| GET | `/temples/{id}/nearby` | Nearby temples | public |
| GET | `/temples/{id}/announcements` | Active announcements | public |
| GET | `/temples/{id}/festivals` | Upcoming festivals | public |
| GET | `/temples/{id}/darshan-types` | Darshan types & rules | public |
| GET | `/temples/{id}/availability?darshanTypeId&date` | Slots with availability state | public |
| GET | `/catalog/temples/{slug}/crowd/outlook` | Simple crowd outlook (ADR-051): level now with source and freshness, wait range, advice, best time, today by hour, seven days | public |
| GET | `/temples/{id}/crowd/outlook` | The outlook devotees see (ADR-051), for staff (`crowd.read`) | crowd.read |
| GET/POST | `/me/crowd-watches` | "Notify me when crowd is low" requests of the signed-in devotee (ADR-054); POST `{templeSlug}`, errors `PUSH_NOT_ENABLED`, `CROWD_WATCH_LIMIT` | signed in |
| DELETE | `/me/crowd-watches/{slug}` | Stop waiting for a low crowd at this temple (ADR-054) | signed in |
| GET | `/temples/{id}/crowd/current` | Current snapshot(s) per zone, provenanced | public |
| GET | `/temples/{id}/crowd/patterns?weeks=8` | Weekday × hour heatmap, provenanced | public |
| GET | `/temples/{id}/recommendations?darshanTypeId&date` | Top slot suggestions with reasons | public |
| GET | `/temples/{id}/live` | SSE stream: crowd snapshot, availability changes, announcements | public |
| POST | `/auth/*` | Better Auth endpoints (send OTP, verify, sign out, session) | — |
| GET/PATCH | `/me` | Profile, locale, text-size preference | user |
| GET/POST/DELETE | `/me/attendees` | Saved attendees | user |
| POST | `/holds` | Create hold `{slotId, pax}` | user |
| DELETE | `/holds/{id}` | Release hold | user |
| POST | `/bookings` | Confirm `{holdId, attendees[]}` | user |
| GET | `/me/bookings?status=upcoming|past` | My bookings | user |
| GET | `/bookings/{ref}` | Booking detail incl. pass token | owner |
| POST | `/bookings/{ref}/cancel` | Cancel | owner |
| POST | `/me/delete-request` | Account deletion | user |
| GET | `/catalog/festivals?from&to&temple&locale&limit` | Festival calendar 2026–2028 with date basis, source and linked temples (R3, ADR-039) | public, cached 1 h |
| GET | `/assistant/capabilities` | Cloudflare configured flag only | public |
| POST | `/assistant/ask` | Narad ji (en/hi/ta/te) accepts `{question, temple?, locale, trip?, allowAi?}` and returns an answer, sourced sections, actions, suggestions and optional updated `trip` (ADR-040, ADR-060, ADR-061, ADR-062). Web and mobile send allowAi automatically unless local processing is selected. The optional aiStatus reports assisted or fallback when the optional path runs. The admin system status includes naradAi aggregate counters. Send only the latest trip for follow-ups. It contains temple slugs, from, optional to, party, pace, start and end (IST). Round-trip optional pendingDate, needsCount, family, quiet and hinglish flags. Hide unconfirmed dates and trip cards while pendingDate is true. | public, rate-limited |
| GET | `/trips/plan` | Trip plan with `temples` (1–5 slugs), `from`, `to?`, `locale`. Optional `start` and `end` (HH:mm IST), `party` (1–20) and `pace` (calm, early, relaxed) add a visit suggestion per stop. Includes approximate travel, calmer hours with provenance, festivals, booking links and warnings (ADR-044, ADR-059). | public |
| GET | `/catalog/temples/{slug}/best-time` | Best time to visit: timings, usual waits (if any), next days, festival days in 12 months (ADR-044) | public |
| POST | `/me/push-devices` | Register this phone for booking notifications `{token, platform, locale}` (R2, ADR-041) | user (self) |
| POST | `/me/push-devices/unregister` | Stop notifications to this phone `{token}` | user (self) |

### Temple console (scoped `/temples/{templeId}`)
| Method | Path | Purpose | Min role |
|---|---|---|---|
| GET | `/dashboard` | Today: bookings, check-ins, no-shows, crowd | viewer |
| GET/PATCH | `/settings` | Temple settings | temple_admin |
| GET/POST | `/content-revisions` | Propose profile edits | content_editor |
| CRUD | `/gates`, `/zones`, `/facilities`, `/media` | Physical layout & media | temple_manager |
| CRUD | `/darshan-types` | Darshan types | temple_manager |
| CRUD | `/darshan-types/{id}/templates` | Weekly templates | temple_manager |
| CRUD | `/darshan-types/{id}/exceptions` | Date exceptions | temple_manager |
| GET | `/slots?date` | Slots with inventory | viewer |
| PATCH | `/slots/{id}` | Capacity change / close slot (reason required) | temple_manager / ops_officer |
| POST | `/pauses` / DELETE `/pauses/{id}` | Pause/resume bookings | ops_officer |
| GET | `/bookings?date&slotId&q` | Search bookings | viewer |
| GET | `/bookings/export?date` | CSV export (async job) | temple_manager |
| POST | `/bookings/assisted` | Staff-assisted booking (walk-up) | gate_staff |
| POST | `/bookings/{ref}/cancel` | Temple-side cancel (reason, notify) | temple_manager |
| POST | `/check-ins` | Validate & admit `{token|bookingRef, admitCount, gateId}` | gate_staff |
| GET | `/check-ins?date` | Scan log | viewer |
| POST | `/crowd/observations` | Record observation | ops_officer |
| GET | `/crowd/observations?from&to` | Observation history | viewer |
| CRUD | `/announcements` | Announcements | temple_manager |
| GET/POST/PATCH | `/members` | Staff invitations & roles | temple_admin |
| GET | `/reports/daily?from&to` | Aggregates | viewer |
| GET | `/audit` | Temple-scoped audit log | temple_admin |

### Platform admin (`/admin`)
| Method | Path | Purpose |
|---|---|---|
| CRUD | `/admin/temples` | Create tenant, set booking mode, status |
| CRUD | `/admin/temples/{id}/authorisations` | Record authorisation evidence |
| GET/POST | `/admin/content-revisions` (+ `/approve`, `/reject`, `/publish`) | Review queue |
| CRUD | `/admin/content-sources` | Sources registry |
| CRUD | `/admin/data-sources` | Crowd data sources |
| GET/PATCH | `/admin/users` | Search, suspend, platform roles |
| GET | `/admin/audit` | Global audit log |
| CRUD | `/admin/festivals` | Pan-India festival calendar |

### System
`GET /health/live`, `GET /health/ready`, `POST /internal/revalidate` (signed, web ISR), `GET /v1/openapi.json`.

## 3. Representative payloads

**Availability item**
```json
{
  "slotId": "0193…",
  "startsAt": "2026-12-08T01:30:00Z",
  "localStart": "07:00",
  "localEnd": "08:00",
  "state": "AVAILABLE",
  "remainingBucket": "MANY",
  "crowdHint": {
    "value": "LOW",
    "dataClass": "SIMULATED",
    "asOf": "2026-11-28T00:00:00Z",
    "method": "hourly-stats-v1",
    "sampleSize": 8,
    "confidence": 0.6,
    "stale": false,
    "sourceIds": ["src_sim_01"]
  }
}
```

**Problem response**
```json
{
  "type": "https://docs.mandirdarshanseva.example/errors/slot-full",
  "title": "Slot is full",
  "status": 409,
  "code": "SLOT_FULL",
  "detail": "The 07:00–08:00 slot has no remaining capacity for 4 devotees.",
  "traceId": "4bf92f35…"
}
```

## 4. Future API surfaces
- **R2:** device registration for push; offline scanner sync (`GET /check-ins/sync`, signed revocation lists).
- **R3:** `POST /ingest/observations` for authorised counters (API keys per data source, HMAC-signed, batch), forecasts endpoints.
- **R4:** payments (`/payments`, webhook `/webhooks/razorpay`), refunds.
- **R5:** partner API (read-only catalogue/crowd under licence), assistant endpoints.

## Demo virtual queue (ADR-067)

- GET and POST `/v1/me/demo-queue/{ref}` require the caller's confirmed, unused demo booking for today in IST with an open, unexpired slot. Join accepts only the action. Leave requires the private ticket. The server derives temple and group size.
- GET and POST `/v1/temples/{templeId}/demo-queue` require `checkin.perform`. Staff call the expected day and number or present a scanned ticket. The staff board includes the waiting order, group sizes and join times without private tickets.
- POST requires `Idempotency-Key`. Refresh after a conflict. GET is private and uncached.
- Estimates and counts describe the simulated queue only. No booking or check-in records are created.

## Family circle (ADR-075)

GET /v1/me/circle returns a nullable circle with public member IDs, voluntary statuses,
plan version and limited visit summaries. POST /v1/me/circle takes a CircleAction from
the contracts package. Both require sign-in and use private, no-store responses. Only
the invite action returns the one-time code. Never put it in a server URL. Use 409 to
prompt refresh on invalid or expired membership, invite, plan or stale RSVP. Only the
organiser may invite, revoke, publish, set the meeting point, remove or transfer.
GET /v1/me/export and DELETE /v1/me cover the membership. See generated OpenAPI for shapes.

## Directory publication (ADR-076)

A temple location may omit pincode on information-only profiles. Render the locality
without a postal code in that case. Supply a valid six-digit code for booking modes.
The catalogue uses stable slug tie-breaking. Follow page and total across search results.

## Visitor guides (ADR-077)

Temple content optionally includes visitorGuide with rail, airport and transportSource. Optional festival, advice and aarti records reference document sources. Aarti times use IST. Continue using timings for regular visiting hours. Missing fields imply no confirmed information.

## Public directory visibility (ADR-078)

Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority.

PATCH /v1/admin/temples/{id}/visibility takes a boolean directoryVisible. The platform.temples.manage permission is required. The updated tenant is returned. Demo and inactive tenants return 409. Public detail returns 404 while hidden.

## Partnership management (ADR-080)

GET /v1/admin/temple-requests supports optional status and offset, returning up to 500 items in descending creation and ID order. Each item includes followUp and recent activity. PATCH /v1/admin/temple-requests/{id} accepts an optional expectedUpdatedAt, completed flag and followUp (action and calendar date, null to remove). A stale version returns 409. Closing or onboarding clears the reminder. Both endpoints require platform.requests.manage.
