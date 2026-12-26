# Database Design — Strategy & Initial Model (v0.1)

**Status:** Draft — strategy for approval; column-level detail finalised in Stage 6.
**Last updated:** 2026-11-28
**Engine:** PostgreSQL (17/18) + PostGIS, `pg_trgm`, `unaccent`, `btree_gist`, `pgcrypto`.
**Access:** Drizzle ORM (ADR-008), SQL migrations reviewed in PRs.

---

## 1. Strategy

1. **Postgres is the single source of truth** for bookings, capacity, content, crowd data and audit. Cache/queues are disposable.
2. **Invariants live in the database**, not only in code: check constraints (capacity), unique constraints (idempotency, one check-in per scan id), exclusion constraints (schedule overlaps), foreign keys everywhere, enum-like `text` + `CHECK` (easier migrations than native enums).
3. **Multi-tenant by `temple_id`** column on every tenant-scoped table, indexed first in composite indexes. RLS planned before R4 (defence in depth).
4. **Identifiers:** UUIDv7 primary keys (time-ordered, index-friendly); short public references for humans (`booking_ref`, base32, 8–10 chars, unique).
5. **Time:** `timestamptz` UTC everywhere; temple-local wall times (`time`) only in schedule templates with `temples.timezone`.
6. **i18n content:** translatable fields stored in child tables `*_translations(entity_id, locale, field…, review_status)` rather than JSON blobs, so review status and provenance are per locale.
7. **Provenance:** factual content blocks reference `content_sources` and carry `last_verified_at`; crowd rows carry `data_class` + `source_id`.
8. **Time-series:** `crowd_observations` range-partitioned by month; rollups in `crowd_hourly_stats`.
9. **Soft delete** only where business-required (temples, content); bookings are never deleted — personal fields are anonymised on account deletion.
10. **Migrations:** forward-only, backwards-compatible (expand → migrate → contract) so deploys don't need downtime; every migration tested in CI against a fresh DB and a seeded DB.
11. **Backups:** PITR managed backups; restore drill before production.

## 2. Domain ER diagram (initial)

```mermaid
erDiagram
  USERS ||--o{ MEMBERSHIPS : has
  TEMPLES ||--o{ MEMBERSHIPS : grants
  TEMPLES ||--|| TEMPLE_SETTINGS : configures
  TEMPLES ||--o{ TEMPLE_TRANSLATIONS : localises
  TEMPLES ||--o{ TEMPLE_GATES : has
  TEMPLES ||--o{ TEMPLE_ZONES : has
  TEMPLES ||--o{ FACILITIES : offers
  TEMPLES ||--o{ MEDIA_ASSETS : shows
  TEMPLES ||--o{ CONTENT_REVISIONS : edited_by
  CONTENT_SOURCES ||--o{ CONTENT_REVISIONS : cites
  TEMPLES ||--o{ AUTHORISATIONS : evidences
  TEMPLES ||--o{ DARSHAN_TYPES : defines
  DARSHAN_TYPES ||--o{ SCHEDULE_TEMPLATES : recurs
  DARSHAN_TYPES ||--o{ SCHEDULE_EXCEPTIONS : overrides
  DARSHAN_TYPES ||--o{ SLOTS : materialises
  SLOTS ||--|| SLOT_INVENTORY : counts
  SLOTS ||--o{ BOOKING_HOLDS : reserves
  USERS ||--o{ BOOKING_HOLDS : places
  SLOTS ||--o{ BOOKINGS : contains
  USERS ||--o{ BOOKINGS : owns
  BOOKINGS ||--o{ BOOKING_ATTENDEES : includes
  BOOKINGS ||--o{ CHECK_INS : admitted_by
  USERS ||--o{ SAVED_ATTENDEES : keeps
  TEMPLES ||--o{ DATA_SOURCES : registers
  DATA_SOURCES ||--o{ CROWD_OBSERVATIONS : emits
  TEMPLE_ZONES ||--o{ CROWD_OBSERVATIONS : about
  TEMPLES ||--o{ CROWD_SNAPSHOTS : summarises
  TEMPLES ||--o{ CROWD_HOURLY_STATS : aggregates
  TEMPLES ||--o{ CROWD_FORECASTS : predicts
  TEMPLES ||--o{ ANNOUNCEMENTS : publishes
  TEMPLES ||--o{ BOOKING_PAUSES : pauses
  TEMPLES ||--o{ FESTIVALS : celebrates
  USERS ||--o{ AUDIT_LOG : acts
  OUTBOX }o--|| TEMPLES : "event for"
```

