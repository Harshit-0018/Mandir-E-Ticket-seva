# Progress Log

**Last updated:** 2026-11-28

## Current state
- **Implementation:** M0 Foundation and M1 Identity, tenancy & audit complete. Temple content, schedules, booking, QR and crowd features start in M2–M6. Nothing is deployed.
- **Documentation:** foundation set approved 2026-11-28 (ADRs ACCEPTED, plus ADR-026 amendments).
- **Repository:** https://github.com/Harshit-0018/Mandir-E-Ticket-seva (public).
- **Next:** M2 — catalog & content (temples, profiles, search, review workflow, public temple pages).

## Log
### 2026-11-28 — M1 Identity, tenancy & audit
**Built**
- **API:** Better Auth email-OTP sign-in (hashed OTPs, attempt limit, IP-based rate limits), sessions in Postgres, sign-out; `GET/PATCH /v1/me`; global auth guard; temple- and platform-permission guards with `TempleScope`; temple onboarding (`/v1/admin/temples`); members, invitations (create/revoke/accept), role/status changes; append-only audit log with cursor paging (`/v1/temples/:id/audit`, `/v1/admin/audit`); transactional outbox + worker; invitation emails; `admin:bootstrap` CLI; origin check (CSRF); test mailbox.
- **Database (migrations 0001–0002):** users/sessions/accounts/verifications/rate_limits, temples, platform_roles, memberships, invitations, audit_log, outbox; triggers for append-only audit and "keep one active temple admin".
- **Contracts:** roles → permissions map, identity/tenancy/audit schemas. **Packages:** `@mds/i18n` (English catalogue), `@mds/ui-web` (accessible components).
- **Console:** sign-in (email → code), home with workspaces, temple switcher, members (invite, change role, suspend/reactivate, revoke), audit log, platform temples onboarding, platform audit log, invitation acceptance.

**Tests run (all passing locally)**
- Unit: contracts 10, design-tokens 56, api-client 1, i18n 3, api 15 → **85 passed**.
- Integration (real PostgreSQL + PostGIS + Redis-protocol cache): **35 passed** — OTP flow, hashed OTP storage, brute-force lockout, 429 rate limiting, CSRF origin rejection, sign-out, profile audit; onboarding, duplicate slug, non-admin forbidden; invitation accept/only-invited-email/one-time/revoke; role permissions; suspension removes access; last-admin protection; **cross-tenant isolation on every temple endpoint**; **every route guarded** (structural test); audit paging & append-only triggers; outbox rollback, exactly-once with concurrent dispatchers, retry/backoff/give-up, token redaction.
- E2E (Playwright + Chrome): **9 passed**, including the full M1 journey (platform onboarding → emailed invitation → accept → invite staff → last-admin guard → audit → sign-out) with axe WCAG 2.2 AA scans of every screen — zero violations.

**Decisions:** ADR-027 (M1 implementation decisions).

### 2026-11-28 — M0 Foundation
**Built**
- Monorepo: pnpm workspaces + Turborepo; strict TypeScript 6; ESLint (incl. module-boundary rules) + Prettier.
- `packages/contracts`: Zod schemas for provenance (`DataClass`, `provenanced()`, taint rule), RFC 9457 problem details + error codes, health, domain enums.
- `packages/design-tokens`: v0 colour/type/spacing/motion tokens → CSS variables (light/dark/high-contrast, reduced motion) + Tailwind v4 theme.
- `packages/api-client`: typed client generated from the API's OpenAPI document (openapi-typescript + openapi-fetch).
- `apps/api`: NestJS 12, zod-validated env config, Drizzle + postgres.js, Valkey/Redis client, `/v1/health/live` and `/v1/health/ready` (DB, PostGIS, cache), global Standard Schema validation, problem+json error filter, pino logs with request IDs and secret redaction, Swagger UI at `/v1/docs` (non-production), OpenAPI emission, first SQL migration (postgis, pg_trgm, unaccent, btree_gist, pgcrypto).
- `apps/web`, `apps/console`: Next.js 16 + Tailwind v4 + tokens, security headers (console: noindex, frame-deny, camera allowed for the future scanner), honest development-build home pages with a live API status indicator.
- `services/intelligence`: Python 3.12+/FastAPI skeleton (uv, ruff, pytest).
- `docker-compose.yml` (PostGIS 17-3.5, Valkey 8, Mailpit); GitHub Actions CI with 5 jobs: lint/typecheck/unit/build + OpenAPI drift check, integration, E2E + accessibility, Python, secret scan.

