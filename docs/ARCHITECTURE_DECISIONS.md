# Architecture Decision Records (ADRs)

**Status of all ADRs below:** `ACCEPTED` — approved by the founder on 2026-11-28 (Drizzle ORM and the separate console app included). ADR-021 hosting follows the zero-cost plan in `COST_PLAN.md`. Changes require a new ADR that supersedes the old one (never silent edits). ADR-026 records amendments found while implementing M0.
**Last updated:** 2026-12-03
**Version facts** were checked against official sources on 2026-11-28 (see Sources). Exact versions are re-verified and pinned at repository setup (Stage 8).

Legend for deviations from the founder's preferred stack: **⚠ Deviation** = recommendation differs from the stated preference; requires explicit approval.

---

## Summary table

| # | Decision | Recommendation | Founder preference | Note |
|---|---|---|---|---|
| 001 | Architecture style | Modular monolith (TS) + separate Python intelligence worker | Same | ✓ |
| 002 | Repo | pnpm workspaces + Turborepo monorepo | — | new |
| 003 | Web framework | Next.js 16 (App Router), React 19, TypeScript | Next.js | ✓ |
| 004 | Admin surface | Separate Next.js app `console` (temple + platform admin) | Not specified | new |
| 005 | Mobile | React Native + Expo (SDK 58+), Expo Router, EAS | Same | ✓ |
| 006 | Backend | NestJS 12 (REST, OpenAPI) | NestJS | ✓ (v12 specifically) |
| 007 | Database | PostgreSQL 17/18 + PostGIS + pg_trgm | Same | ✓ |
| 008 | Data access | **Drizzle ORM** + reviewed SQL migrations | Prisma | **⚠ Deviation** |
| 009 | Cache/queue | **Valkey** 8 + BullMQ | Redis + BullMQ | **⚠ Deviation (minor)** |
| 010 | Real-time | Server-Sent Events + Valkey pub/sub | — | new |
| 011 | Authentication | Better Auth (self-hosted, phone/email OTP) | — | new |
| 012 | Authorisation | Domain RBAC with temple-scoped roles; Postgres RLS as later defence-in-depth | — | new |
| 013 | API style | REST + OpenAPI 3.1, generated typed clients | Same | ✓ |
| 014 | Contracts/validation | Zod schemas in shared package (Standard Schema) | — | new |
| 015 | Booking concurrency | Postgres conditional update on slot inventory + hold rows | — | new |
| 016 | QR passes | Ed25519-signed compact tokens, server-side validation | — | new |
| 017 | Crowd data provenance | Enforced in schema & API envelope | Brief rule | ✓ |
| 018 | Intelligence integration | Python (FastAPI) batch worker writes to Postgres; never on request path | Python/FastAPI | ✓ (with integration constraint) |
| 019 | Maps | MapLibre GL + OSM-based tiles + "Open in Maps" deep links | — | new |
| 020 | Notifications | Email (SES or equivalent) R1; SMS after DLT; Expo push R2 | — | new |
| 021 | Hosting | ₹0 stage: local Docker, then Oracle Always Free VM + R2 + Resend Free; AWS Mumbai later | "cloud deployment" | OPEN (see COST_PLAN.md) |
| 022 | Payments | None in R1; Razorpay proposed for R4 | — | deferred |
| 023 | Testing & observability | Vitest, Testcontainers, Playwright, Maestro, k6; OTel, Sentry, pino | Vitest, Playwright, Sentry, OTel | ✓ + additions |
| 024 | i18n | ICU messages, next-intl (web) / i18next (mobile); reviewed content translations | — | new |
| 025 | Design system | Shared tokens; Tailwind v4 + shadcn/ui (web); NativeWind (mobile, to validate) | Tailwind + shadcn | ✓ |

---

## ADR-001 — Modular monolith + separate intelligence worker
**Context.** One small team; booking correctness needs transactional consistency; crowd/ML work benefits from Python's data ecosystem.
**Decision.** A single deployable NestJS API composed of strictly bounded modules (catalog, scheduling, booking, ticketing, crowd, operations, identity, tenancy, notifications, content, audit). Modules interact via exported application services and domain events (in-process), never by reaching into each other's tables. A separate Python service handles forecasting and heavy analytics.
**Alternatives.** Microservices — rejected: operational cost, distributed transactions around booking, no team-scale need. Pure monolith including ML in Node — rejected: weaker ML tooling.
**Consequences.** Module boundaries enforced by lint rules (`eslint-plugin-boundaries` or dependency-cruiser). Any module can be extracted later because it owns its schema and exposes an interface.

## ADR-002 — Monorepo with pnpm workspaces + Turborepo
**Decision.** `apps/{web,console,mobile,api}`, `services/intelligence` (Python, uv-managed), `packages/{contracts,api-client,design-tokens,ui-web,config,i18n}`.
**Why.** Shared types/contracts and design tokens across four TS apps; atomic changes to API + clients; cached CI.
**Alternatives.** Polyrepo — rejected (contract drift). Nx — capable but heavier; Turborepo is sufficient.

## ADR-003 — Web: Next.js 16 App Router
**Context.** Public temple pages must be SEO-indexable, fast on slow networks, and multilingual; booking flows are interactive.
**Decision.** Next.js 16 (current stable 16.x line; Turbopack default, React Compiler support stable). Temple pages statically generated/revalidated (ISR + tag revalidation on content publish); availability and crowd panels fetched client-side from the API (never cached as static HTML).
**Alternatives.** React Router 7 / Remix — good, smaller ecosystem for ISR patterns. Astro — excellent for content, weaker for app-like booking flows. SvelteKit — would split skills from React Native.
**Risk & mitigation.** Next.js has had frequent security releases in 2026; we pin, subscribe to advisories, and upgrade monthly. Next.js is used as a rendering layer only — **no business logic in Next.js server actions**; all writes go to the API.

## ADR-004 — Separate `console` app for temple and platform administration
**Decision.** A second Next.js app (client-heavy, `noindex`) on a separate subdomain (`console.`) hosting temple workspaces and a role-gated platform-admin area, plus the staff scanner as an installable PWA route.
**Why.** Different security posture (stricter CSP, no public caching, separate cookie scope), different bundle needs (tables, charts, camera), isolates admin code from public site. Platform admin and temple admin share 70% of components, so one app rather than two.
**Alternative.** Admin inside the public app — rejected (blast radius, bundle bloat).

## ADR-005 — Mobile: React Native + Expo
**Decision.** Expo SDK 58+ (React Native 0.88, New Architecture only), Expo Router, EAS Build/Submit/Update. Single app with devotee mode and staff scanner mode (role-gated).
**Alternatives.** Flutter — strong, but a second language/UI system, no code sharing with web. Native (Kotlin/Swift) — two codebases. PWA-only — weak iOS push/offline story and app-store discoverability for devotees.
**Consequences.** Shares `contracts`, `api-client`, `design-tokens`, `i18n` with web. Mobile starts in R2 against the stable R1 API.

## ADR-006 — Backend: NestJS 12
**Context.** NestJS 12 (2026) moved core packages to ESM, added first-class Standard Schema validation, and native observability support; v11 remains supported.
**Decision.** NestJS 12 on Node.js Active LTS, Express 5 adapter (default; broadest middleware compatibility incl. Better Auth handler). Fastify adapter may be adopted later if profiling justifies it.
**Alternatives.** Fastify/Hono bare — faster, but we'd rebuild DI, guards, module structure. Go — excellent performance, loses type-sharing with clients. Django/FastAPI — would split the main product from the TS clients. Next.js route handlers as backend — rejected: mobile and partners need a standalone, versioned API; long-running jobs don't belong in a web framework.
**Risk.** Some third-party Nest libraries may lag v12 ESM; fallback is NestJS 11.1 with a planned upgrade (decided at setup after a compatibility spike).

## ADR-007 — PostgreSQL + PostGIS + pg_trgm
**Decision.** PostgreSQL (17 or 18, whichever the chosen managed provider supports with PostGIS) as the single system of record, with PostGIS (geography points, radius search), `pg_trgm` + `unaccent` (fuzzy search), native range types & exclusion constraints (schedule overlaps), declarative partitioning (crowd observations by month).
**Alternatives.** MySQL — weaker geo and constraints. MongoDB/Firebase — no relational integrity for bookings; original docs' Firebase "real-time" need is met by SSE. Dedicated search engine (Meilisearch/OpenSearch) — not needed until catalogue is large; revisit at >10k temples.

## ADR-008 — Data access: Drizzle ORM (⚠ Deviation from Prisma)
**Context.** Our schema relies on DB-native features: PostGIS geography, exclusion constraints, partial/unique indexes, check constraints, conditional atomic `UPDATE … RETURNING`, `SELECT … FOR UPDATE SKIP LOCKED`, partitioned tables.
**Options considered.**
| | Prisma 7 (stable 7.x; Rust-free TS client) | Drizzle (stable 0.45.x; 1.0 in RC) | Kysely + SQL migrations |
|---|---|---|---|
| PostGIS | Not first-class; `Unsupported` types + raw SQL | Geometry/geography column types; raw SQL ergonomic | Raw SQL |
| Complex constraints | Via raw SQL in migrations | Partial support + custom SQL migrations | Full |
| Concurrency SQL | `$queryRaw` | Native query builder + `sql` template | Native |
| DX / tooling | Excellent schema DSL, Studio | Good; SQL-like | Minimal |
| Maturity risk | Low; v8 in RC | 1.0 not GA yet | Low |
**Decision.** Drizzle ORM, pinned to the stable 0.45.x line, with migrations generated then **reviewed and hand-edited as SQL** (PostGIS, constraints, triggers). Upgrade to 1.0 once GA in a dedicated, tested change.
**Why not Prisma.** It would work, but our most critical code (capacity, provenance, geo) would live in raw SQL outside Prisma's type system, eroding its main benefit.
**If the founder prefers Prisma:** acceptable fallback — booking/geo repositories would use `TypedSQL`/raw queries. Decision OD-01.

## ADR-009 — Valkey + BullMQ (⚠ minor deviation from "Redis")
**Decision.** Valkey 8 (BSD-3, wire-compatible with Redis; BullMQ and ioredis work unchanged) for: rate limiting, availability read cache, BullMQ job queues (hold expiry sweeps, notifications, aggregation), pub/sub for SSE fan-out.
**Why.** Redis 8 is licensed RSALv2/SSPLv1/AGPLv3; Valkey keeps a permissive licence with identical client APIs, and managed offerings exist (e.g., ElastiCache for Valkey). Switching back is a config change.
**Invariant.** Valkey is **never** the source of truth for capacity or bookings; losing it loses only cache and queued work (jobs are re-derivable from Postgres).

## ADR-010 — Real-time via Server-Sent Events
**Decision.** Public crowd panels and console dashboards subscribe via SSE (`GET /v1/temples/{id}/live`), backed by Valkey pub/sub across API instances. Clients fall back to 60 s polling.
**Why.** Updates are one-way; SSE works over HTTP/2, proxies and CDNs with less infrastructure than WebSockets. WebSockets/Socket.IO reconsidered only for bidirectional needs.

## ADR-011 — Authentication: Better Auth
**Decision.** Better Auth (self-hosted TypeScript library, data in our Postgres) with phone-number OTP and email OTP plugins, session cookies for web/console, bearer sessions for mobile; admin plugin for platform-level user management. Google sign-in optional later.
**Alternatives.** Clerk/Auth0 — fast, but per-MAU cost at devotee scale and personal data held by a foreign processor (DPDP processor contracts needed). Keycloak — powerful but heavy (Java, ops burden). Supabase Auth — couples us to Supabase. Custom JWT — avoidable security risk.
**Constraints.** SMS OTP in India requires TRAI DLT registration (entity, header, templates) — see OD-06; R1 can launch with email OTP and a dev-only console OTP sink.

## ADR-012 — Authorisation: domain-owned, temple-scoped RBAC
**Decision.** Identity comes from Better Auth; **authorisation lives in our `tenancy` module**: `memberships(user, temple, role)`, roles → permissions mapping in code, NestJS guards + a policy service (`can(user, action, resource)`), every tenant-scoped query requires a `templeId` from the authorised context (repository API makes it impossible to omit). Platform roles separate from temple roles (no privilege bleed).
**Roles (R1):** `devotee`; temple: `temple_admin`, `temple_manager`, `ops_officer`, `gate_staff`, `content_editor`, `viewer`; platform: `platform_admin`, `content_reviewer`, `support_agent`.
**Later.** Postgres Row-Level Security on tenant tables as defence in depth (ADR to follow before R4).

## ADR-013 — REST + OpenAPI 3.1
**Decision.** Resource-oriented REST under `/v1`, OpenAPI 3.1 generated from code, published spec, generated clients (`openapi-typescript` + `openapi-fetch`) for web, console, mobile. Errors as RFC 9457 `application/problem+json`. Cursor pagination. `Idempotency-Key` on unsafe creates.
**Alternatives.** GraphQL — flexible, but caching, rate-limiting and partner exposure harder; not needed. tRPC — great TS DX but poor for mobile versioning and third parties.

## ADR-014 — Shared Zod contracts
**Decision.** Request/response schemas in `packages/contracts` (Zod), used by NestJS (Standard Schema validation), web/console forms, and mobile forms. OpenAPI generated from them. One definition per shape.

## ADR-015 — Booking concurrency on Postgres
**Decision.** Each concrete slot has one `slot_inventory` row with `capacity`, `held`, `booked`. A hold is acquired by a single conditional statement (`UPDATE … SET held = held + :n WHERE id = :slot AND status = 'OPEN' AND booked + held + :n <= capacity RETURNING …`) inside a transaction that inserts the `booking_hold`. Confirmation moves `held → booked` atomically. Expired holds released by a sweeper (`FOR UPDATE SKIP LOCKED`) plus lazy release on read. Check constraints guarantee `0 ≤ held`, `0 ≤ booked`, `booked + held ≤ capacity` can never be violated even by a buggy code path.
**Alternatives.** Redis counters — fast but split-brain with DB; Postgres row lock handles thousands of updates/s on one row adequately for R1–R3 scale. Advisory locks — unnecessary. Per-seat rows — unnecessary (darshan capacity is fungible).
**Scale path.** For TTD-scale release-window bursts: virtual waiting room (queue token gate in Valkey) in front of the same Postgres invariant.

## ADR-016 — QR pass tokens
**Decision.** QR contains a compact signed token: PASETO v4.public (Ed25519) — or JWS with EdDSA if library maturity dictates — payload `{v, kid, bid (booking public id), tid (temple), sid (slot), pax, iat, exp}`; no personal data. Server-side validation is authoritative (signature + booking state + window + remaining pax). Keys rotated with `kid`; private keys in a secrets manager. Offline verification (R2) uses the public key + a downloaded revocation/consumption delta.

## ADR-017 — Crowd data provenance enforced in the data model
**Decision.** Every crowd datum carries `data_class ∈ {OBSERVED, ESTIMATED, HISTORICAL, FORECAST, SIMULATED}`, `source_id`, `observed_at/as_of`, and (non-observed) `confidence`. Simulated sources can only emit `SIMULATED` (DB constraint/trigger); derived values inherit `SIMULATED` if any input is simulated ("taint propagation"). The API wraps crowd values in a `ProvenancedValue` envelope; UI components cannot render a crowd value without its badge (enforced by component API and tests).

