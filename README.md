# Mandir Darshan Seva

Smart pilgrimage platform: temple discovery with verified guidance, authorised darshan booking with QR passes, a temple operations console, and honest crowd intelligence.

> **Status:** Milestone M0 (foundation) is complete. Product features arrive milestone by milestone; see [`docs/PROGRESS.md`](docs/PROGRESS.md) and [`docs/IMPLEMENTATION_ROADMAP.md`](docs/IMPLEMENTATION_ROADMAP.md).

## Repository layout

| Path | What it is |
|---|---|
| `apps/api` | NestJS 12 modular-monolith API (REST `/v1`, OpenAPI) |
| `apps/web` | Public devotee website (Next.js 16) |
| `apps/console` | Temple console + platform admin + scanner PWA (Next.js 16) |
| `services/intelligence` | Python/FastAPI batch worker (simulator in R1, forecasting in R3) |
| `packages/contracts` | Shared Zod schemas, enums, error codes |
| `packages/api-client` | Typed API client generated from OpenAPI |
| `packages/design-tokens` | Colour/type/spacing tokens → CSS variables + Tailwind theme |
| `e2e` | Playwright end-to-end and accessibility tests |
| `docs` | Product, architecture and progress documentation |

## Prerequisites
- Node.js 24 LTS (≥ 22 works) and pnpm 10 (`corepack enable`)
- Docker Desktop (for PostgreSQL + PostGIS, Valkey, Mailpit)
- Python 3.12+ and [uv](https://docs.astral.sh/uv/) (only for `services/intelligence`)

## Getting started

```bash
pnpm install
docker compose up -d                      # PostGIS on 5432, Valkey on 6379, Mailpit UI on 8025
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/console/.env.example apps/console/.env.local
pnpm build                                # builds shared packages and apps
pnpm db:migrate                           # applies SQL migrations
```

Run the apps (three terminals, or use `pnpm dev` after the first build):

```bash
pnpm --filter @mds/api dev:build          # compiles the API in watch mode
pnpm --filter @mds/api dev                # runs the API on http://localhost:4000 (docs: /v1/docs)
pnpm --filter @mds/web dev                # website on http://localhost:3000
pnpm --filter @mds/console dev            # console on http://localhost:3001
```

## Quality checks

```bash
pnpm lint && pnpm typecheck && pnpm format:check
pnpm test                                 # unit tests
DATABASE_URL=postgres://mds:mds@localhost:5432/mds_test pnpm test:integration
pnpm e2e                                  # needs `pnpm build` and the services running
pnpm openapi:generate                     # regenerate OpenAPI spec + typed client after API changes
(cd services/intelligence && uv sync && uv run pytest)
```

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull request.

## Key documents
[Product requirements](docs/PRODUCT_REQUIREMENTS.md) · [Architecture decisions](docs/ARCHITECTURE_DECISIONS.md) · [HLD](docs/HLD.md) · [LLD](docs/LLD.md) · [Database](docs/DATABASE_DESIGN.md) · [API](docs/API_SPECIFICATION.md) · [Security](docs/SECURITY_DESIGN.md) · [Cost plan](docs/COST_PLAN.md)