## 3. Table groups (key columns & constraints)

### 3.1 Identity & tenancy
| Table | Key columns | Notes |
|---|---|---|
| `users`, `sessions`, `accounts`, `verifications` | Better Auth managed | phone (E.164) / email unique when present; `preferred_locale`; `deleted_at` (M7) with CHECK `users_deleted_anonymous`: a deleted row has empty name, no image and a `deleted-<id>@deleted.invalid` email |
| `platform_roles` | `user_id, role` | `platform_admin`, `content_reviewer`, `support_agent` |
| `memberships` | `id, user_id, temple_id, role, status, invited_by, created_at` | unique `(user_id, temple_id)`; role ∈ temple roles |
| `saved_attendees` | `user_id, display_name, age_band` | no ID numbers |

### 3.2 Catalog & content
| Table | Key columns | Notes |
|---|---|---|
| `temples` | `id, slug, booking_mode, status, location geography(Point,4326), state_code, district, city, pincode, timezone, official_booking_url, published_at` | `booking_mode ∈ (NATIVE, EXTERNAL_OFFICIAL, INFO_ONLY, DEMO)`; GiST on `location`; `DEMO` temples visibly labelled |
| `temple_translations` | `temple_id, locale, name, short_description, history, rules, dress_code, accessibility_notes, review_status, last_verified_at, source_id` | trigram GIN on `name` |
| `temple_settings` | hold TTL, max bookings/user/day, early/late grace, freshness threshold, crowd thresholds JSON, nominal throughput | one row per temple |
| `temple_gates`, `temple_zones` | geometry, names (i18n), order | zones used for crowd observations |
| `facilities` | type (parking, toilets, drinking water, wheelchair, cloakroom, footwear stand, medical…), notes | |
| `media_assets` | storage key, variants, alt text (i18n), licence, credit | image licence mandatory |
| `content_sources` | `type (OFFICIAL_SITE, TEMPLE_ADMIN, FIELD_VISIT, PUBLICATION, OTHER), url, description, captured_at` | |
| `content_revisions` | entity ref, proposed JSON, status (`DRAFT, IN_REVIEW, APPROVED, REJECTED, PUBLISHED`), author, reviewer, comments | review workflow |
| `authorisations` | `temple_id, scope (BOOKING, CROWD_DATA, CONTENT), status, evidence_ref, valid_from/to, recorded_by` | required for `NATIVE` |
| `festivals` | `temple_id (nullable = pan-India), key, name (i18n), date range, expected_impact` | |

**As implemented in M2 (ADR-028, migration `0003_catalog_content`):**
| Table | Key columns | Notes |
|---|---|---|
| `content_revisions` | `id, temple_id, status, document jsonb, author_id, reviewer_id, review_comment, submitted_at, reviewed_at, published_at` | status check; partial unique "one working" (DRAFT/IN_REVIEW/REJECTED) and "one published" per temple; review-queue index |
| `temple_profiles` | `temple_id PK, revision_id, document, location geography(Point,4326), state_code, city, district, deities[], tags[], search_text, published_at` | public read model; GiST on location, trigram GIN on search_text, indexes on state and deities |
| `temple_gates` | `id, temple_id, key, name, location, accessible, active, sort_order` | unique (temple_id, key); ids stable across publications |

Translations, facilities, sources and media live inside the revision document for Release 1. `authorisations` and `festivals` arrive with M4/M6.

### 3.3 Scheduling & booking
| Table | Key columns | Constraints |
|---|---|---|
| `darshan_types` | see LLD §4 | unique `(temple_id, code)` |
| `schedule_templates` | `weekday, start_time, end_time, slot_minutes, capacity, valid_during daterange` | EXCLUDE USING gist overlap per darshan type & weekday |
| `schedule_exceptions` | `date, kind (CLOSED, CUSTOM, CAPACITY_FACTOR), payload, reason` | unique `(darshan_type_id, date)` |
| `slots` | `id, temple_id, darshan_type_id, starts_at, ends_at, status` | unique `(darshan_type_id, starts_at)` |
| `slot_inventory` | `slot_id, capacity, held, booked, status, version` | `CHECK (held>=0 AND booked>=0 AND held+booked<=capacity)` |
| `booking_holds` | `id, slot_id, user_id, pax, status, expires_at` | partial unique: one `ACTIVE` hold per `(user_id, darshan_type_id)`; index `(status, expires_at)` |
| `bookings` | `id, booking_ref, temple_id, slot_id, user_id, pax, admitted, status, channel (WEB, APP, CONSOLE_ASSISTED), created_at, cancelled_at, cancel_reason` | `CHECK (admitted <= pax)`; index `(temple_id, slot_id)`, `(user_id, created_at desc)` |
| `booking_attendees` | `booking_id, display_name, age_band` | |
| `idempotency_keys` | see LLD §3.4 | unique `(user_id, route, key)` |
| `booking_pauses` | `temple_id, darshan_type_id?, from, to, reason, created_by` | |