## ADR-018 — Intelligence service integration
**Decision.** `services/intelligence` = Python (uv, FastAPI for health/admin triggers, pandas, scikit-learn; LightGBM/statsmodels evaluated in R3). It runs **as a batch worker**: reads observations/check-ins from Postgres (read-only role), writes `crowd_forecasts` and `slot_recommendation_scores` with model version + metrics. The API serves those tables. No synchronous API→Python calls on user requests, so Python downtime never breaks booking or browsing.
**R1:** wait-time estimation and rules-based recommendations are implemented in the TS `crowd` module (transparent formulas, see LLD). Python service is scaffolded in R1 for the simulated-data generator and becomes the forecasting engine in R3.

## ADR-019 — Maps
**Decision.** Display maps with MapLibre GL (web) / MapLibre React Native (mobile) using OSM-derived vector tiles (self-hosted PMTiles on object storage or a free-tier tile provider); directions via "Open in Google Maps/Apple Maps" deep links (no per-call cost). Geocoding during admin onboarding manual or via a low-volume API. Google Maps Platform (India pricing) or Mappls reconsidered when in-app routing/places are needed (R5).
**Note.** OSM attribution must be displayed.

## ADR-020 — Notifications
**Decision.** `notifications` module with channel adapters behind an interface; jobs via BullMQ; templates versioned and localised. R1: email (Amazon SES in Mumbai if AWS is chosen, otherwise an equivalent transactional provider). SMS: Indian DLT-compliant provider after DLT registration (OD-06). R2: Expo push. WhatsApp Business: future, needs approval.

## ADR-021 — Hosting (OPEN — needs approval because it costs money)
**Update 2026-11-28: zero-cost constraint.** The founder wants to spend nothing in the initial stage, so build everything locally with Docker Compose, then host staging/demo on Oracle Cloud Always Free (single Arm VM, Docker Compose, Caddy for HTTPS), with Cloudflare R2 free for object storage and Resend Free for email. The AWS proposal below is deferred until there is a budget for a real pilot. Details: `COST_PLAN.md`.
**Original recommendation (deferred).** India region for latency and data-residency posture. Proposed: AWS `ap-south-1` (Mumbai) — RDS PostgreSQL (PostGIS supported), ElastiCache for Valkey, S3 + CloudFront, ECS Fargate for API/console/web/worker containers, SES. Staging can run cheaper (single small instance with Docker Compose + managed Postgres) until a pilot.
**Update 2026-12-03: private review site built.** Founder approved a private, password-protected review deployment on Oracle Always Free (single VM, Docker Compose, Caddy, free DuckDNS subdomain, Gmail SMTP instead of Resend because Resend Free cannot verify a DuckDNS domain). Not a public release. Details: `DEPLOY_REVIEW.md`.
**Alternatives.** GCP Mumbai/Delhi (TTD runs on GCP — equally viable); Vercel for `web` (simplest Next.js hosting; check function region availability and data flows); single VPS (cheapest, more ops work). Decide before first staging deploy → OD-05.

## ADR-022 — Payments (deferred)
**Decision.** No money movement in R1 (no fake payment flows either). R4: Razorpay (RBI-authorised payment aggregator; UPI Intent/QR — UPI Collect is being deprecated) for paid darshan **only** where the temple has authorised us and the merchant-of-record/settlement model is legally reviewed. Payment state machine and webhook idempotency designed now (LLD) so booking states don't change later.

## ADR-023 — Testing & observability
**Testing.** Vitest (unit), Testcontainers with real PostGIS (integration, incl. concurrency tests), Supertest (API), Playwright (web/console E2E), Maestro (mobile E2E, R2), k6 (load), axe-core (a11y), Schemathesis or equivalent (OpenAPI contract fuzzing, later). pytest for Python.
**Observability.** OpenTelemetry SDK (traces/metrics; NestJS 12 native observability hooks), pino structured JSON logs with request IDs, Sentry for errors (web, console, api, mobile). Business metrics: bookings/min, hold expiry rate, check-in latency, observation freshness.

## ADR-024 — Internationalisation
**Decision.** ICU MessageFormat strings in `packages/i18n`; next-intl in web/console, i18next in mobile. Locale-prefixed routes on web (`/en`, `/hi`). Content fields stored per locale with review status; machine translation (Bhashini APIs or LLM) only produces **drafts** that a reviewer approves before publishing factual guidance. Fonts: Noto Sans family with Devanagari and regional scripts subset per locale.

## ADR-025 — Design system
**Decision.** `packages/design-tokens` (colour, type scale, spacing, radius, motion; light/dark/high-contrast) as the single source. Web/console: Tailwind CSS v4 + shadcn/ui components customised to tokens (owned code, not a template). Mobile: tokens consumed via NativeWind or an equivalent — validated in Stage 7 spike. Details in `DESIGN_SYSTEM.md`.

---

