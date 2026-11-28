# Progress Log

**Last updated:** 2026-11-28

## Current state
- **Implementation:** M0 Foundation complete and tested locally. There are no product features yet (temples, booking and the rest start in M1–M6). Nothing is deployed.
- **Documentation:** foundation set approved 2026-11-28 (ADRs ACCEPTED, plus ADR-026 amendments).
- **Waiting on:** GitHub access for Claude, to push M0 to `Harshit-0018/Mandir-E-Ticket-seva` and run CI on GitHub for the first time.

## Log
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

**Not yet verified:** CI on GitHub itself (needs repo access); Docker Compose (no Docker daemon in Claude's workspace; services were installed natively instead).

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
| M0 Foundation | ✅ Done locally; push pending GitHub access | 69 unit, 7 integration, 8 E2E, 1 Python — all passing |
| M1 Identity, tenancy, audit | ⬜ | — |
| M2 Catalog & content | ⬜ | — |
| M3 Scheduling | ⬜ | — |
| M4 Booking | ⬜ | — |
| M5 Ticketing | ⬜ | — |
| M6 Crowd v1 & ops | ⬜ | — |
| M7 Quality pass | ⬜ | — |
| M8 Staging release | ⬜ | — |
