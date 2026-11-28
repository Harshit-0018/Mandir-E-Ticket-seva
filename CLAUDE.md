# CLAUDE.md — Development Instructions for Mandir Darshan Seva

Read this before any work in this repository.

## Product in one paragraph
Mandir Darshan Seva is a smart pilgrimage platform: temple discovery and verified guidance, authorised darshan slot booking with QR passes, temple operations console, and honest crowd intelligence (wait estimates, historical patterns, less-crowded slot recommendations). Source of truth: `docs/PROJECT_BRIEF.md` (copied from the claude.ai Project's `Mandir_Darshan_Seva_PROJECT_BRIEF.md` at M0) and `docs/PRODUCT_REQUIREMENTS.md`.

## Non-negotiable product rules
1. Never present simulated, estimated or historical crowd data as live. Every crowd value carries `dataClass`, `asOf`, `source`, and `confidence` where applicable (ADR-017).
2. No fake booking confirmations, no fake payment flows, no claims of temple integration without a recorded authorisation.
3. `EXTERNAL_OFFICIAL` temples: link out only — no scraping, proxy booking or resale.
4. No government ID numbers, biometrics or camera analytics without an approved ADR and legal review.
5. No placeholder buttons in shipped UI; if a feature is not built, it is not shown.

## Architecture (see docs/ARCHITECTURE_DECISIONS.md once ACCEPTED)
- Monorepo: `apps/web` (Next.js public), `apps/console` (Next.js temple + platform admin + scanner PWA), `apps/api` (NestJS modular monolith + worker), `apps/mobile` (Expo, R2), `services/intelligence` (Python), `packages/*` (contracts, api-client, design-tokens, ui-web, i18n, config).
- PostgreSQL + PostGIS is the only source of truth. Valkey is cache/queue only.
- Business logic lives in `apps/api` only. Next.js apps do rendering and call the API; no business writes in server actions.
- Module boundaries in the API are enforced; modules talk through application services and outbox events, never by touching each other's tables.

## Coding standards
- TypeScript strict everywhere; no `any` without a comment explaining why.
- Request/response shapes come from `packages/contracts` (Zod). Do not duplicate types.
- Capacity, idempotency and provenance invariants must be enforced in the database as well as code.
- Every state-changing use case writes an audit event and, where relevant, an outbox event in the same transaction.
- Errors: RFC 9457 problem+json with codes from `packages/contracts`.
- All user-facing strings go through i18n catalogues; no hard-coded copy in components.
- Accessibility: semantic HTML, labelled controls, no colour-only meaning.

## Testing expectations
- Domain logic: unit tests (Vitest).
- Repositories, booking concurrency, constraints: integration tests against real PostgreSQL + PostGIS (CI service containers or local Docker Compose; never mocks — ADR-026).
- Critical journeys: Playwright E2E (web/console).
- A feature is "done" only when its tests pass in CI and it was verified in the running app. Report test commands run and results.

## Workflow
1. Read `docs/PROGRESS.md` and relevant docs before starting.
2. Plan briefly in `docs/PROGRESS.md` for non-trivial work.
3. Implement → test → fix → verify.
4. Update docs (`PROGRESS.md`, plus LLD/DB/API docs if contracts changed). Never mark planned work as implemented.
5. Do not silently change ACCEPTED ADRs — propose a superseding ADR.

## Requires founder approval (stop and ask)
Destructive data operations; production DB changes; production deploys/public release; app-store publishing; anything that spends money or activates paid services; external communications; sensitive personal data or biometrics; connecting to real temple systems; major architecture/technology changes; force-pushes or destructive changes to shared branches.

## Commands
- Setup: `pnpm install` · `docker compose up -d` · `pnpm build` · `pnpm db:migrate`
- Checks: `pnpm lint` · `pnpm typecheck` · `pnpm format:check` · `pnpm test` · `pnpm test:integration` (needs `DATABASE_URL`, `REDIS_URL`) · `pnpm e2e` (needs build + services; `PW_CHANNEL=chrome` to use local Chrome)
- After changing API routes or contracts: `pnpm openapi:generate` and commit `apps/api/openapi.json` + `packages/api-client/src/generated` (CI fails on drift).
- New migration: edit Drizzle schema in the owning module, `pnpm --filter @mds/api db:generate`, then **review and hand-edit the SQL** (PostGIS, constraints, triggers).
- Python service: `cd services/intelligence && uv sync && uv run ruff check . && uv run pytest`

## Environment notes for Claude's cloud workspace
No Docker daemon is available there. Install PostgreSQL 16 + PostGIS (`apt-get install postgresql-16-postgis-3`) and use `redis-server` as the Valkey stand-in; Playwright runs with `PW_CHANNEL=chrome`.