**As implemented in M3 (ADR-029, migration `0004_scheduling`):**
| Table | Key columns | Constraints |
|---|---|---|
| `darshan_types` | `id, temple_id, code, name_en/hi, description_en/hi, duration_minutes, max_group_size, booking_window_days, cancellation_cutoff_minutes, sort_order, status, materialised_through, last_change` | unique `(temple_id, code)`; status and limit checks; sweep index `(status, materialised_through)` |
| `schedule_templates` | `darshan_type_id, weekday, start_minute, end_minute, slot_minutes, capacity, valid_from, valid_to` | **EXCLUDE USING gist** (type =, weekday =, `int4range(start,end)` &&, `daterange(valid_from, valid_to, '[]')` &&); window ≥ one slot |
| `schedule_exceptions` | `darshan_type_id, date, kind (CLOSED, CAPACITY, CUSTOM), capacity_percent, windows jsonb, reason` | unique `(darshan_type_id, date)`; payload must match kind |
| `slots` | `id, temple_id, darshan_type_id, starts_at, ends_at, local_date, status (OPEN, CLOSED), needs_review, review_reason` | unique `(darshan_type_id, starts_at)`; partial index on `needs_review` |
| `slot_inventory` | `slot_id PK, capacity, held, booked, version` | `CHECK (capacity ≥ 0 AND held ≥ 0 AND booked ≥ 0 AND held + booked ≤ capacity)` |

**As implemented in M4 (ADR-030, migration `0005_booking`):**
| Table | Key columns | Constraints |
|---|---|---|
| `booking_holds` | `id, temple_id, darshan_type_id, slot_id, user_id, pax, status (ACTIVE, CONSUMED, RELEASED, EXPIRED), expires_at, closed_at` | partial unique `(user_id, darshan_type_id) where ACTIVE`; partial indexes on expiry and slot for active holds |
| `bookings` | `id, ref, temple_id, darshan_type_id, slot_id, user_id, hold_id, pax, admitted, status (CONFIRMED, CANCELLED_BY_USER, CANCELLED_BY_TEMPLE), local_date, channel, created_at, cancelled_at, cancel_reason` | unique `ref` (Crockford base32 format check), unique `hold_id`, `admitted ≤ pax`, cancelled ⇔ `cancelled_at` set |
| `booking_attendees` | `booking_id, position, display_name, age_band (CHILD, ADULT, SENIOR)` | unique `(booking_id, position)`; **deferred constraint trigger: attendee count = pax** |
| `idempotency_keys` | `user_id, route, key, request_hash, response_status, response_body, created_at` | unique `(user_id, route, key)`; purged after 24 h |
| `waitlist_entries` (R2) | `temple_id, darshan_type_id, slot_id, user_id, pax, status (WAITING/OFFERED/BOOKED/EXPIRED/CANCELLED), hold_id, created_at, offered_at, closed_at` | partial unique `(user_id, slot_id)` while open; unique `hold_id`; CHECK offers carry hold + `offered_at`, closed rows carry `closed_at`; queue index `(slot_id, created_at)` while waiting (ADR-035) |

### 3.4 Ticketing
| Table | Key columns | Notes |
|---|---|---|
| `signing_keys` | `kid, public_key, status, created_at, retired_at` | private keys in secrets manager only |
| `check_ins` | `id, booking_id, temple_id, gate_id, admitted, result, staff_user_id, device_id, scanned_at` | failed scans stored with `result` ≠ VALID |

**As implemented in M5 (ADR-031, migration `0006_ticketing`):**
| Table | Key columns | Constraints |
|---|---|---|
| `signing_keys` | `kid PK, algorithm, public_key (base64url), status (ACTIVE, RETIRED, REVOKED), created_at, retired_at` | public halves only |
| `check_ins` | `id, temple_id, booking_id?, gate_id?, admitted, result, method (QR, MANUAL), staff_user_id, device_id, scanned_at` | `result = 'VALID' ⇔ admitted > 0`; index `(temple_id, scanned_at)` |
| `bookings` (changed) | `status` gains `NO_SHOW` | cancelled statuses ⇔ `cancelled_at`; **trigger: `admitted` never decreases** |