**Tests run (all passing, local workspace)**
- Unit: contracts 6, design-tokens 56 (incl. WCAG 2.2 AA contrast for every text token in 3 themes), api-client 1, api 6 → **69 passed**.
- Integration (real PostgreSQL 16 + PostGIS 3.4 + Redis-protocol cache): **7 passed** (migrations idempotent, health ready, request-id propagation, problem+json 404, no x-powered-by, readiness 503 when cache down).
- E2E (Playwright with Chrome, desktop + mobile): **8 passed**, including axe WCAG 2.2 AA scans with zero violations on web and console.
- Python: ruff clean, pytest **1 passed**. Lint, typecheck, format check and production builds clean for all workspaces. OpenAPI generation is deterministic.

**CI on GitHub (PR #1):** all 5 jobs passed on the first run — lint/typecheck/unit/build + OpenAPI drift, integration (PostGIS 17-3.5 + Valkey 8 containers), E2E + accessibility, Python, secret scan. Merged to `main`.

**Next:** M1 — identity (Better Auth email OTP), tenancy & roles, audit log, outbox.

### 2026-11-28 — Zero-cost constraint
- Founder asked to spend ₹0 in the initial stage. Checked current free tiers and added `COST_PLAN.md`. Updated ADR-021 and OD-05/OD-06. The software stack is unchanged (all open source). Hosting and email move to free tiers, and SMS OTP is deferred.

### 2026-11-28 — Stage 1–4 foundation drafts
**Done**
- Analysed all project sources: project brief, startup idea doc, business plan, competitor sheet (15 platforms), two footfall sheets (49 and 70 temples).
- Researched current stable versions and constraints (Next.js 16.x, NestJS 12, Expo SDK 58 / RN 0.88, Prisma 7 / Drizzle 0.45 & 1.0 RC, Valkey vs Redis licensing, Better Auth, Google Maps India pricing, TRAI DLT, DPDP Rules 2025 timeline) and market reality (TTD, Sabarimala, Guruvayur official systems).
- Wrote: PRODUCT_REQUIREMENTS, COMPETITIVE_LANDSCAPE, USER_STORIES, ARCHITECTURE_DECISIONS (25 ADRs, all PROPOSED), HLD, LLD (core algorithms), DATABASE_DESIGN, API_SPECIFICATION, SECURITY_DESIGN, DESIGN_SYSTEM (direction), IMPLEMENTATION_ROADMAP, OPEN_DECISIONS, CLAUDE.md.

**Tests:** n/a (no code).

**Next:** on approval → M0 Foundation (see IMPLEMENTATION_ROADMAP §3).

## Status board
| Milestone | Status | Tests |
|---|---|---|
| M0 Foundation | ✅ Done — merged (PR #1), CI green | 69 unit, 7 integration, 8 E2E, 1 Python — all passing |
| M1 Identity, tenancy, audit | ✅ Done (PR #2) | 85 unit, 35 integration, 9 E2E — all passing |
| M2 Catalog & content | ⬜ | — |
| M3 Scheduling | ⬜ | — |
| M4 Booking | ⬜ | — |
| M5 Ticketing | ⬜ | — |
| M6 Crowd v1 & ops | ⬜ | — |
| M7 Quality pass | ⬜ | — |
| M8 Staging release | ⬜ | — |
