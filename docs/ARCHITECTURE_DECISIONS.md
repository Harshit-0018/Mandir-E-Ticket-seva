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

## Sources (checked 2026-11-28)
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