### 3.5 Crowd
> **M6 implemented (migration 0007):** `data_sources`, `crowd_observations` (monthly partitions + default), `crowd_snapshots` (per gate, `gate_id` null = whole temple; separate level/wait classes and confidences), `crowd_hourly_stats` (PK temple × weekday × hour), `crowd_settings` (JSON per temple), `booking_pauses`, `announcements`. Triggers: `data_sources_guard` (simulated only on DEMO temples; kind and temple immutable), `crowd_observations_guard` (source of the same temple and active; class follows source; append-only; gate of the same temple), `crowd_snapshots_guard` / `crowd_hourly_stats_guard` (taint propagation via `crowd_sources_simulated()`), `booking_pauses_guard`. Function `crowd_observations_ensure_partition(month)`. Zones are `temple_gates`; `temple_zones` and `temple_settings` are not created (see ADR-032).


| Table | Key columns | Constraints |
|---|---|---|
| `data_sources` | `id, temple_id, type (STAFF_MANUAL, BOOKING_SYSTEM, CHECKIN_SYSTEM, SIMULATOR, COUNTER_DEVICE, PARTNER_FEED), authorisation_id, is_simulated, status` | `CHECK (type <> 'SIMULATOR' OR is_simulated)` |
| `crowd_observations` (partitioned monthly) | `id, temple_id, zone_id, source_id, observed_at, metric (QUEUE_LENGTH, WAIT_MINUTES, DENSITY_LEVEL, ENTRIES, EXITS), value numeric, data_class, recorded_by` | trigger: if source `is_simulated` then `data_class = 'SIMULATED'` |
| `crowd_snapshots` | `temple_id, zone_id, as_of, level, wait_min, wait_max, data_class, confidence, method, source_ids[]` | latest per zone via index `(temple_id, zone_id, as_of desc)` |
| `crowd_hourly_stats` | see LLD §6.4 | |
| `crowd_forecasts` (R3) | `temple_id, target_start, target_end, level, p50, p90, model_version, generated_at, data_class` | |

### 3.5a Festival calendar (R3, ADR-039)
| Table | Notes |
|---|---|
| `festivals` | `slug` unique (`key-year`), `key`, names/descriptions/date notes en+hi, `starts_on`, `ends_on` (CHECK ≥ start, ≤ 15 days), `kind`, `regions[]`, `busy`, `date_basis` (PANCHANG/ANNOUNCED/EXPECTED), `source_title`, `source_url` (CHECK https), `verified_at` |
| `festival_temples` | `(festival_key, temple_slug)` PK, note en+hi; only published temples are shown |

### 3.5b Tamil and push notifications (R2, ADR-041)
| Table / column | Notes |
|---|---|
| `users.preferred_locale` | CHECK now `en`, `hi`, `ta` |
| `festivals.name_ta`, `description_ta`, `date_note_ta`; `festival_temples.note_ta`; `darshan_types.name_ta`, `description_ta` | Nullable Tamil text; English is shown when empty |
| `push_devices` | `token` unique (CHECK Expo token format), `user_id` → users ON DELETE CASCADE, `platform` android/ios, `locale` en/hi/ta, `created_at`, `last_seen_at`; at most 10 per user; removed on account deletion and when Expo reports the app uninstalled |
| `bookings.reminder_queued_at` | Set in the same transaction as the reminder outbox event, so each booking is reminded once; partial index `bookings_reminder_due_idx` on confirmed, not-yet-reminded bookings |

### 3.5c Crowd intelligence v2 (R3, ADR-042; migration `0013_crowd_v2`)
| Table | Notes |
|---|---|
| `crowd_forecasts` | PK `(temple_id, local_date, hour)`; `p50`, `lo`, `hi` (CHECK 0 ≤ lo ≤ p50 ≤ hi), `festival_key`, `festival_factor` (0.5–5), `data_class` FORECAST/SIMULATED, `source_ids[]` (non-empty), `model_version`, `run_id`. Trigger: SIMULATED exactly when a source is simulated. Replaced per temple by each successful run, in one transaction with its run row. |
| `crowd_model_runs` | One row per forecaster run and temple: status OK/SKIPPED/FAILED, training weeks/points, festival days seen, horizon, `mae_minutes`, `interval_coverage` (0–1), `bias`, `data_class`, `note`. Index `(temple_id, finished_at desc)`. |
| `crowd_alerts` | `kind`, `vigilance` GREEN/YELLOW/ORANGE/RED, `data_class`, `gate_id`, `params` jsonb, `subject` (e.g. `diwali:2027-10-29` or a date), `starts_at`, `ends_at` (CHECK > start), `resolved_at`, `acknowledged_at/by`, `notified_at`. Partial unique index: one open alert per temple, zone, kind and subject. Trigger: live and forecast alerts of a temple with a simulated source are SIMULATED, and only those. Never deleted. |
| `counter_keys` | `key_hash` (SHA-256 hex, unique), `key_prefix`, optional `gate_id`, `name`, created/revoked by and at, `last_used_at`. The key itself is never stored. |