## ADR-026 — M0 implementation amendments (ACCEPTED, engineering-owned)
Findings from building M0. None of them changes the product architecture.
1. **NestJS 12 confirmed** (ED-01). The compatibility spike passed: Standard Schema validation with Zod 4 (`StandardSchemaValidationPipe`, `@Body({ schema })`), OpenAPI generated from Zod schemas (`@ApiResponse({ standardSchema })`), nestjs-pino, Express 5.
2. **TypeScript pinned to 6.0.x.** TypeScript 7 (the native port) is released, but the NestJS 12 migration guide targets TS 6 and decorator metadata support is what matters most. Revisit in a dedicated upgrade.
3. **Integration tests use real services, not Testcontainers.** In CI they use GitHub Actions service containers (PostGIS 17-3.5, Valkey 8); locally they use Docker Compose or natively installed Postgres/PostGIS. The intent of ADR-023 (tests against real PostGIS, never mocks) is unchanged. This works where a Docker daemon is unavailable.
4. **OpenAPI 3.0.0** is what `@nestjs/swagger` 12 emits today. We stay on 3.0 until the tooling emits 3.1. Generated clients are unaffected.
5. **Node.js:** CI runs the Active LTS from `.nvmrc` (24); Node ≥ 22 is supported.
6. **Shared configuration lives at the repo root** (`tsconfig.base.json`, `eslint.config.mjs`, Prettier) instead of a `packages/config` workspace: fewer moving parts for the same effect. `packages/ui-web` and `packages/i18n` are created in M2 when the first shared components and translated strings exist.
7. **Module boundaries** are enforced with ESLint `no-restricted-imports` rules (domain layer cannot import NestJS/ORM/infra; cross-module imports only via a module's `index.ts`).
8. **Next.js `output: "standalone"`** is deferred to M8 (container images); M0 uses `next start`.

## ADR-027 — M1 implementation decisions (ACCEPTED, engineering-owned)
1. **Better Auth mounted on Express before Nest's body parser** (`/v1/auth/*`), with `bodyParser: false` and explicit JSON/urlencoded parsers (100 kB limit) for all other routes.
2. **Email OTP only** (6 digits, 5-minute expiry, hashed at rest, max 5 attempts), sessions in Postgres, DB-backed rate limiting (send OTP: 3/min, sign-in: 10/min per client IP, configurable).
3. **Client IP for rate limiting:** Express `trust proxy = 1` resolves `req.ip`; the API overwrites an internal header (`x-mds-client-ip`) that Better Auth reads, so clients cannot spoof their IP with forged `X-Forwarded-For` chains.
4. **CSRF defence in depth:** state-changing requests carrying an `Origin` header outside `CORS_ORIGINS` are rejected (403) on all routes; requests without `Origin` (mobile, server-to-server) are allowed; cookies stay `SameSite=Lax`.
5. **Authorisation:** global `AuthGuard` (deny by default, `@Public()` opt-out); `RequireTemplePermission` / `RequirePlatformPermission` decorators; `TempleScope` can only be created by the temple guard (lint rule forbids importing its token elsewhere). Platform admins get **no** implicit access to temple workspaces. An automated test fails if any route is unguarded.
6. **Database-enforced invariants:** audit log append-only (UPDATE/DELETE/TRUNCATE triggers); a temple can never lose its last active `temple_admin` (trigger `memberships_last_admin`); one open invitation per email per temple (partial unique index).
7. **Invitations:** 256-bit token, only its SHA-256 stored; token travels in the URL fragment (`#token=`) so it never reaches server logs; raw token is removed from the outbox payload after the email is sent.
8. **Outbox dispatcher is a Postgres poller** (`FOR UPDATE SKIP LOCKED`, exponential backoff, max 10 attempts) rather than BullMQ: delivery needs no Valkey and survives cache loss. BullMQ (ADR-009) is introduced for scheduled jobs in M3. The worker runs as `dist/worker.js` or inside the API with `RUN_OUTBOX_WORKER=true` (single-server/free deployment).
9. **Test email capture:** `EMAIL_TRANSPORT=capture` + `/v1/dev/mailbox` for integration/E2E tests; env validation forbids non-SMTP transports in production, and the endpoint returns 404 otherwise.
10. **Better Auth `verifications.id` is `text`** (it writes non-UUID ids); all other identity ids are UUIDs.

## ADR-028 — M2 catalog & content decisions (ACCEPTED, engineering-owned)
1. **One versioned JSON document per temple** (`content_revisions.document`), validated by the shared Zod schema `TempleContentDocument`. Workflow `DRAFT → IN_REVIEW → REJECTED | PUBLISHED → SUPERSEDED`; at most one working and one published revision per temple (partial unique indexes). This replaces the per-entity tables sketched in DATABASE_DESIGN §3.2 (`temple_translations`, `facilities`, `content_sources`, `media_assets`) for Release 1: one reviewable unit is simpler to diff, approve and roll back.
2. **Published projection** `temple_profiles` (geography point, state, city, deities, tags, normalised search text) is rewritten in the publishing transaction and is the only table public queries read. Search: `pg_trgm` `word_similarity ≥ 0.35` or substring match, PostGIS `ST_DWithin` for "near", offset paging (relevance ordering makes keyset paging awkward; page ≤ 100).
3. **Provenance is mandatory:** every filled section must point to a source and a verified-on date, otherwise submission fails with field-level errors. The public page shows "Source · Last verified" under each section.
4. **Booking-mode rules at publication:** `EXTERNAL_OFFICIAL` requires an official booking URL (shown as an external link only, never proxied); other modes may not carry one.
5. **Four-eyes review:** a content author cannot approve their own revision, except a `platform_admin`, whose self-approval is recorded (`selfApproved` in the audit event) — needed while the team is one person.
6. **Gates keep stable ids** by their `key` across publications (removed gates are deactivated, not deleted), because M3 schedules and M5 scans will reference them.
7. **Photos only from `upload.wikimedia.org`** with author, licence and file page, until object storage arrives (zero-cost plan). Demo temples carry no photos so nothing real is attached to fictional places.
8. **Website caching:** temple pages render on first request and are cached (revalidate 3600 s, tags `temple:<slug>` and `catalog`). Publishing emits `catalog.temple_published` through the outbox; its handler calls the website's `/api/revalidate` with a shared secret (constant-time check, tag allowlist) so changes appear within seconds; the outbox retries on failure.
9. **Demo temples are `noindex`**, excluded from the sitemap and carry no JSON-LD; they are labelled on every card and page.
10. **Map display (MapLibre) is deferred**; profiles link to Google/Apple Maps directions instead, which costs nothing and needs no API key.

## ADR-029 — M3 scheduling decisions (ACCEPTED, engineering-owned)
1. **Schedules only for `NATIVE` and `DEMO` temples.** Darshan types, weekly windows and slots exist only where bookings happen on this platform; `EXTERNAL_OFFICIAL` / `INFO_ONLY` temples describe timings in their content instead. The API refuses with `BOOKING_MODE_NOT_SUPPORTED`.
2. **One time zone: India Standard Time** (UTC+05:30, no DST). Weekly windows are stored as minutes after IST midnight; slots as UTC instants plus their IST date. A per-temple `timezone` column is not needed while the platform is India-only.
3. **Overlap is impossible in the database:** an exclusion constraint (`btree_gist`) on darshan type × weekday × minute range × validity date range. Capacity invariants (`held + booked ≤ capacity`, non-negative counts) are CHECK constraints on `slot_inventory` (ADR-015), ready for M4 holds.
4. **Materialisation is a pure function plus a reconcile step** (`domain/materialiser.ts`), run inside the same transaction as every schedule change, so the console always shows the effect immediately. Rules: past slots are never touched; empty slots that are no longer scheduled are deleted; slots with holds or bookings are never deleted or shrunk below what is taken — they are closed or kept and **flagged for review** (`needs_review`, with a reason). Re-running changes nothing (idempotent).
5. **Daily roll-forward uses a Postgres sweeper, not BullMQ** (supersedes the BullMQ note in ADR-027 §8 for this job). The worker extends any active darshan type whose `materialised_through` is behind its booking window (`FOR UPDATE SKIP LOCKED`, every `SCHEDULE_SWEEP_MS`, default 5 min). It needs no Valkey, is safe with several workers, and catches up automatically after downtime. BullMQ remains an option for later jobs that need it.
6. **Public availability shows buckets, never counts:** `AVAILABLE` / `FILLING_FAST` (≤ 20 % and ≤ 50 places left) / `FULL`, plus `CLOSED` and `NO_SLOTS` days with the temple's reason. It is fetched in the browser and revalidated on every request (`Cache-Control: max-age=15`, `fetch` `cache: "no-cache"`), never baked into cached pages (ADR-003). Availability is not crowd data and is not labelled as such.
7. **Darshan-type lifecycle:** `DRAFT → ACTIVE ⇄ INACTIVE`. Activation requires at least one weekly window. Deactivation removes unbooked future slots and flags booked ones.

## ADR-030 — M4 booking decisions (ACCEPTED, engineering-owned)
1. **Holds then confirmation.** A hold reserves places for `HOLD_TTL_SECONDS` (default 10 min); confirming it with attendee details turns it into a booking. Taking a new hold for the same darshan type releases the user's previous one (one active hold per user per type, also a partial unique index).
2. **Capacity is decided by one conditional `UPDATE` of `slot_inventory`**, the last write of the hold transaction (`held + booked + Δ ≤ capacity`), backed by the CHECK constraint. Releasing the user's previous hold on the same slot and expiring lapsed holds are folded into the same statement, so the hot row's lock is held as briefly as possible.
3. **Expiry:** capacity decisions expire lapsed holds immediately (lazy release); a worker sweeper (`HOLD_SWEEP_MS`, default 15 s, `SKIP LOCKED`) returns the rest. Public availability can lag by at most one sweep. It never reads `booking_holds`, so the scheduling module doesn't depend on booking.
4. **Idempotency:** `POST /holds`, `POST /bookings` and `POST /bookings/{ref}/cancel` require an `Idempotency-Key`. The work and the stored response commit in one transaction; same-key requests are serialised with a transaction-scoped advisory lock and replay the first response (`Idempotent-Replayed: true`); a reused key with a different body gets `422 IDEMPOTENCY_KEY_REUSED`. Failed requests aren't stored, so they can be retried. Keys are purged after 24 h.
5. **Limits:** at most `pax ≤ maxGroupSize`, and 2 confirmed bookings per user per temple per date, checked when holding (early feedback) and enforced exactly, under an advisory lock, at confirmation. Cancellation closes `cancellationCutoffMinutes` before the slot.
6. **Booking references:** 10 characters of Crockford base32 (no I, L, O, U), random, unique, with a DB format check.
7. **Personal data:** attendees are a display name and an age band (child / adult / senior), with no ID numbers. Names are visible to the owner and to temple staff with `bookings.read` (admin, manager, ops officer, gate staff; not viewers or content editors). They are never written to the audit log. The email address in outbox payloads is redacted after delivery. A deferred constraint trigger keeps the attendee count equal to `pax`.
8. **Holds are not audited** (high volume, transient; `booking_holds` itself is their history). Confirmations and cancellations are audited.
9. **Demo honesty:** every DEMO booking page and email says it is fictional and admits no one. NATIVE temples can take bookings technically; recording temple authorisation evidence before a temple is switched to NATIVE remains a platform rule (ADR-012 / OD).
10. **Load test:** `apps/api/scripts/load-booking.mjs` (Node, no extra tools) — 200 signed-in devotees, steady hold traffic on one 120-place slot, then mass confirmation, while sampling the inventory. In the 2-vCPU development sandbox (load generator, API and Postgres sharing the same two cores) it sustained **~170 holds/s with zero overbooking, exact counts and no server errors**; profiling showed the shared CPU as the limit (not the inventory row lock or commit flushes). The 200 req/s target is re-verified on the staging host at M8. k6 was not used because installing an external binary was not permitted in the sandbox.

## ADR-031 — M5 ticketing & check-in decisions (ACCEPTED, engineering-owned)
1. **Pass format: PASETO v4.public (Ed25519)** implemented on Node's built-in crypto (about 60 lines, no third-party crypto). It is verified byte-for-byte against the official PASETO test vectors. Claims are only `{bid (booking ref), pax, iat, exp}`; the footer carries the key id; an implicit assertion (`mds-pass-v1`) binds tokens to this application. Tokens are about 220 characters, so the QR codes stay small. No names, user ids or temple ids are in the QR.
2. **Deterministic passes:** a pass is derived on demand from the booking (`iat` = booking time, `exp` = gate close), so the pass page and the email QR are identical and nothing secret is stored per booking.
3. **Keys:** the private key comes from `TICKET_SIGNING_KEY` (base64url Ed25519 seed) and `TICKET_KEY_ID`, both required in production (env validation). Development and tests use a temporary key. Every public key is registered in `signing_keys` (`ACTIVE`, `RETIRED` = still verifies issued passes, `REVOKED` = rejected), and verification caches keys for 60 s, so rotation and revocation need no restart. `pnpm --filter @mds/api ticket:keygen` prints a new key.
4. **The server is authoritative:** a valid signature is necessary, never sufficient. Each scan checks the signature and key, the temple, the booking status (cancelled or no-show refused), the gate window (opens 30 min before the slot, closes 60 min after it ends) and the remaining count. A pass for another temple answers `WRONG_TEMPLE` without revealing anything about it.
5. **Two steps at the gate:** `verify` changes nothing (refusals are logged); `admit` re-evaluates under a row lock on the booking and requires an `Idempotency-Key` (the scanner keeps the key across network retries). Partial admission is supported (admit 1 of 3 now, 2 later), by QR or by typed reference.
6. **Double admission is impossible:** row lock plus conditional update (`admitted + n ≤ pax`), backed by the existing CHECK (`admitted ≤ pax`) and a new trigger that makes `admitted` monotonic. Tested with 20 simultaneous admissions from two staff members: exactly one succeeds.
7. **Every scan is recorded** in `check_ins` (result, method QR or MANUAL, gate, staff, device id); admissions are also audited. Bookings with anyone admitted can no longer be cancelled online.
8. **No-shows:** the worker marks confirmed bookings with nobody admitted as `NO_SHOW` once the gate window closes. Places are not returned because the slot is over.
9. **Scanner:** a console page (installable via a web manifest) using the camera through the Barcode Detection API where available, with a jsQR fallback for Safari and Firefox, plus manual entry. Offline scanning is R2. Permission `checkin.perform`: gate staff, ops officers, managers, admins.
10. **Email:** confirmation emails carry the pass as an inline PNG (`cid:pass-qr`) with the reference as a fallback.
11. **Measured:** scan validation p50 8.5 ms, p95 13 ms (integration test, local), against the < 400 ms target. The E2E test scans a real QR image through Chrome's fake camera.

## ADR-032 — M6 crowd intelligence & operations decisions (ACCEPTED, engineering-owned)
Implements ADR-010 (live updates), ADR-017 (provenance) and LLD §6 for R1. Within the accepted architecture; no new infrastructure.
1. **Provenance is enforced in the database, not only in code.** A `SIMULATOR` data source is always `is_simulated` (CHECK) and is allowed only on `DEMO` temples (trigger). An observation's class follows its source: `SIMULATED` if and only if the source is simulated. Snapshots and hourly statistics list their `source_ids`; a trigger refuses any row whose classes are not `SIMULATED` exactly when one of those sources is simulated (taint propagation), and refuses sources of another temple. Observations are append-only.
2. **Zones are gates.** Observations and snapshots are per `temple_gates` row, or for the whole temple (`gate_id` null). No separate zone table until a temple needs queue points that are not gates.
3. **Snapshots on write.** Each observation recomputes its zone's snapshot in the same transaction from the freshest observation of each metric inside the freshness window; readers only read snapshots. Wait time: a fresher staff-reported wait is shown as `OBSERVED`; otherwise Little's law `W ≈ L / μ` from the latest queue length, with μ from gate check-ins in the last 15 minutes (at least 5 admissions) or the temple's nominal rate, shown as a range that widens with age (±20 % fresh, up to ±60 %), confidence `1 − u`. Crowd level: a fresher staff density level (`OBSERVED`), else the temple's queue-length thresholds (`ESTIMATED`); no thresholds → no derived level. Values older than the freshness threshold (default 30 min) are flagged `stale`; after 6 hours they are not shown at all.
4. **Patterns:** the worker rebuilds `crowd_hourly_stats` hourly: p50/p90 of the wait mid-point by IST weekday × hour over the trailing 8 weeks; cells with fewer than 3 readings are not shown. Class `HISTORICAL`, or `SIMULATED` if any input was. Festival-day separation (LLD §6.4) waits for festival calendars (R2).
5. **Recommendations (`rec-rules-v1`):** `0.6·(1 − expected crowd, normalised over the day) + 0.3·(remaining capacity ratio) + 0.1·0.5` (neutral preference until devotees can state preferences); expected crowd from the pattern, else from how full each slot is. Full slots are never suggested; top 3 with plain-language reasons; the response states its basis (`HISTORICAL_PATTERN` / `BOOKING_LOAD`) and the data class behind it. No counts are exposed.
6. **Simulator in TypeScript, not Python (R1; amends the R1 note of ADR-018).** It must write through the same ingestion path (source → observation → snapshot), which lives in the API. It is deterministic per temple and time, idempotent, and only runs for DEMO temples (refused with 422, and by the database). The worker adds a live simulated reading every 10 minutes (aligned ticks under an advisory lock, so several workers never double-write). The Python service remains the R3 forecasting engine (ADR-018).
7. **Live updates (ADR-010):** `GET /v1/catalog/temples/{slug}/live` is a hand-written SSE endpoint. Events (`crowd`, `status`) carry the full current state, never deltas, so a reconnecting client is complete after its first two events; changes are debounced (300 ms) and a heartbeat comment keeps proxies open. Change signals cross API instances and the worker through Valkey pub/sub and carry no data (subscribers re-read Postgres); if Valkey is down, signals still reach subscribers in the same process. The website falls back to 60-second polling when EventSource is unavailable or keeps failing.
8. **Pauses** (`booking_pauses`, per darshan type or temple-wide, optional end, liftable) are enforced when holding **and** when confirming (`TEMPLE_PAUSED`, 409, with the reason), shown in day availability and the live status, and never touch existing bookings. Permission `bookings.pause`: ops officers, managers, admins.
9. **Announcements:** draft → published → withdrawn (kept for the record), optional start/end, severity INFO / ADVISORY / URGENT written out in words. Permission `announcements.manage`: managers and admins.
10. **New permissions:** `crowd.read` (all staff roles except content editors), `crowd.record` (gate staff, ops officers, managers, admins), `bookings.pause`, `announcements.manage`. Crowd settings and demo simulation use the existing `temple.settings.manage` (temple admins).
11. **Storage:** `crowd_observations` is range-partitioned by month (UTC) with a default partition; months from 2026-01 to 2027-12 are created by the migration and the worker keeps three months ahead.

## ADR-033 — M7 quality-pass decisions (ACCEPTED, engineering-owned)
Implements ADR-024 (i18n) for the website, the DPDP rights in SECURITY_DESIGN §5, and the M7 roadmap items. No new infrastructure or dependencies.
1. **Website language routing (amends ADR-024's URL shape).** English stays at plain paths (`/temples/…`) and Hindi lives under `/hi/…`, instead of `/en/…` and `/hi/…`. Reason: every existing English URL, link, email and search result keeps working. Internally all pages sit under `app/[locale]`; `proxy.ts` rewrites plain paths to `/en/…` and redirects an explicit `/en/…` to the plain path (one URL per page). Pages declare `hreflang` alternates and the sitemap lists both. Unknown paths render the translated not-found page.
2. **Translations without a new library.** The existing `@mds/i18n` catalogue gained `hi` (a partial catalogue that falls back to English). Server Components read the locale with `next/root-params` (`getI18n()`), Client Components with a React context (`useT()`, `useLocalePath()`). Tests check that every website message has a Hindi version with the same `{placeholders}`. next-intl (named in ADR-024) is not needed at this size; revisit if plural/ICU rules become necessary. The console stays English for now.
3. **Temple content is not machine-translated.** Profiles stay English on Hindi pages, marked `lang="en"` for screen readers, with a one-line note; reviewed Hindi content arrives with the per-locale content workflow (ADR-024). Hindi UI strings were drafted by the engineering team and need a native speaker's review before public launch.
4. **Account rights (DPDP Act 2023):** `GET /v1/me/export` returns everything held about the person (profile, staff access, bookings with attendees). `DELETE /v1/me` (body `{"confirm":"DELETE"}`) in one transaction: releases active holds, cancels bookings whose slot has not started and nobody entered (ignoring the usual cut-off so places return; reason `ACCOUNT_DELETED`, no emails), replaces attendee names with "(removed)", drops stored idempotent responses, deletes sessions/accounts/pending codes, and replaces name and email (`deleted-<id>@deleted.invalid`) with `deleted_at` set. A database CHECK forbids a "deleted" user row that still identifies anyone. The row stays only as an anonymous anchor so temples' booking counts and the audit trail remain consistent. Deletion is refused (`409 ACCOUNT_HAS_STAFF_ACCESS`) while the person holds temple or platform staff access. Audit rows written before deletion keep the actor email they recorded (append-only security log); this needs confirmation in the legal review before launch.
5. **Reports are a read model.** A new `reporting` module reads bookings, slots, check-in totals and crowd observations with one SQL query and never writes. `GET /v1/temples/{templeId}/reports/daily?from&to[&format=csv]` covers 1–92 IST days, contains no personal data, and labels crowd figures with the class of their source data (`OBSERVED`, or `SIMULATED` on demo temples — ADR-017). New permission `reports.read`: admins, managers, ops officers, viewers.
6. **Performance budgets in CI** are Playwright checks on the production build (compressed JS ≤ 300 KB, LCP ≤ 2.5 s, CLS ≤ 0.1 on home and search, both languages; measured ≈ 165 KB / ≤ 0.3 s / ≈ 0). Lighthouse CI was not added: it would duplicate these numbers with another heavy dependency.
7. **States:** route-level error boundaries (website, console), translated not-found pages, skeleton loading for temple pages (reduced-motion aware), and an offline banner on both apps (the website says what still works; the console says changes cannot be saved). No service worker yet: caching personal pages offline needs a separate design (R2 with the mobile app).

## ADR-034 — M8 staging, monitoring and security decisions (ACCEPTED, engineering-owned)
1. **Staging is the private review site** (ADR-021, `DEPLOY_REVIEW.md`): one free Oracle VM, continuous deployment after CI passes on `main`, nightly backups. No separate paid staging.
2. **Monitoring without paid services.** Background jobs write a heartbeat to Valkey after each successful run; server errors are counted per hour (kept 48 h). `GET /v1/admin/system` (new permission `platform.system.read`: platform admins, support agents) reports dependency checks with latency, job freshness (`OK`/`LATE` at twice the expected interval/`NEVER`), outbox backlog and failures, 5xx in 24 h, aggregate totals and the deployed version — shown on the console's *System status* page. External uptime and certificate checks run as a scheduled GitHub Actions workflow every 30 minutes; failures notify by GitHub's own email. Sentry/OpenTelemetry export (ADR-019) waits for paid hosting; logs stay structured JSON.
3. **Per-IP API rate limit** (Valkey fixed one-minute windows): 1,200 reads and 240 writes per minute by default, health checks exempt, `429 RATE_LIMITED` with `Retry-After` and `RateLimit-*` headers. Deliberately generous because devotees at one temple often share a single public IP; fails open if Valkey is down (sign-in keeps its own Postgres-backed limiter). Required in production.
4. **Security headers.** API: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`, `CSP default-src 'none'` (except Swagger in development). Website and console: Content Security Policy with `'unsafe-inline'` scripts accepted (Next.js inline bootstrap without per-request nonces; nonces would disable ISR) — recorded in `SECURITY_REVIEW.md`.
5. **Retention job:** expired sessions (with IP address and browser), expired sign-in codes and attempt counters older than a day are deleted hourly, matching the privacy notice.
6. **Demo access:** a CLI grants an email temple-admin rights on DEMO temples only (audited, idempotent); the review deploy runs it for the founder.
7. **Website fixes from the M8 audit:** demo temples are excluded from real temples' *Nearby* lists (and vice versa) and listed after real temples when browsing; Hindi state names; darshan type names follow the page language; About, Privacy and Terms pages in both languages with a contact address; the temple-list loading skeleton (ADR-033 §7) was removed because swapping it for content caused layout shift; scroll areas contain their positioned children so pages never scroll sideways on phones.

## ADR-035 — R2 temple photos and waitlist (ACCEPTED, engineering-owned)
1. **Temple photos** stay referenced from Wikimedia Commons (ADR-028): one freely licensed photo per real temple, author/licence/size read from the Commons API and checked by eye, credit and licence shown under the photo with a link to the file page. Photos are added through the normal content review workflow (a reviewed revision for temples already published). The website uses a custom image loader so the **browser** fetches Commons' own thumbnails at its standard widths (330/500/960/1280); our servers never fetch remote images.
2. **Waitlist for full slots.** A signed-in devotee joins the waitlist of a full slot (one open entry per person per slot, at most 3 open entries per person, at most 500 waiting per slot; joining a slot that has places and no queue is refused with `SLOT_HAS_PLACES`). The worker, right after releasing expired holds, offers freed places in joining order **as an ordinary hold** for the waiting devotee (30 minutes, `WAITLIST_OFFER_SECONDS`, never past 5 minutes before the slot) and emails a link (`/book?slot=…&hold=…`); confirming it is the normal booking flow. Consequences: capacity is still counted only in `slot_inventory` (ADR-015), daily limits and pauses apply unchanged, and a person who takes another hold for the same darshan type gives up the offer. A group that does not fit is skipped but keeps its place, so a smaller group behind it can use what is free. Offers stop 20 minutes before the slot starts; waiting entries then expire. Unused offers expire and pass on. The email address is looked up at send time (none is stored in the outbox), so deleted accounts are never emailed; account deletion closes open entries and the data export lists them. Database: `waitlist_entries` with checks that offers carry their hold and closed entries carry `closed_at`, and a partial unique index for open entries.

## ADR-036 — R2 mobile app foundations (ACCEPTED, engineering-owned)
1. **One Expo app** (`apps/mobile`, SDK 58, Expo Router, React Native 0.88, New Architecture) per ADR-005, in the pnpm monorepo with isolated installs. It reuses `@mds/contracts` (types), `@mds/api-client` (typed requests), `@mds/design-tokens` (colours, light/dark) and `@mds/i18n` (the website's English/Hindi catalogues; app-only strings under `app.`, Hindi required by tests). Date/time formatting moved into `@mds/i18n` so web and app share it.
2. **Sessions on the phone use a signed bearer token** (Better Auth `bearer` plugin, `requireSignature`): the token arrives in `set-auth-token` at sign-in, is kept in the platform keychain/keystore (`expo-secure-store`), and is sent as `Authorization: Bearer`. No cookies on mobile, so no ambient credential and no CSRF exposure; browsers keep cookie sessions unchanged. Unsigned or altered tokens are refused (integration test).
3. **Offline passes:** after booking (and whenever a booking is opened) the booking and its signed pass are saved on the phone (AsyncStorage) and removed a day after the gate closes, on cancellation and on sign-out. Offline, *My bookings* lists saved upcoming bookings and the QR opens without a network. The pass is the same PASETO token as the website (ADR-031) and holds no names.
4. **Store requirements built in:** account deletion inside the app (same API as the website), language choice, links to privacy and terms. Identifiers `com.mandirdarshanseva.app` / scheme `mandirdarshan` are reversible until the first store upload.
5. **Testing:** typecheck, lint, unit tests; `expo export` compiles the Android and iOS Hermes bundles; the web export runs the app's own screens in Playwright at phone size against the real API (web route-splitting is off so the web build behaves like the single native bundle). Device-only behaviour is checked on a phone before release. Builds use Expo's build service on a free account; store publishing needs founder approval (fees).

## ADR-037 — R2 offline-tolerant gate scanning in the app (ACCEPTED, engineering-owned)
1. **Staff scanner mode** in the mobile app for gate roles (`checkin.perform`: gate staff, operations officers, managers, administrators): camera QR scanning (`expo-camera`) and typed references. With a network the server decides every scan exactly as in the console (ADR-031): verify, then admit with an idempotency key.
2. **Offline pack:** `GET /v1/temples/{id}/check-ins/offline-pack?date=` (today or tomorrow IST only, audited) returns the public verification keys (active and retired, never revoked) and the day's bookings with status, people count, admitted count and gate window — **no names, no user ids**. The scanner saves it on the phone.
3. **Offline decisions:** the app verifies the PASETO v4.public signature with the downloaded keys (Ed25519 via `@noble/curves`; tested against the official vectors and against Node-signed passes), finds the booking in the pack and applies the same rules (cancelled, no-show, gate window, remaining places counting this phone's own queued admissions). Offline admissions are queued with their idempotency keys and sent automatically every 15 seconds or with *Send now*; the server re-checks each one, and anything it refuses is listed for staff.
4. **Accepted risk:** while offline, two phones (or a phone and the console) cannot see each other's admissions, so a pass could admit more people than it holds until they sync; the server never records more than `pax` (database CHECK) and shows the excess as refused. Offline mode is a fallback; staff are told when a check was made offline. A pack older than the day it covers is not used for another temple or date.

## ADR-038 — Free hosting without a card (ACCEPTED by the founder 2026-12-04; supersedes the hosting part of ADR-021 for now)
1. The founder has no card for Oracle Cloud. The review site moves to services whose free plans need no card: **Neon** (Postgres + PostGIS), **Upstash** (Redis-compatible cache), **Render** free web service for the API and its in-process worker (`render.yaml`, Singapore), **Vercel** Hobby for the website and console, **Brevo** for email. `DEPLOY_REVIEW.md` (Oracle) is kept for later. Steps: `DEPLOY_FREE.md`.
2. **Email over HTTPS:** free Render services cannot open SMTP ports, so `EMAIL_TRANSPORT=brevo` sends through Brevo's API (inline QR images become attachments). Allowed in production next to `smtp`.
3. **First-party cookies through a pass-through:** the website and console call the API at `/backend` on their own domain (Next.js rewrite to `API_PROXY_TARGET`), because `*.vercel.app` and `*.onrender.com` are different sites and browsers would treat the API's session cookie as third-party. Server-side rendering calls the API directly (`API_INTERNAL_URL`); the mobile app calls it directly with its bearer token. Trade-off: browser traffic reaches the API from Vercel's addresses, so per-IP limits are shared — acceptable for review; revisit with a custom domain before public launch.
4. **Optional site password** (`SITE_USERNAME`/`SITE_PASSWORD`, HTTP Basic over HTTPS) on website and console while the site is a private review, since Vercel's own password protection is paid.
5. **Fits the free limits:** heartbeat writes are spaced (`HEARTBEAT_MIN_MS=60000`) and the outbox polls every 5 s, to stay within the cache's monthly command allowance; the API sleeps when idle (about a minute to wake) and background jobs run only while awake. The start script migrates, starts the API, and loads the admin account and temples once per deployed commit. A dashboard-generated signing secret is turned into a stable Ed25519 seed with SHA-256.

## ADR-039 — Festival calendar 2026–2028 (ACCEPTED, engineering-owned; founder asked for it 2026-12-05)
1. **Data:** 29 major festivals × 2026, 2027, 2028 (87 dates) kept in code (`calendar/domain/festival-data.ts`), loaded idempotently into `festivals` + `festival_temples` by `db:seed:festivals` (run by the deploy start script). No scraping and no live lookup: dates were researched once and reviewed in code.
2. **Provenance on every date:** `date_basis` = `PANCHANG` (calculated, Drik Panchang for New Delhi, cross-checked with other published calendars), `ANNOUNCED` (temple/authority announcement, e.g. Ambubachi 2026) or `EXPECTED` (usual pattern, not yet announced — shown with a warning to confirm nearer the time); a source title + https URL and a checked date; a note that regional dates can differ by a day.
3. **Temple links** only where the festival is the temple's own big occasion (e.g. Vaikuntha Ekadashi → Tirumala, Rath Yatra → Puri), with a short note; only published temples appear.
4. Public, cached read API `GET /v1/catalog/festivals` (from/to/temple/locale). Website `/festivals` (year tabs, months, next festival), "Upcoming festivals" on the home page, "Festivals at this temple" on temple pages; app tab. Reloading the data is a code change + deploy (future: a console editor if temples want to add their own events).

## ADR-040 — Narad ji, a grounded pilgrimage assistant (ACCEPTED, engineering-owned; founder asked for it 2026-12-05)
1. **No language model.** Answers are composed only from verified temple content (timings for that weekday, rules, dress code, accessibility, facilities, gates, location, booking mode and official links), crowd data with its labels (current snapshot; weekday × hour historical pattern) and the festival calendar. Each section names its source and checked date. Unknown → says so ("I will not guess"). A model would cost money, send devotees' questions to a third party and could invent temple facts; it can be reconsidered later only as an *understanding* aid behind an ADR, never as the source of answers.
2. **Understanding:** keyword rules in English, Hindi (Devanagari) and Hinglish → intents (timings, crowd, best time, booking, dress, rules, accessibility, facilities, directions, about, festivals, my bookings); temple found by everyday names (Tirupati, Balaji, Banaras, बनारस…) or the page the person came from; "today/tomorrow/आज/कल" and years 2026–2028. Hindi question → Hindi answer. Just a temple's name → timings, crowd and booking.
3. **Honesty rules carried over:** simulated crowd data is called "SIMULATED DEMO data"; estimates show confidence; stale reports say so; `EXTERNAL_OFFICIAL` temples get only the official link; demo bookings are labelled not real.
4. **Built for elderly visitors:** large text by default with a three-step size control (remembered), big tap targets (≥48 px, quick-question buttons), answers read aloud (browser speech / `expo-speech`, slower rate), voice questions via the browser's speech recognition where available (the site's Permissions-Policy now allows the microphone for its own pages; the page says the browser's voice service is used); phones use the keyboard's microphone. Focus moves to each new answer; Narad ji is shown as a veena icon, not a picture of the sage.
5. `POST /v1/assistant/ask` is public, stateless (questions are not stored) and under the global write rate limit.

## ADR-041 — Tamil and push notifications complete R2 (ACCEPTED, engineering-owned; founder asked for both 2026-12-06)
1. **Tamil (`ta`)** is the third language, chosen by the founder. Website at `/ta/…` (English plain, Hindi `/hi`), language links show each language in its own script; the app's language picker; festivals (names, descriptions, notes), Narad ji (understands Tamil script with stem matching, since Tamil words change their endings, and answers in Tamil), darshan type names and temple texts (optional Tamil fields in the console, falling back to English). Emails stay English for all languages until a native-speaker-reviewed version exists. All Tamil copy is drafted by engineering and **must be reviewed by a native speaker before public release** (same rule as Hindi).
2. **Push notifications** use Expo's free push service (one HTTPS API for Android FCM and iOS APNs; no paid service). The phone asks permission only when the person turns notifications on in *Account*; the Expo token, platform and app language are stored in `push_devices` (deleted with the account, when the person turns them off or signs out, and when Expo reports the app uninstalled; listed — without tokens — in the data export). Sent for: booking confirmed, booking cancelled, a reminder within 24 hours of the darshan (once per booking; not for bookings made in the last 3 hours before the slot), and a waitlist offer. Text is short, in the phone's language, and demo bookings are marked. Tapping opens the booking (or the waitlist offer) in the app; only our own routes are accepted.
3. **Best effort:** pushes run beside the outbox email handlers and never throw, so a push outage can never cause an email to be resent or a booking to fail. `PUSH_TRANSPORT` = `expo` (default in production), `log`, `capture` (tests only, refused in production) or `off`; optional `EXPO_ACCESS_TOKEN` enables Expo's enhanced push security.
4. **Needs the founder's free accounts** before it can reach real phones: an Expo project id (committed to `app.json`), and for Android a Firebase project whose service-account key is uploaded to Expo (never to the repository or chat). iOS push needs the paid Apple Developer account and waits for founder approval. The web build of the app never shows the option.

## ADR-042 — Crowd intelligence v2: forecasts, vigilance alerts, counter devices (ACCEPTED, engineering-owned; founder asked for R3 with a "standard vigilance type system" 2026-12-06)
1. **Warning scale:** crowds use the four-colour scale of India's weather and disaster services — **Green** (normal), **Yellow** (busy: be aware), **Orange** (very busy: allow extra time), **Red** (extremely crowded: consider another time). Always shown with its words and a distinct shape, never by colour alone; colours are design tokens (`vig*`, `onVig*`) with tested contrast in all three themes. A zone's colour is the higher of its crowd level (Low/Moderate/High/Very high → Green/Yellow/Orange/Red) and its waiting time against the temple's thresholds (`alertWaitMinutes`, default 45/90/150 minutes; the demo temples use 25/40/55). Stale readings get no colour.
2. **Forecasts** stay in Python, off the request path (ADR-018): `python -m mds_intelligence.forecast.job` fits a recency-weighted weekday × hour baseline on ordinary days, a recent-level adjustment, festival factors (learned from past festival days and shrunk towards priors: the temple's own festival ×2.0, busy national ×1.5, other ×1.15) and an 80 % range from hourly residuals; it predicts the next 14 days hourly and writes `crowd_forecasts` plus one `crowd_model_runs` row per temple. Every run back-tests on the last 7 days (mean absolute error, share of hours inside the range, bias) — this is the model monitoring shown in the console and, as one sentence, to devotees. Temples with under 3 days of history get a SKIPPED run, no forecast. Forecasts are `FORECAST`, or `SIMULATED` when any input was simulated (database trigger). It runs hourly as a free GitHub Actions schedule using the secret `FORECAST_DATABASE_URL`; without the secret it does nothing. The API shows a forecast as stale after 6 hours, and the platform status page lists the forecaster as a job.
3. **Alerts** (`crowd_alerts`), evaluated by the worker: *crowd rising* (a zone at Orange/Red; escalates in place) and *crowd easing* (shown for an hour after it drops back; nothing when the readings just go stale — we never guess); *festival peak* for the next 7 days (the temple's own festival Red if it is a busy festival, else Orange; busy national festivals Yellow); *forecast peak* for Orange/Red hours in the next 3 days. Alerts are resolved, never deleted, audited, and acknowledged by staff. A database trigger makes every live alert of a temple with simulated data `SIMULATED`, and no other temple's. Public in `TempleStatusNow.alerts` (so the live stream carries them), and in the console.
4. **Push** for alerts at Orange/Red goes once to people with a confirmed booking at that temple on that day, in the phone's language (crowd → `crowd.alert_raised` outbox event → booking module handler, keeping the module boundary). At most one "crowd rising" push per temple in 2 hours, plus one more if it reaches Red; a forecast peak on an already announced festival day is not pushed again.
5. **Authorised live data:** temple admins create keys for counter devices (turnstiles, people counters, a counting app), optionally pinned to a gate; only the SHA-256 is stored and the key is shown once. `POST /v1/ingest/crowd` with `Authorization: Bearer mdsck_…` accepts 1–50 readings, at most 30 batches a minute per key, as `OBSERVED` data from the temple's `COUNTER_DEVICE` source, through the same snapshot pipeline as staff reports. Revocation is immediate. Key creation and revocation are audited; individual readings are the record themselves (each carries its source). No camera analytics or personal data (rule 4 of CLAUDE.md is unchanged).
6. **Recommendations v2 (`rec-rules-v2`):** a fresh forecast for the day is preferred over the weekday pattern; reasons are returned as codes the apps translate; a festival on that day is named. **Narad ji** answers "best time" from the forecast for the day asked about (with its measured error) and adds crowd warnings to crowd answers.

## ADR-043 — Production hardening: tenant isolation in the database, nonce CSP, error reporting, backups (ACCEPTED, engineering-owned; founder asked 2026-12-06)
1. **Row-level security (defence in depth for ADR-012).** Every table with a `temple_id` (26) has `ENABLE` + `FORCE ROW LEVEL SECURITY` and one policy, `tenant_scope`: rows are visible and writable only when `temple_id` equals the transaction setting `app.temple_id`, or when that setting is empty (public pages, devotees, platform staff, workers and migrations behave as before), or when the row has no temple. A global interceptor wraps every temple-scoped API request (one that passed the temple permission guard) in a transaction that sets `app.temple_id` and switches to the plain role `mds_tenant` (`SET LOCAL ROLE`), because superusers and managed-Postgres owners with `BYPASSRLS` would ignore policies. The `DRIZZLE` provider routes all queries of that request into its transaction (AsyncLocalStorage); nested transactions become savepoints; live-update signals wait until commit. The one deliberate exception is `mds_booking_ref_exists()` (the gate may learn that a pass belongs to another temple, nothing else). If the host refuses to create the role, the migration still succeeds and the system status page shows "Temple data isolation: inactive" — never a silent pretence. Verified: a query that forgets the temple filter sees only its temple; writing another temple's row is refused by PostgreSQL; all integration tests pass with it on.
2. **Content Security Policy with a fresh nonce per response** on the website and console (supersedes the `'unsafe-inline'` scripts of ADR-034 §4): `script-src 'self' 'nonce-…' 'strict-dynamic'`. Pages are rendered per request (`connection()` in the root layouts); temple data is still cached by `fetch` tags, so publishing still refreshes it. Inline *styles* remain allowed (React style attributes; they cannot run code).
3. **Error reporting with Sentry (free plan), off unless a DSN is set.** API and worker (`@sentry/node`): only 5xx responses, failed background jobs and outbox events that gave up; website and console (`@sentry/nextjs`): rendering errors and error-boundary errors. No personal data leaves: user identity, cookies, headers, bodies, query strings, breadcrumbs and extras are not collected and are stripped again before sending (unit-tested). No performance tracing (quota). Source maps upload only when `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` are set at build time. The mobile app is not instrumented yet (needs a development build with the native SDK).
4. **Backups (Neon free keeps only 6 hours):** nightly GitHub Actions job dumps production, encrypts it (AES-256, passphrase secret held by the founder), keeps it 30 days as an artifact, then restores it into a throwaway PostGIS of the same major version and checks row counts per table, migrations, PostGIS and core invariants. Steps in `BACKUP_RESTORE.md`.
5. **Forecast ranges are calibrated** (amends ADR-042 §2): the stretch needed for 80 % of hours to fall inside the range is learned on the week before last and checked on the last week (split-conformal style, ×1 to ×4); the run note states it. Demo temples went from 65 % to 87–94 % inside on unseen weeks.
6. **Saved family members** (`/v1/me/attendees`, `saved_attendees`): up to 12 people per account, name and age group only, names unique per account, audited without names, included in the data export and deleted with the account. Booking pages (website and app) fill a row with one tap and can save new names after a booking (opt-in checkbox, off by default).

## ADR-044 — Trip planner, "best time to visit" pages and Narad ji trips (ACCEPTED, engineering-owned; founder asked 2026-12-07)
1. **New read-only `planning` module** (`apps/api/src/modules/planning`) built on catalog, crowd, calendar and scheduling through their services (no table access). `GET /v1/trips/plan?temples=a,b&from=&to=&locale=` (1–5 temples, at most 14 days, `to` optional) and `GET /v1/catalog/temples/{slug}/best-time?locale=`. Public, cached briefly.
2. **Plan rules (pure, unit-tested):** visiting order = the shortest straight-line path (all orders tried, ≤ 120). Road distance ≈ straight line × 1.35 and time at 45 km/h — always shown as a rough estimate. A visit is budgeted 3 hours and a day 11 hours; a leg over 7 hours by road gets a travel day of its own with "a train or flight is usually better". A temple whose published timings exclude a weekday is moved to its next open day (warned). Calmer hours: the forecast for that date, else the usual pattern for that weekday, else **none** — always with the data class; temples without crowd data (all real temples today) get "no crowd data yet", never a guess. Festivals come from the calendar (the temple's own and busy national ones) and are warned. Booking: bookable slots for NATIVE/DEMO temples (calmer hours first, linking to the normal booking flow); EXTERNAL_OFFICIAL links to the official site; INFO_ONLY says no online booking.
3. **Best time to visit** uses only: published timings and tips, the weekday × hour pattern (calmest/busiest hours and per-weekday averages, within opening hours), the next days from the forecast, and the temple's festivals in the next 12 months. No weather or season claims we cannot source. Website page `/temples/{slug}/best-time-to-visit` in en/hi/ta with hreflang, canonical, FAQPage JSON-LD built from the same facts, and sitemap entries; demo temples are `noindex`. The app has the same screen.
4. **Narad ji** gets a TRIP intent (English, Hindi, Hinglish, Tamil), finds several temples in one question, reads dates ("10 to 14 March", "March 10-14", "28 dec to 2 jan", "10 से 14 मार्च", "for 4 days", "next week", a month) and answers with the plan day by day plus buttons (open the full plan, book a slot, official site). "Best time" answers add busy festival days, the temple's tip, the opening hours when there is no crowd data, and a link to the best-time page. Still rule-based and grounded (ADR-040); Narad ji does not complete bookings itself — sign-in, names and confirmation stay in the booking flow.
5. **Website i18n in the browser** (amends ADR-033): the server now sends the page language's website messages to the client (`clientMessages`), and client code translates with `@mds/i18n/runtime`, so no message catalogue ships in JavaScript. This kept the home page within the 300 KB JavaScript budget after the new strings.

## ADR-045 — "Continue with Google" sign-in (ACCEPTED, engineering-owned; founder asked 2026-12-08)
1. **Better Auth's Google provider**, beside email codes (which stay as the backup and the default). Scopes only `openid email profile`; `prompt=select_account`. We keep the name and email only: the profile photo is never stored, and Google's access, refresh and ID tokens are blanked by account hooks before they reach the database, so a database leak exposes no Google tokens.
2. **Hidden until configured.** The button appears only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are both set on the API (`GET /v1/sign-in/options`); one without the other fails start-up. No keys → the routes return 404 and Better Auth has no Google provider.
3. **Account linking by email.** Signing in with Google for an email that already has an account (from email codes) signs into that same account (`trustedProviders: ["google"]`; Google only returns verified emails). Different emails are never linked.
4. **Redirect address.** Production auth runs at `WEB_URL/backend` (ADR-038, first-party cookies), so Google's redirect URI is `<website>/backend/v1/auth/callback/google`. `AUTH_BASE_URL` can override it.
5. **App (Android/iOS): the phone's browser, then back to the app, PKCE-style.** The app makes a secret verifier and sends only its SHA-256 (`challenge`) to `GET /v1/sign-in/google/mobile`, which opens Google. After Google, `/v1/sign-in/google/mobile/finish` turns the browser session into a one-time code (2 minutes, stored hashed, single use), clears the browser cookie and returns to `mandirdarshan://auth?code=…`. The app swaps code + verifier at `POST /v1/sign-in/google/mobile/exchange` for its normal signed session token. A stolen code is useless without the verifier, which never leaves the app. No Google SDK and no Android/iOS client IDs are needed.
6. **Rate limits:** `/sign-in/social` and `/callback/*` share the sign-in limit. Google sign-up writes the same `user.signed_up` audit event as email sign-up.
7. **Alternatives rejected:** Google Identity Services one-tap (extra script and CSP, still needs the server flow), native Google Sign-In SDK in the app (needs per-platform client IDs and SHA-1 fingerprints for each build; more setup for the founder), storing Google tokens (we never call Google APIs).

## ADR-046 — Pilot readiness: temple permissions in the database, "For temples" requests, pilot kit (ACCEPTED, engineering-owned; founder agreed 2026-12-09)
1. **Written permission is a database record, and online booking depends on it.** `temple_authorisations` (scope BOOKING / CROWD_DATA / CONTENT, who signed, their role, signing date, optional end date, where the signed document is kept, who recorded it). The document itself stays outside the platform (no file storage, no personal documents). Records are never edited or deleted (trigger); a wrong record is revoked with a reason and a new one recorded. Same row-level security as other temple tables (ADR-043).
2. **NATIVE needs an active BOOKING permission**, enforced three ways: a trigger refuses `booking_mode = 'NATIVE'` without one (and refuses revoking the last one while NATIVE); every hold and confirmation re-checks `mds_temple_booking_authorised()`, so new bookings stop on their own when a permission's end date passes (IST); the API refuses NATIVE at temple creation (create information-only, record, then switch). Demo temples can never become real or the reverse (trigger).
3. **Switching:** `PUT /admin/temples/{id}/booking-mode` moves a real temple between INFO_ONLY and NATIVE (`platform.temples.authorise`, platform admins only). Switching off keeps existing bookings valid; new holds stop. EXTERNAL_OFFICIAL temples keep their official link and are not switched here (their content rule requires the official booking URL).
4. **"For temples" page** (website, en/hi/ta) with a request form → public `POST /temple-requests` (consent required, honeypot, at most 3 per email per day, global write limit). Only a temple official's contact details and the request are stored; platform admins are emailed via the outbox with addresses looked up at send time; no automatic reply is sent to the address typed in (the form must not be usable to send email to anyone). Console *Temple requests* (`platform.requests.manage`: platform admins and support agents) tracks NEW → CONTACTED → ONBOARDED / CLOSED with a staff note. The privacy notice says so.
5. **Pilot kit:** `docs/PILOT_GUIDE.md` (staff guide and checklist) and a one-page A4 handout (`docs/pilot-kit/`).

## ADR-047 — Paid darshan with Razorpay, test mode (ACCEPTED, engineering-owned; founder agreed 2026-12-10; implements the R4 part of ADR-022 in test mode)
1. **Razorpay Standard Checkout, test mode only.** Config accepts only `rzp_test_…` keys; live keys are refused until the founder approves live payments (KYC, legal review, temple as merchant of record). `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: all three or none. Without them paid darshan cannot be booked and the pages say so; nothing imitates a payment. No SDK: orders and refunds over Razorpay's REST API with Basic auth.
2. **Prices** on darshan types (`price_paise`, per person, ₹0–₹1,00,000). Paid darshan is allowed on **demo temples only** for now (API and database trigger). The demo Ganesh temple has a paid "Special Darshan" (₹100) for trying test payments.
3. **Flow:** hold (unchanged) → `POST /payments/orders` (one Razorpay order per hold; retries reuse it; amount = price × people from the server, never the browser; the hold is extended to 15 minutes while paying) → Checkout → `POST /payments/verify` checks HMAC-SHA256(**our** order id | payment id) with the key secret → the booking is made in the same transaction (row lock on the payment, so exactly once). `POST /bookings` for a paid hold answers `402 PAYMENT_REQUIRED`.
4. **Webhooks** (`POST /payments/webhook`, raw body, `X-Razorpay-Signature` = HMAC-SHA256 of the body with the webhook secret): `payment.captured`/`order.paid` complete the booking if the browser closed; `payment.failed` marks the order failed (a retry on the same order still completes); `refund.processed` marks refunds done. Unknown events are ignored.
5. **Refunds are automatic** through the outbox (retried, never lost): a cancelled paid booking (`booking.refund_due`, also on account deletion), a payment that arrives after the hold expired or the slot closed or the price changed (paid, no booking, `REFUND_PENDING` with the reason), and a duplicate second payment on the same order.
6. **App:** the API serves a small payment page (`GET /payments/app-checkout?order=`) that opens Checkout in the phone's browser; Razorpay posts the signed result to `POST /payments/app-callback` (exempt from the cross-site origin check because it uses no cookies and is verified by signature), which returns to `mandirdarshan://payment?status=paid&ref=…`. Knowing an order id only lets someone pay for it.
7. **Data:** `payments` (one row per order; row-level security like other temple tables) keeps amount, status, Razorpay order/payment/refund ids and dates; attendee names are kept only until the booking exists. Card/UPI/bank details never reach us. Bookings carry `amount_paise` (a trigger keeps it equal to the payment). Privacy notice updated.
8. **Website CSP** allows Razorpay's frames (`api.razorpay.com`, `checkout.razorpay.com`) and connections; the script itself is added by our nonced code under `'strict-dynamic'`.

## ADR-048 — Book darshan and ask Narad ji on WhatsApp (ACCEPTED, engineering-owned; founder asked for it 2026-12-13)
1. **Meta's official WhatsApp Cloud API**, no third-party provider (BSP) and no SDK: plain HTTPS to `graph.facebook.com/{version}/{phone-number-id}/messages` and `/media` with the founder's system-user token. Settings `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`: all four or none; without them the webhook answers 404 and nothing is sent. `WHATSAPP_GRAPH_VERSION` defaults to `v23.0`.
2. **Webhook** `GET/POST /v1/whatsapp/webhook`: GET answers Meta's verify-token check; POST takes the raw body and checks `X-Hub-Signature-256` (HMAC-SHA256 with the app secret) before reading anything. It answers 200 at once; message ids are recorded (`whatsapp_inbound`, kept 7 days) so Meta's repeated deliveries are handled once; messages from one number are handled in order. Messages for another phone number id are ignored.
3. **Conversation** is a small server-side state machine (`whatsapp_sessions`, forgotten after 24 hours of silence) using interactive list and reply-button messages — not WhatsApp Flows, which need an encrypted data endpoint and Meta approval of each Flow. Steps: temple (bookable real + demo temples, or type a name) → darshan type → day → time → number of people → names → confirm. It calls the same `BookingService.createHold`/`confirm` as the website, so capacity, authorisation (ADR-046), demo rules and audit all apply unchanged. The QR pass is sent as an image (same signed token as the pass page) with the reference and a link; demo bookings say so.
4. **Linking a number to an account**: the first time someone books or asks for bookings, they type their email and the 6-digit code from the website's own sign-in email (Better Auth email OTP, same attempt limits; at most 3 codes and 5 tries per chat). Only then is the number stored (`whatsapp_links`). A phone number alone never identifies an account.
5. **Paid darshan** is not paid inside the chat: the person gets a link to the website booking page, where Razorpay Checkout runs (ADR-047).
6. **Narad ji**: any message that is not a booking step goes to `NaradService.ask` (ADR-040), so answers stay grounded with sources and notices. Language follows the script the person writes in (Devanagari → Hindi, Tamil script → Tamil); typing ENGLISH / HINDI / TAMIL switches. Hindi and Tamil chat text awaits native-speaker review.
7. **Cost and policy**: replies inside the 24-hour customer-service window are free service messages; we send no templates, marketing or messages the person did not start, so this costs nothing unless that changes (which needs founder approval). Business verification and the phone number are the founder's.
8. **Privacy**: linked numbers are in the data export and removed when the account is deleted; the privacy notice says Meta processes WhatsApp messages. Message text is not stored, only the chat's current step.

## ADR-049 — Emergency mode for temples (ACCEPTED, engineering-owned; founder asked for it 2026-12-13)
1. **One switch** in the console's *Today* page (permission `bookings.pause`: ops officers, managers, admins), always behind a confirmation. Staff write the message; it is shown and sent exactly as written.
2. **Starting it**, in one transaction: a whole-temple booking pause whose reason is the message (so holds and confirmations stop through the existing pause checks), a `temple_emergencies` row, an audit entry and an outbox event. At most one active per temple (partial unique index; second start → 409). Existing bookings and passes are never cancelled. **Ending it** lifts that pause, records an optional closing message, audits, and sends a second event.
3. **Devotees see it first**: `GET /catalog/temples/{slug}/status` (and the live stream) carries `emergency {message, startedAt}`; the website shows it at the top of the temple page as an alert (words and an icon, not colour alone) instead of the plain pause line; the app shows it under the temple's name, refreshed every 30 seconds.
4. **Who is told**: everyone with a confirmed booking at the temple for today (IST), on start and on end — app notification (`EMERGENCY`, opens the temple), email in their language, and WhatsApp only for linked numbers that wrote to us in the last 23 hours (the free customer-service window; no paid templates, ADR-048). Delivery is best effort and never makes the outbox repeat messages; the counts reached at the start are stored and shown in the console.
5. **Not included**: gate scanning is unchanged (staff decide at the gate); no automatic red crowd alert (crowd alerts keep their provenance rules, ADR-042); emergency text in Telugu follows with the Telugu work.
6. Row-level security as every temple table (ADR-043). Migration `0018_emergency_mode`.

## ADR-050 — Telugu as the fourth language (ACCEPTED, engineering-owned; founder asked for it 2026-12-13)
1. Telugu (`te`) joins English, Hindi and Tamil everywhere devotees read: website at `/te/…` (language menu, hreflang, sitemap), mobile app language picker, Narad ji, WhatsApp chat, push notifications, emergency messages, festival calendar (names, descriptions, date and temple notes), state names, darshan type names (console fields) and temple texts (console editor section). Email bodies stay English for every language until reviewed copy exists, as for Hindi and Tamil.
2. **Text**: `packages/i18n/src/te.ts` covers every website and app message (tests check coverage and placeholders, as for Tamil). Drafted by the engineering team in our own words; a native Telugu speaker reviews it before public release. Product names stay in Latin script.
3. **Narad ji** understands Telugu: script detection (U+0C00–U+0C7F), keyword stems for every intent, Telugu month names, “ఈ రోజు/రేపు”, “ఈ నెల/వచ్చే నెల”, “నుంచి … వరకు” date ranges, and Telugu names for the main temples (Tirumala, Srisailam, Kanaka Durga, Yadadri …). Answers come from the same verified facts; only the wording changes.
4. **Fonts**: website self-hosts Noto Sans Telugu and Noto Serif Telugu (OFL-1.1, Fontsource; downloaded only for Telugu text by unicode range). The app uses the phone's own Telugu font (no new bundled fonts).
5. **Data**: migration `0019_telugu` adds nullable `*_te` columns (festivals, festival–temple notes, darshan types; fall back to English) and allows `te` as a user and push-device language. Stored crowd-alert festival names written before this have no Telugu name and fall back to English.

## Sources (checked 2026-11-28)
- Razorpay Standard Checkout integration steps (orders, signature) — https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ ; test mode without KYC — https://razorpay.com/docs/payments/quickstart.md
- Better Auth Google provider and account linking — https://better-auth.com/docs/authentication/google ; https://better-auth.com/docs/concepts/users-accounts
- Expo WebBrowser auth sessions — https://docs.expo.dev/versions/latest/sdk/webbrowser/
- Next.js blog & releases — https://nextjs.org/blog
- NestJS v11→v12 migration guide — https://docs.nestjs.com/migration-guide ; InfoQ on NestJS 12 — https://infoq.com/news/2026/10/nestjs-12-observability
- Expo SDK 58 changelog — https://expo.dev/changelog/sdk-58 ; React Native 0.88 — https://reactnative.dev/blog/2026/10/19/react-native-0.88
- Prisma 7 announcement — https://www.prisma.io/blog/announcing-prisma-orm-7-0-0 ; Drizzle v1 changes — https://orm.drizzle.team/docs/v0-v1-changes
- Valkey vs Redis licensing — https://redis.io/blog/what-is-valkey/ ; BullMQ Redis compatibility discussion — https://github.com/taskforcesh/bullmq/discussions/2484
- Better Auth phone-number plugin — https://better-auth.com/docs/plugins/phone-number
- Google Maps Platform India pricing — https://developers.google.com/maps/billing-and-pricing/india
- Razorpay UPI Collect deprecation — https://razorpay.com/docs/payments/payment-methods/upi/google-pay?preferred-country=IN
- TRAI DLT requirements (provider summary) — https://plivo.com/docs/messaging/concepts/dlt-registration-process
- DPDP Rules 2025 timeline — https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025
- WhatsApp Cloud API messages, interactive lists/buttons, media upload, webhooks and signature (checked 2026-12-13) — https://developers.facebook.com/docs/whatsapp/cloud-api ; pricing (service messages free in the customer-service window) — https://developers.facebook.com/docs/whatsapp/pricing

## ADR-052 — Gate to office alerts (ACCEPTED, engineering-owned; founder asked for it 2026-12-14)

_Numbering note (2026-12-15): first recorded as a second "ADR-050" by mistake; renumbered to ADR-052. The decision is unchanged._

**Context.** Staff at a gate see trouble first (a crowd surge, someone unwell, a lost child, a broken scanner) but the office team watching the console had no way to hear about it except a phone call.

**Decision.** A `staff_alerts` table in the operations module (temple-scoped, row-level security like every temple table). Anyone with `crowd.record` (gate staff, operations officers, managers, admins) raises an alert from the scanner with a kind (CROWD_SURGE, MEDICAL, SECURITY, LOST_PERSON, SCANNER_PROBLEM, OTHER), the selected gate and an optional note (≤ 300 characters); anyone with `crowd.record` marks it as dealt with. Open alerts ride on the operations dashboard (`staffAlerts`), which the Today page polls every 15 seconds and chimes on a new one. Raising the same kind at the same gate while one is open returns the open alert (no duplicates from repeated taps). Alerts drop off the screens after 12 hours. Raising and resolving are audited. Nothing leaves the console: SMS or WhatsApp to managers would cost money and needs founder approval first.

**Alternatives.** A separate staff app (rejected: the console already runs on the phone and installs to the home screen); WebSockets/server push (not needed at a 15-second poll for a handful of staff screens; can be added later via the existing live bus).


## ADR-051 — Simple crowd outlook for devotees (ACCEPTED, engineering-owned; founder asked for it 2026-12-14)

**Context.** The crowd tab showed a live panel, a 14-day forecast with four warning colours and model accuracy, and a weekday heatmap. Devotees found it too complex. The founder's redesign asks for one answer: how crowded is it now, how long is the wait, when is the best time, and what about the next seven days.

**Decision.**
1. One public read model, `GET /v1/catalog/temples/{slug}/crowd/outlook` (`CrowdOutlook` in `packages/contracts`), built by pure rules in `crowd/domain/outlook.ts` from data we already hold. No new tables and no new model.
2. Five levels: LOW, MODERATE, HIGH, VERY_HIGH, UNKNOWN. A wait in minutes maps to a level with the temple's own thresholds (the existing `alertWaitMinutes` yellow/orange/red values, set in the console). When a report carries both a level and a wait, the more crowded one wins, so a short queue never hides a long wait.
3. "Now" is chosen in this order: a fresh whole-temple report; else the most crowded fresh gate; else the expectation for this hour (labelled forecast, usual pattern or simulated, never as a report); else the last report marked as out of date; else UNKNOWN. Every value carries its source (OBSERVED, STAFF_REPORTED, ESTIMATED, FORECAST, HISTORICAL, SIMULATED, UNAVAILABLE), `asOf`, age and freshness. Simulated values are called simulated even when old.
4. Waits are ranges from the data itself (a report's range, the forecast's 80% range, or the usual pattern's median to 90th percentile), rounded to 5 minutes. Nothing is invented; with no data the wait is "Not known".
5. Today's hours: reports for hours already past, the fresh report for this hour, expectations for the rest, only within published opening hours. Seven days use the busiest expected open hour. Best time is the calmest one or two open hours left today, else tomorrow.
6. Bookings are never used as occupancy. Low crowd is not a promise of entry; the page says so.
7. Website and app share the same order: status, wait, advice, best time, hourly chart (reports and expectations drawn differently, with a "Now" line), seven days, booking or official link, then a collapsed "How we know this". The app caches the last outlook for offline use and shows when it was saved. Model accuracy figures are no longer shown to devotees (still in the console).
8. "Notify me when crowd is low" is deferred: not shown until it is built.

**Supersedes** the devotee-facing parts of ADR-042 (forecast panel and heatmap). The forecast job, alerts and console views are unchanged.

**Addendum (2026-12-14, phases 3–4).** The console keeps its own crowd tools; it only shows the devotee headline from the same read model (`GET /v1/temples/{id}/crowd/outlook`, `crowd.read`). Narad ji takes its whole-temple level from the outlook too, so every platform gives the same level for the same moment.

## ADR-053 — Machine-translated temple texts, marked until checked (ACCEPTED, engineering-owned; founder asked for it 2026-12-15)

**Context.** The website and app speak Hindi, Tamil and Telugu, but every temple's own texts (name, description, about, rules, dress code, accessibility, tips) were English only. Native-speaker review will take time.

**Decision.**
1. The 33 real temples get Hindi, Tamil and Telugu texts translated by Claude from the English (`apps/api/src/cli/temple-translations/`). The fictional demo temples stay English.
2. `TempleContentDocument.translationStatus` records, per language, `MACHINE` (not yet checked) or `REVIEWED` (checked by a native speaker). No entry means people wrote it. The public profile adds `textsMachineTranslated`.
3. Visitors see a machine translation with a note saying so and a link to the English page; screen readers get the right language. Search and lists use the page language; names in all four languages are searchable.
4. Translations are added by `db:seed:temples` through the normal content workflow (draft → submit → approve, audited). A language that already exists is never replaced, so text written or checked by people is safe. The console shows "Checked by a native speaker" for machine translations; ticking it removes the note.
5. Timings labels, gate names, facility notes and sources stay English for now.

**Consequences.** Facts are unchanged from the English, but wording may be awkward or wrong until reviewed; the note makes that visible. Native-speaker review is on the founder's list.

**Update (2026-12-15).** The founder confirmed native-speaker review of the Tamil and Telugu translations; they are now `REVIEWED`. Hindi is still `MACHINE`.

**Update (2026-12-15, labels).** `TempleTexts` gains optional `place` (address line, town, district), `timingLabels` (same order as `timings`) and `timingsNote`; the 33 real temples have them in Hindi, Tamil and Telugu. Temple summaries carry `textsLocale` and the translated town and district. Deity names are translated for display by a dictionary in `@mds/i18n` (`deityName`); filters keep the English name. Because the new labels have not been checked, a language that receives them goes back to `MACHINE` (Tamil and Telugu included) until a native speaker ticks it again in the console; the console keeps these fields when an editor saves the form (editing them there is not built yet). Real temples publish no gate names, so none are translated.

**Update (2026-12-15, review).** The founder confirmed native-speaker review of the Hindi, Tamil and Telugu translations including the labels; all three are `REVIEWED` (`REVIEWED_LOCALES` in the seed data).

## ADR-054 — "Notify me when crowd is low" (ACCEPTED, engineering-owned; founder asked for it 2026-12-15)

**Context.** The crowd redesign (ADR-051) asked for a low-crowd notification and allowed it to be deferred until push notifications worked; they now do (Expo + Firebase connected).

**Decision.**
1. `crowd_watches` (crowd module): one open request per devotee and temple (partial unique index), at most 5 open per account, closing by itself at the end of the day in India (IST). Row-level security like every temple table.
2. `GET/POST /v1/me/crowd-watches`, `DELETE /v1/me/crowd-watches/{slug}` (signed in). Turning one on requires a registered phone (`PUSH_NOT_ENABLED`, 409); the limit gives `CROWD_WATCH_LIMIT` (409).
3. The crowd sweep (every minute) checks temples with open requests: only when the outlook's level now is LOW **from a fresh reading** (observed, staff report, estimate or simulated demo) — never a forecast, the usual pattern or an old report. Requests are claimed with one UPDATE (no double sends across workers) and an outbox event (`crowd.low_for_watchers`) sends one push per phone in its language, saying where the reading came from, marked "[Demo]" for demo temples, and that entry is not guaranteed. Tapping opens the app's crowd screen.
4. The app shows the button on the crowd screen only where notifications work and the crowd is not already low; it turns on notifications for the phone if needed, and shows "we will notify you once today" with a Stop button. The website has no push, so no button.
5. Data export lists open requests; account deletion removes them; sent ones are deleted after a week.

## ADR-055 — Offline scanning in the console's gate mode (ACCEPTED, engineering-owned; founder asked for it 2026-12-15)

**Context.** The app scanner works offline (ADR-037); the console's scanner and gate mode (a browser at the gate) needed the network for every pass.

**Decision.**
1. The offline rules and PASETO v4 verification move from the app into a shared package, `@mds/pass-check`, used by the app and the console; the official test vectors stay with it.
2. The console downloads the day's offline pack (keys and bookings without names, ADR-037) when the scanner opens and whenever the browser comes back online, and keeps it in localStorage. When the browser is offline or a request fails for lack of network, the pass is checked against that list ("Checked offline"); admissions are queued with their idempotency keys and sent automatically when the network returns (and every 30 seconds), so a retry never admits twice. Refusals from the server after sync are listed until dismissed.
3. The server stays authoritative. Two offline devices could each admit the same person before syncing; the server then reports the second as already used, as in the app.

## ADR-056 — Keeping the free API awake (ACCEPTED, engineering-owned; founder reported slow first load 2026-12-15)

**Context.** The API runs on Render's free plan (ADR-038), which stops a web service after 15 minutes without traffic; the next request waits about a minute. The founder saw the app take long to load the first time. While the API sleeps, its background jobs (outbox emails and pushes, reminders, crowd sweep, low-crowd notifications) also stop.

**Decision.** A scheduled GitHub Actions workflow (`keep-awake.yml`, public repository, so free) pings `/v1/health/live` every 10 minutes. One always-on free service uses about 744 of Render's 750 free hours a month. GitHub may delay scheduled runs, so an occasional cold start can remain; the app says "the server can take up to a minute to start" when loading takes over 6 seconds. The lasting fix is a paid always-on instance (Render Starter, about US$7 a month), which needs founder approval.


## ADR-057 — Console redesign: own themes, collapsible menu, booking list (ACCEPTED, engineering-owned; founder asked for it 2026-12-15)

**Context.** The console is a working tool used for long shifts by non-technical staff. The founder asked for a professional SaaS-style refinement (Linear-like navigation, Stripe-like booking tables, Shopify-like dashboard) that keeps the warm charcoal identity and adds a warm ivory light theme, without changing APIs, permissions, tenant isolation or forecasting.

**Decision.**
1. **Console palettes on top of the shared tokens.** `apps/console/src/lib/console-theme.ts` defines a warm charcoal dark theme (default; background #151311, sidebar, cards, salmon #E5A595 accent) and a warm ivory light theme (terracotta #9C3D2D accent). They override only the neutral and accent colours; provenance, crowd-level and alert colours come from the shared tokens. The website and app are unaffected. A unit test checks WCAG contrast (text, muted text, accent text and status colours 4.5:1; focus ring 3:1) on every surface in both themes.
2. **Preferences in cookies.** Theme, collapsed menu and menu width are kept in first-party cookies (`mds-console-theme`, `mds-console-sidebar`, `mds-console-sidebar-w`) so the server renders the first paint correctly (no flash). They are display settings only, not personal data. (The menu width was previously in localStorage.)
3. **Shell.** The desktop menu can be folded to an icon rail (names stay available to screen readers and as tooltips) or resized; on phones and tablets it is a drawer over the page. Role-based menu and the page access guard (ADR-050's successor work in PR #71) are unchanged. A skip link leads to the page.
4. **Booking list.** The API still returns one day's bookings (at most 1000). Status, darshan and slot filters, reference search, sorting, 25-row pages, the details panel and the CSV export run in the browser (`lib/bookings-view.ts`, unit-tested). The export contains references and counts only, no names, and guards against spreadsheet formulas. The panel's activity lists only what the booking record holds (booked, entered count, cancelled/not attended); gate-entry times stay in the audit log.
5. **Honest figures.** Today shows crowd and waiting time only from the current reading with its data class and time, otherwise "No recent report". Its freshness pill says when figures were fetched and turns to "Could not refresh / Offline. Showing figures from …" instead of silently showing old numbers. The platform home shows counts the platform role may already see (active temples split into bookable, demonstration and information-only/official-link; new requests; content reviews; system status), each fetched only when the role allows it.

## ADR-058 — Failed messages on the status page; the API keeps itself awake and starts the forecast (ACCEPTED, engineering-owned; founder reported "Failed: 18" and a late forecast 2026-12-16)

**Context.** System status showed 18 failed outgoing messages with no way to see why, and the hourly crowd forecast as late. GitHub's scheduled workflows were the cause of the second: the hourly forecast ran only once or twice a day, and the keep-awake ping (ADR-056, every 10 minutes) ran once in 16 hours, so the free API still went to sleep.

**Decision.**
1. **Failed messages.** `GET /v1/admin/system` adds `outbox.failures`: failed messages grouped by kind with count, last failure and the latest error, with email addresses, phone numbers and long tokens masked. `POST /v1/admin/system/outbox/retry` (new permission `platform.system.manage`, platform admins only) puts failed messages of one kind, or all, back in the queue with a fresh set of retries, recorded in the platform audit log (`platform.outbox_retried`). The console's System status lists them with "Send again".
2. **Keep awake from inside.** In production the API requests its own public address every 10 minutes (`RENDER_EXTERNAL_URL`, set by Render, or `KEEP_AWAKE_URL`; `KEEP_AWAKE=false` turns it off). It cannot wake itself once asleep, but it stays up from its first request after a deploy. The GitHub ping stays as a backstop. One service uses about 744 of the 750 free hours a month (as ADR-056).
3. **Forecast trigger.** If `FORECAST_DISPATCH_TOKEN` (fine-grained GitHub token, this repository only, Actions read and write) is set on the API, the API starts the forecast workflow whenever the last stored run is over an hour old, at most once every 50 minutes. Without it nothing changes. Setting it is a founder step (free).

## ADR-059 — Smart Darshan Planner (2026-12-17, ACCEPTED)

Extend ADR-044 in the existing planning API. Requests without preferences keep the original route interface.
Default to 06:00–18:00 IST for personalised plans. Allow three hours per stop including approach and queues,
plus estimated travel and an optional 30 minutes between stops. Check opening hours at arrival. These are
planning allowances, never promises of time inside a temple or of admission.

Use the first compatible booking type and check available places for the group. Exclude paused sessions.
Booking rechecks availability. Prefer earlier times on request, otherwise rank by fresh forecast or usual
pattern, retaining provenance and demo labels. Fall back to published hours and explicitly distinguish
missing information from a window that cannot fit. Public links contain itinerary preferences without
traveller identities. Refresh recalculates the plan. No background tracking or automatic messages.

## ADR-060 — Narad ji trip conversations (2026-12-18, ACCEPTED)

Extend ADR-040 and ADR-059 using the existing rules and planner. Web and mobile retain the latest structured
plan in component memory. Each request supplies only the new question, locale and optional temple or trip.
Validate temple slugs against the published directory and validate edits before recalculating. No transcript
storage, new provider, background messages or paid dependency. Explicit planner links include dates, selected
temples, party size, pace and daily hours. Clear resets chat state. WhatsApp remains single-turn for planning.

Use the next occurrence for a named weekday and preserve a requested duration when shifting dates. The
planner defaults to one traveller until a count is given. Prefer rest breaks for family requests mentioning
parents and show the assumption. Keep slot availability separate from booking, retain demo and source
labels and leave official booking with the temple.

## ADR-061 — Opt-in Workers AI interpretation (2026-12-18, ACCEPTED)

Supersedes the no-model part of ADR-040 only. The founder requested Cloudflare on Workers Free.
GPT-OSS-20B proposes intents, trip preferences and a follow-up topic. The API validates against closed
schemas. It builds multilingual answers, links and plans from existing sources and prioritises explicit
preferences. Model prose, reasoning and URLs never reach the user. Phase 1 remains available independently.

Web and mobile require per-chat consent. WhatsApp and ordinary short lookups stay local. Only a screened
current question, locale and trip editing flag go to direct stateless inference. Pattern filtering cannot
identify all personal details. No transcripts are stored. Provider errors, invalid output, privacy signals
and exhausted limits fall back to local handling. A shared Valkey bucket expires after 48 hours and tracks
operational counts only. Six starts per minute, at most 100 per UTC day, one attempt and a 6.5-second
provider timeout limit exposure. Workers Free is the billing boundary. See DEPLOY_FREE.md.

## ADR-062 — Automatic assistance and verified conversational replies (2026-12-18, ACCEPTED)

The founder requested automatic AI for Narad ji 3.0. Supersede ADR-061's per-chat checkbox and
interpretation-only restriction. When the API advertises Workers AI, the website and mobile app
request it for eligible questions. A visible privacy setting switches to local answers on the device,
including after a conversation reset. Automatic URL prompts, WhatsApp, personal booking questions
and filtered requests remain local. The server continues to require an explicit client flag.

The model can draft an introduction and an arrival sentence using restricted wording and placeholders.
Accept only recognised grammar. Insert the actual answer, temple and arrival from the existing services.
Discard unsupported wording. Retain the existing budget, privacy screening, evidence labels and booking
links. Keep family preferences in the current trip only. When a personalised visit needs a date, ask
before displaying an itinerary. The pending state's internal anchor date is not a confirmed travel date.

## ADR-063 — Workers AI response reliability (2026-12-18, ACCEPTED)

Supersedes the 6.5-second timeout in ADR-061. Allow up to 12 seconds and 768 generated tokens
for reasoning and the final JSON in the same single attempt. Request a closed JSON schema derived
from the allowed topics and trip fields. Accept an object, a JSON string or a single fenced JSON
object only after the same strict validation. Never extract fragments from surrounding prose.
Keep Workers Free, daily and minute caps, cooldown, privacy screening and local fallback unchanged.

## ADR-064 — Narad ji 4.0 visit companion (2026-12-19, ACCEPTED)

Keep the plan in the client conversation. Resolve relative date shifts against the confirmed start
in India. Use the existing planner for schedule and festival warnings. For preparation and mobility
questions reuse the catalogue and its source labels. Nearby suggestions use catalogue coordinates
within 50 km of the selected temple or the first planned stop, never the device position. Exclude
planned stops. Distances are straight-line estimates. Do not modify the plan when browsing suggestions.

Keep checklist selections in memory. Spoken replies are opt-in using browser or platform speech
support, with no background microphone loop. No new provider or paid service. Show the percentage
of completed calls with accepted output, excluding blocked and local requests. This metric measures
validation, not factual correctness. Continue live multilingual evaluation separately.

## ADR-065 — Parallel browser checks (2026-12-19, ACCEPTED)

Keep the five existing required checks on pull requests and main. Run Playwright across five
standard Ubuntu runners with independent PostGIS and Valkey services. Derive the denominator
from the matrix size. Keep all projects, accessibility checks, retries and failure reports.
The required Playwright job runs even on a failed dependency and accepts only a successful
matrix. A failed group does not cancel the other groups.

Each runner builds from the checkout while installing Chromium. This trades additional free
public runner time for shorter elapsed time without sharing executable build outputs across jobs.
Keep full-history scanning, restricted permissions, migration tests and contract checks intact.
Reassess compute cost before moving to a private repository or larger runners.

**Build selection, 2026-12-19.** Use Playwright discovery to locate the Expo tests on each run.
Start the Expo server and export its app only where needed. Keep the unconditional full build
in the Node job. The flag changes server startup only, never test discovery or selection.
When adding new Expo specs, include them in the CI detection alongside mobile-app-r2.spec.ts.

**Group count, 2026-12-19.** Supersede the initial five-way split with seven groups.
The first group previously combined all six desktop festival and assistant tests with
the booking, gate and crowd journeys. Seven groups split these six cases evenly between
the first two runners and cap each group at 11 cases for the current 74-test suite.
The required status and the fail-closed matrix check are unchanged.

## ADR-066 — Smart Virtual Darshan Queue for demonstrations (2026-12-19, ACCEPTED)

Operate only at active DEMO temples. A public QR opens the temple panel. A signed-in visitor joins
for one group of 1–10. A random private token is valid only online for the called group for ten
minutes or until the end of the IST day. Calling follows join order. Never issue a booking, use a
real gate pass, change inventory, or offer paid priority. A temple-wide pause or emergency blocks
joining, calling and scanning. Visitors can still leave. The demo caps new groups at 1,000 per day.

The console refreshes every eight seconds. Visitor screens refresh every twelve seconds. Estimate
minutes from people ahead and demo throughput over the previous fifteen minutes. Show no estimate
without evidence. Suggest returning five minutes early. Device notifications require opt-in and
an open screen. No external push, SMS, email or AI inference is required. Narad ji opens with temple
facilities and a separate status link on the web. No QR credential enters the chat.

Keep this simulation isolated from physical access. Any real rollout needs a new decision covering
temple permission, safety, capacity, operations, consent and retention.

## ADR-067 — Booking-only demo queue (supersedes visitor and staff access in ADR-066)

The founder requires entry through My Bookings. Remove temple invitations and public queue panels.
Use the authenticated owner's confirmed, unadmitted DEMO booking on the IST visit date until the
open slot ends. The API derives the temple and party size. Lock and recheck eligibility before
calls and scans. A completed booking cannot join twice. Legacy unlinked tokens stay out of the line.
A separate permission-gated console page shows ordered token numbers, sizes and join times.
Keep FIFO, alerts, the Narad ji help link, simulated check-in and real admission separate.

## ADR-068 — Mobile Home and visit discovery

Use original bundled SVG artwork for the mobile header so discovery remains usable without a hero
download. Keep catalogue photos and their provenance rules intact. Use existing Heritage tokens,
Expo routing, language preferences and push language sync. No new provider or paid dependency.

Home links to the earliest confirmed, unexpired booking with remaining admissions. Refresh on
focus, pull-to-refresh and slot expiry. Do not copy the pass or expose queue controls here.
The existing booking detail remains responsible for eligibility and offline ticket handling.
Render six results at a time to limit initial crowd requests. Ignore out-of-order search responses.

## ADR-069 — Darshan Day on the existing mobile booking route

Present the day dashboard for confirmed visits with remaining admissions from midnight IST on the
slot date until the slot ends. The booking detail remains available outside that period. The device
clock changes the presentation only. Existing pass validity, admission and demo queue checks remain
authoritative. Show the entry pass and simulated queue token in separate panels.

Reuse saved passes for offline access. Explicit booking denial removes the saved entry. A transient
refresh failure may leave a previously saved pass available with an offline notice. Queue operations
require an online booking refresh. Only the temple slug and name go to Narad ji. Directions open the
existing map service on request using published coordinates when available. No background location,
new personal fields, paid providers or additional infrastructure.

## ADR-070 — Family review, enlarged passes and queue calls on mobile

Review reuses the active hold, its quoted amount and the in-memory attendee list. Only the final
action submits the booking or starts test checkout. Editing does not reserve more places or reset
the timer. The enlarged view uses the same signed pass and offline warnings as the booking screen.
Gate validation remains authoritative.

Keep the booking-only demo queue separate. Show waiting progress on the other visit panels. Bound
the called QR by the difference between the server deadline and snapshot time, measured from the
request start to avoid adding network latency. Discard the snapshot on backgrounding and refresh
on return. No new persistence, notifications provider, permissions or infrastructure.

## ADR-071 — Mobile temple discovery and planning

Save only explicitly selected public temple slugs in device storage. The list is shared on the
device, survives sign-out and does not sync to a user account. A second tap removes a favourite.
Read published summaries in the active language. For You gives equal weight to a shared city
and state, a shared deity and a linked festival in the next 90 days. Show the reasons and
date basis. Exclude demo temples from recommendations and from preference signals. Never
infer location, attendance or crowd levels. A saved entry can reappear when republished.

Use the existing planning API for travel preferences. Only the returned stops, dates, party,
pace and daily hours enter the in-memory Narad trip context when the user requests it.
The question remains editable before sending. No new paid services, API writes or permissions.

## ADR-072 — Narad ji on mobile

Use the existing catalogue and chat endpoints. Search in memory and rank saved slugs first.
Choosing a temple prepares questions locally. An explicit question sends the selected slug
with the normal conversation context. Display the itinerary's published stop names on the
device and keep them outside the assistant request. A new planner handoff or temple deep link
starts a fresh conversation. Ignore late replies belonging to a previous one.

Keep source attribution and verification dates visible, including citations without a link.
Only open HTTPS source links without embedded credentials. Surface assisted and fallback
status when supplied by the API. Local answers use the Seva API without Workers AI and still
need a network connection. Keep speech opt-in and reuse the existing device privacy preference.
No new provider, permission, background listener, transcript storage or paid service.

## ADR-073 — Mobile visit alerts

Show a signed-in agenda from existing bookings, waitlist offers and published festival links.
Match saved slugs on the phone. Never infer a reservation or availability from a reminder.
Keep dates and expiry times in IST. Festival dates retain the calendar's date basis.

Continue the local 24-hour and two-hour defaults. Offer a 30-minute lead, generic private copy
and an optional festival reminder. Group festivals by day, schedule at 18:00 IST the previous
evening and cap at ten festival dates within the 90-day feed. Do not ask for permission during
background refresh. Saving enabled settings can request permission, as can the explicit demo
queue action. The existing remote push subscription remains separate.

Serialise changes to the device schedule. Compare identifiers, content, route and timestamp.
Discard pre-cancellation booking snapshots and clear local reminders on account exit. Refresh on
app foreground, language and relevant data changes. Network failure cannot prove cancellation.
Delivery is best effort. No exact alarm privilege, additional provider, new server job or fee.

## ADR-074 — Mobile continuity and release preparation

Use the phone clock for greetings. Keep booking times in IST and leave admission to the gate.
Keep up to three recently opened public slugs in memory, clearable on Home and reset on session
changes. Show names only from the current catalogue. Reuse the existing saved-temple ranking.

Store only summaries for explicitly saved temples, per language, with their fetch time.
On failure show read-only summaries and retry. Coalesce simultaneous identical catalogue reads,
never writes. Use native image caching for Commons thumbnails. Keep attribution intact.

Offer one explicit, replaceable offline itinerary on this device. Show the shared-device warning
before saving and keep removal available without a network. The copy contains dates, public
names and cities, suggested arrival times and demo flags. It excludes tickets, availability,
crowd data, coordinates, party and accessibility preferences. Like favourites it survives sign-out.
No account sync, background tracking or server-side personal data was added. Existing signed
passes retain their separate revocation, account cleanup and offline rules.

Use the matching Expo SDK selection feedback module. Failure is non-blocking. Respect reduced
motion on the navigation stack and loading placeholders. Continue to use the free test APK workflow.

## ADR-075 — Family circle and group visit coordination

Use authenticated account routes in the booking module. One account may join one circle
of up to 12 accounts. This is separate from saved attendees, who never acquire access.
An organiser shares one random, single-use invite valid for 30 minutes. Store only its
digest. A new invitation, removal or transfer invalidates the previous invitation. Joining
requires explicit acceptance and a nickname. The recipient of a forwarded link can redeem
it first. Share it privately and review membership.

Members can propose dates and temples. The organiser publishes one current route. A new
route version clears replies and check-ins. Only confirmed participants inform the planner.
A request for extra rest from any confirmed participant selects relaxed pace. Narad receives
the planning context on explicit handoff. Names, updates, tickets and phone numbers are
excluded. The planner recalculates timings from current data. An RSVP cannot reserve a place.

A member may share a summary of one personally held eligible booking. Check ownership and
eligibility on the server and resolve an active demo queue via the existing service. Return
no pass, booking reference or gate credential to other members. The owner alone uses the
existing booking and admission flows. No new admission route, paid service or queue priority.

Safety updates are voluntary statements. Display the latest for 12 hours, with no GPS.
They can be cleared, replaced or removed by leaving. The last stored statement remains
exportable until cleared. A meeting point is an agreed label, not a verified facility.
A typed phone number stays in the screen and is passed only to the device dialler on request.
No emergency dispatch. Do not infer attendance or medical needs.

Use foreground refresh and existing native scheduling. Group reminders require explicit opt-in
and use generic text, one per shared start time. Refresh online to reconcile changes. Queue
alerts work on the open Visits screen. There is no new remote push or background tracking.

## ADR-076 — Expand the public directory without invented operational details

Phase 9A–9B extends ADR-028 and ADR-053. Accept a missing postal code for
INFO_ONLY at publication. If supplied it must be six digits. Booking modes retain
mandatory PINs. Use locality-level map coordinates with explicit approximate labels.
A public tourism source confirms identity and locality, never partnership or access.
Distinguish the geographic reference from the descriptive source. Machine summaries
stay marked until independently reviewed. Retain existing editorial content and skip
working drafts. Add missing facilities and schedules only with explicit references.
An alias is a discovery tag. Use a stable slug tie-breaker for every catalogue page.

## ADR-077 - Source visitor information separately (accepted)

Keep optional visitorGuide in the versioned temple document. Require source references for travel, festival, aarti and visitor advice. Keep regular hours separate from ritual times. Show gateways without promising proximity or connections. Link licensed images to their creator, licence and source file. Preserve missing states when evidence is inadequate. Apply one additive revision through the existing publication workflow and skip working drafts. Do not replace editorial translations or introduce a recurring import.

## ADR-078 - Directory visibility (accepted)

Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority.

Visibility is independent of publication and suspension. Migration 0026 uses an explicit list of expansion slugs. Fresh installs set the same flag at creation. Existing tenants keep their setting through content edits and repeated seeds. Only platform.temples.manage may toggle it. Require ACTIVE status and visibility together in public queries. Audit the change and enqueue website refresh in the same transaction. This controls discovery, not copies already downloaded.

## ADR-079 - Isolated administrator rehearsal (accepted)

A local UI model illustrates a fictional 12-person morning slot. It never calls booking, queue or gate services. The QR carries only a demo marker and sequential group number. The scan button simulates the result without opening a camera. Two visitors per minute per lane is an illustrative assumption, never a real crowd reading. Reports are local to the current session and labelled simulated. Reload or reset clears the exercise. No changes to permission, real pass validation or the written agreement requirement.

## ADR-080 - Internal partnership follow-ups (accepted)

Keep the existing platform.requests.manage permission. Each enquiry has at most one dated follow-up in Indian calendar time. Dates are day-level reminders inside the console. They do not create calendar events, notify anyone or change a temple tenant. Onboarded and closed requests have no reminders. Keep the latest 25 stage and scheduling updates in the existing platform record, without duplicating contact details or staff notes. Store the staff note as the current editable summary. Record each update in the same transaction as its audit entry. Lock the row and compare the supplied version to prevent lost updates.

## ADR-081 - Public temple enquiries (accepted)

Supersedes ADR-079 for public presentation. Keep the simulation off the public page. Explain staff capabilities and invite questions or a meeting through the existing consent-based form. The permission-gated Partnerships dashboard remains internal. No automatic scheduling, trial, or authorisation.

## ADR-082 - My Yatra (accepted)

Keep one explicitly saved public route per browser or mobile installation, visible on shared devices. Reuse the mobile route format, with optional validated temple slugs for new saves. Never store contact details, booking references or QR data in the route. Reuse the authenticated booking list for the next active visit. Calendar days use IST and do not imply attendance. The existing mobile offline pass fallback remains separate. No new service, database or HTTP contract.

## ADR-083 - My Yatra preparation (accepted)

Extend the local route snapshot from ADR-082 with optional planner times, flags and checked task IDs. Derive preparation from the saved route, never from personal data or guessed temple rules. Use IST to highlight the planned stop without inferring admission or live availability. Existing snapshots stay readable. Save a fresh plan to include the new timing details. Removing the route clears its checklist. No API or database changes.

## ADR-084 - Family and senior assistance (accepted)

Extend ADR-083 with optional local family and comfort preferences, planner group size and published access text. Neither mode records ages, health data or identities. Fall back to advice to ask the temple when guidance is missing. Replanning prefills stops, known group size and relaxed pace only. Dates require review. Booking and gate rules stay unchanged. Changing dates or party resets preparation, and replacing the temple sequence drops assistance preferences.

## ADR-085 - Journey-aware Narad Ji (accepted)

Use a shared read-only interpreter for the four saved-route prompts and selected equivalent phrases. Render replies in the existing chat with a device snapshot label and timestamp. Never append the saved route, access notes or checklist to the assistant request or activate a booking. Other questions retain the existing assistant flow. Use IST, identify demo stops and report missing accessibility data. Chat replies describe the snapshot at question time.

## ADR-086 - Personal pilgrimage passport (accepted)

A group admission cannot establish which individual visited. My Yatra therefore uses self-recorded stamps, one per public non-demo temple per IST date. They convey no verification, admission or priority. Only the slug and date persist in local browser or app storage, shared by users of that installation and lost on clearing data. Resolve names from the public directory at display time. No account sync, location, new API, migration or paid service.

## ADR-087 - Independent service monitoring and founder alerts (accepted)

Supplement ADR-034 and ADR-056. Monitor the deployed Vercel sites and Render API from scheduled GitHub Actions, independent of the application and its database. Keep the optional private domain check separate. A missing private domain never disables the public checks. Fail the keep-awake job on non-200. Use read-only Actions history for aggregate incident state and the existing Brevo free account only when explicitly configured. No new service, database or app credentials required. Schedules may be delayed and cannot detect their own suspension. See DEPLOY_FREE.md.

## ADR-088 - Offline gate handover and refusal review (accepted)

Extend ADR-037 and ADR-055 on the mobile and console scanners. The shift lead must pause parallel entry and designate one operator. Confirmation is session-local. It is not a distributed lock. Never rely on two disconnected devices agreeing about entry, cancellations or an emergency. When uncertain, stop entry. The server remains authoritative.

Start conservatively with a list younger than 30 minutes and at most ten people pending per temple per device. These pilot defaults apply in addition to the pass window. Recheck at save, preserve the original retry identity and keep unresolved responses in storage. Record a definitive refusal before removing the queue entry. Discard a reconciled snapshot and download a new one. Acknowledgement clears a local review item only and has no power to change the server's admission record. Older unscoped issues need manual review on the original device. No geolocation, new service or database change.

## ADR-089 - Bound simultaneous public directory work (accepted)

At high concurrency the original public card queries transferred entire published documents. Project only the requested translation with English fallback, localisation flag and media alongside the existing summary columns. Preserve current visibility predicates, ranking, distance, pagination and image choice. Identical public directory requests can share a pending promise within one API process, after request validation and rate limiting. No sharing for coordinate searches or authenticated operations. Cap the map at 128 entries and remove results on settlement including errors. No durable cache, new dependencies or schema changes. See LOAD_TESTING.md for the isolated measurements and limitations.

## ADR-090 - Shared device privacy and session boundaries (accepted)

Default API responses, including errors, to private, no-store. Existing deliberately public response headers still apply. Mask address display on account and header surfaces without mutating account data or exports. The scanner uses the shared checkin.perform permission map. Recheck the mobile session on foreground and scanner focus, discard a removed selection and require a new handover after leaving the scanner. A disconnected client cannot learn about a remote revocation until it reconnects.

Serialise local pass writes and mark each mobile session with an in-memory identity. Discard downloads crossing a session change. On sign-out clear downloaded lists and mobile personal passes while retaining pending admissions and unresolved refusals for reconciliation. The server still enforces permissions. This is best-effort local cleanup subject to device storage and connectivity. Staff must reconcile before sharing a scanner. Console tabs should be closed after sign-out.

The route and passport remain device-local across sign-out for guest use. Provide a separate explicit confirmation in My Yatra to remove those two records only. They cannot be recovered from the account. No new collection or provider.

## ADR-091 — Verify recovery access and backup freshness (accepted 2026-12-28)

Extend ADR-043. Encrypt the manifest and bind it to the encrypted dump. Keep explicit legacy recovery. Restore transactionally into a named empty database on a dedicated cluster. Restore tenant grants separately because the logical archive omits roles and privileges. Require forced tenant policies and test scoped access. Missing configuration fails the job. Check successful drill and artifact metadata every six hours with a 36-hour threshold. Actions outages require independent human review. No automatic failover or live data in developer drills.

## ADR-092 — Separate hosted boot from provisioning and bound temple transactions (accepted 2026-12-28)

Supersedes the automatic migration and content setup in the Render start path of ADR-038. Normal hosted boot validates production settings and reads migration timestamps, tenant role permissions and the forced policy count before listening. Deploy schema changes explicitly before dependent code. Never grant access or run seeds on a restart. Existing demo data remains available. Hosted demo commands require explicit staging. Environments require distinct credentials and databases.

For scoped work, set the role directly on the transaction connection. A separate membership probe in the transaction could exhaust the pool during concurrent first requests. Never continue with the owner role on failure. Keep lock and statement budgets transaction-local so background jobs and pooled connections do not inherit them. Report elapsed slow scope time without SQL or identities. Use narrower projections for booking lists. Keep the existing temple/date index based on local plan evidence.

## ADR-093 — Reuse public catalogue work while checking visibility (accepted 2026-12-28)

Extend ADR-089 to profile, nearby, facets and sitemap requests. Keys distinguish route, slug and language where applicable. Share only outstanding reads in the existing 128-key budget, remove failures on settlement and bypass coordinate searches. No response cache for authenticated, booking, admission or live operations.

Keep at most 64 parsed public documents per API process in least-recently-used order. Each profile query checks visibility and booking mode against PostgreSQL. Compare publication revision and row xmin in that same statement, omitting the JSON document only on a match. Never serve cached content on database failure. Clone before use. No dependency on delayed invalidation jobs, Redis or a new service. Existing website revalidation tags and time limits remain in place. State and deity filters share one database snapshot.

Pause only optional forecast refreshes in hidden tabs. Fallback status and crowd polling remain active. Avoid overlaps per feed, bound fetch duration, refresh on reconnection or tab return and cancel on cleanup. Leave the primary live stream unchanged.

## ADR-094 ? Recoverable outbox delivery and provider isolation (accepted 2026-12-28)

The writer remains in the business transaction. Replace the dispatcher's long batch transaction with an atomic SKIP LOCKED claim using available_at as the deadline. Reserve payload._delivery for the random ownership token and stable completed channel names. Remove metadata and declared sensitive fields at success. No DDL or new service. A worker renews every 30 seconds and an abandoned claim becomes eligible after two minutes. Completion, renewal, progress and failure updates compare ownership. A stale process cannot overwrite a newer claim. Preserve channel names when changing registrations.

Run up to three independent events per cycle concurrently. Prefer emergency notifications, then work waiting over a minute, then confirmations, cancellations and offers, then ordinary work. Exclude active claims and earlier due events on the same aggregate. Deferred retries may arrive out of order. The worker takes up to 12 events before checking shutdown and reporting heartbeat. Empty cycles back off from five to ten seconds on the review deployment. In-process writes trigger a coalesced 50 ms wake hint, with an extra check after 150 ms if the row was not visible yet. Never dispatch from the writer transaction. Polling remains authoritative, and subsecond polling settings keep their requested cadence. This trades up to five extra seconds of idle latency for fewer empty queries. Slow cycles log duration and count only.

Independent Brevo, Expo, WhatsApp and site refresh guards stop requests after repeated network or server failures, or a rate limit. Cooldowns use Retry-After when available, bounded between 30 seconds and one hour. One probe per process checks recovery. Keep existing AI fallback, OTP limits, payment safeguards and timeouts. Retry deferred individual pushes independently of successful email. Ambiguous push errors, partial device failures and emergency broadcasts remain best effort. No unverified success claims.

Delivery is at least once for retriable events. A crash between provider acceptance and checkpoint, a long network partition or running an older worker may still duplicate a send. Do not rely on notification receipt as admission authority. Avoid mixed worker versions during rollback. Check provider records and reconcile before manually replaying events.

## ADR-095 ? Keep optional crowd work off the first render (accepted 2026-12-29)

Stream the homepage crowd panel in its own Suspense boundary. Preserve observed-first ranking, provenance and freshness checks. Bound the optional work to four simultaneous requests with a shared five-second timeout. Directory cards do not prefetch whole temple pages.

Register mobile fonts for the selected language only. All faces stay bundled for offline changes. Telugu uses device fonts as before. A failed load falls back to system fonts and can retry. Keep navigation mounted while a language change is prepared. Share only unfinished public forecast reads by slug, skip background forecast timers and retain the existing timestamped offline copy. Use sets for saved-city and deity matching. No changes to ticket, gate or emergency flows.

## ADR-096 - Bound booking work during traffic spikes (accepted 2026-12-29)

Limit open POST requests separately for holds and confirmations before Redis and authentication. Keep the existing origin checks and IP limits. Each operation admits up to max(64, 12 times DB_POOL_MAX) open requests per process. After authentication and validation, allow up to floor((DB_POOL_MAX - 1) / 2) active transactions per operation, minimum one. Queue up to max(48, 12 times that concurrency) in arrival order for at most five seconds. With a five-connection pool this allows two holds and two confirmations concurrently. Other traffic and authentication still share the pool.

Allow two distinct pending actions per account per operation. Share concurrent identical requests by account, operation, key and validated request hash. Skip queued work if every caller has disconnected. Once started, retain the permit through transaction completion. PostgreSQL remains authoritative for inventory and durable idempotency. No distributed queue, guaranteed order across processes, reserved database connections or priority access. No change to cancellations, gate scans or payment webhooks.

Return 429 for excess account concurrency and 503 for saturated booking capacity with Retry-After in seconds. Clients should wait at least that long and reuse the same key and payload for the same action. Existing IP rate limits retain their own retry window.

## ADR-097 - Coordinate API and worker shutdown (accepted 2026-12-31)

Use the existing Nest signal hooks as the single owner of shutdown. Before listener and resource cleanup, reject new API requests including readiness probes with 503 and Retry-After, end crowd streams so clients can reconnect, and stop all registered background loops. Wait for active jobs, accepted HTTP responses and controller work, including transactions still running after a client disconnect. Cancel the initial housekeeping timeout as well as its recurring timer.

On a process signal, allow up to 25 seconds before a final non-zero exit if shutdown stalls. A host can terminate sooner. An interrupted transaction may already have committed. Reuse the same account, idempotency key and payload for a retry. Durable booking state and outbox claim recovery remain authoritative (ADR-094). This does not guarantee uninterrupted availability on one instance or exactly-once delivery by an external provider.

## ADR-098 - Let the staging database sleep between visits (accepted 2026-12-31)

On a single staging API with in-process jobs, coordinate the outbox, booking cleanup, schedule extension, crowd simulation and forecast fallback around one idle window. Production, unspecified stages and standalone workers keep their previous schedules. Render liveness stays independent of database readiness. The hourly retention job and external forecast workflow still run.

After three quiet minutes, the outbox loop checks a read-only operations snapshot. Do not pause with an authorisation, active native temple, emergency, hold, open waitlist, nearby confirmed visit, upcoming reminder, active demo queue, crowd watch or pending delivery. An error or concurrent activity keeps workers running. After a pause only local timers poll until traffic or an enqueue hint wakes workers, with a six-minute maintenance window each hour. A delayed or separate writer cannot signal this process, so disable this policy before adding replicas or external writers that need immediate delivery.

Keep real timestamps and existing stale-data handling. A long pause can show late worker heartbeats until a successful run. Log a warning for eight hours of continuous worker activity or a failed safety check. This is a local diagnostic, not an account quota reading. No paid integration, new credential, schema change or guarantee of monthly savings.