### 3.6 Operations, notifications, audit
| Table | Notes |
|---|---|
| `announcements` | i18n body, severity, `valid_during tstzrange`, status |
| `notification_templates`, `notifications` | channel, locale, status, attempts, provider message id |
| `outbox` | `id, aggregate, event_type, payload, created_at, dispatched_at, attempts` |
| `audit_log` | append-only (`REVOKE UPDATE, DELETE`), `actor_id, actor_role, temple_id, action, entity, entity_id, before, after, ip_hash, at` |

## 4. Personal data inventory (DPDP-relevant)
| Data | Table | Purpose | Retention (proposed) |
|---|---|---|---|
| Phone / email | users | login, booking notifications | while account active; erased immediately on deletion (M7: row kept anonymous as a foreign-key anchor) |
| Attendee names, age band | booking_attendees, saved_attendees | gate verification of group | names replaced by "(removed)" when the account is deleted (M7); bookings: anonymise 12 months after slot (subject to legal review of DPDP Rule retention requirements); saved: until user deletes |
| IP (hashed), device id | audit_log, check_ins | security, fraud | 12 months |
| Staff identity on actions | audit_log | accountability | per audit policy |
No government ID numbers, no biometrics, no precise device location stored in R1.

M7: migration `0008_account_deletion` adds `users.deleted_at` and its CHECK. Reports (`reporting` module) are a read-only query over `slots`, `slot_inventory`, `bookings` and `crowd_observations`; no report tables.

## 5. Seed & demo data
- `DEMO` temples (fictional names, marked) with full schedules, bookings and simulated crowd data.
- Real temples imported as `INFO_ONLY`/`EXTERNAL_OFFICIAL` **only after content is verified** against an official source; footfall sheets used only for simulator parameters.

## 6. To finalise in Stage 6
Exact columns/types, index list with query justifications, partition maintenance job, RLS policies draft, Drizzle schema files, migration naming, seed scripts, ER diagram export (dbdiagram/DBML).

## Demo queue (0022–0024, ADR-067)

`demo_queue` stores a private UUID, temple, visitor, IST day, sequence, group size and transition
timestamps. Unique daily positions and a partial index prevent duplicate active or served tokens per booking. Advisory
transaction locks serialise temple operations. Row locks protect against concurrent account removal.
A trigger rejects joining or serving outside active demo temples. Forced RLS uses tenant_scope.
A booking foreign key and triggers enforce ownership, party size, confirmed status and slot checks. Legacy rows without bookings remain historical only.
Account export includes queue activity without the bearer token. Account deletion detaches the user
and closes pending entries while preserving anonymous daily counts.

## Family circle (migration 0025, ADR-075)

The booking module owns family_circles (organiser, version, plan, meeting choice and hashed
invitation with expiry) and family_circle_members (membership UUID, unique account, seat,
alias, reply, rest preference, suggestion, last voluntary update and optional booking link).
These are personal account records without a temple scope. The service checks the signed-in
member and limits organiser operations. Unique seats 1–12 bound capacity. Lock the account
and then the group before accepting or changing a membership. Deleting the organiser closes
the group unless the role has already been transferred. Membership rows cascade on closure.
Account export includes the caller's own details and current plan. No invitation or other
member's profile is exported. Audit changes by action and group ID in the same transaction.

## Directory Phase 9

Existing versioned content JSON supports an absent postal code for INFO_ONLY.
No schema migration. Directory seed changes go through content review and the
existing publication transaction. See ADR-076 and the source checklist in DIRECTORY.md.

## Visitor guides (ADR-077)

Optional visitorGuide data lives in existing revision JSON. No DDL change. The seed skips working drafts and already supplemented profiles. Review corrections through the console.

## Public directory visibility (ADR-078)

Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority.

Migration 0026 adds temples.directory_visible. Public reads also require active status. No content or revision is removed.

## Partnership follow-ups (ADR-080)

Migration 0027 adds nullable next_action and follow_up_on to temple_join_requests, plus an activity JSONB array with a 25-entry limit. Existing requests start with no reminder and an empty history. This platform-level inbox remains independent of temple tenants.
