# High-Level Design (HLD) — v0.1

**Status:** Draft — awaiting founder approval
**Last updated:** 2026-11-28
**Depends on:** `ARCHITECTURE_DECISIONS.md` (ADR-001…025), `PRODUCT_REQUIREMENTS.md`

---

## 1. System context

```mermaid
flowchart LR
  Devotee([Devotee]) -->|browser| WEB[Public Website<br/>Next.js]
  Devotee -->|"app (R2)"| MOB[Mobile App<br/>Expo/RN]
  TStaff([Temple admin / ops / gate staff]) --> CON[Console<br/>Next.js + Scanner PWA]
  PAdmin([Platform admin / reviewer]) --> CON

  WEB --> API
  MOB --> API
  CON --> API

  subgraph Platform[Mandir Darshan Seva platform]
    API[Core API<br/>NestJS modular monolith]
    WRK[Job workers<br/>same codebase, BullMQ]
    INT[Intelligence worker<br/>Python / FastAPI]
    PG[("PostgreSQL + PostGIS")]
    VK[(Valkey)]
    OBJ[("Object storage<br/>images, exports")]
  end

  API --> PG
  API --> VK
  WRK --> PG
  WRK --> VK
  INT -->|read observations<br/>write forecasts| PG
  API --> OBJ

  WRK --> EMAIL[[Email provider]]
  WRK -.R1 after DLT.-> SMS[[SMS provider]]
  WRK -.R2.-> PUSH[[Expo Push]]
  WEB -.deep link.-> MAPS[[Google/Apple Maps]]
  WEB -.link out.-> OFFICIAL[[Official temple booking sites]]
  COUNTERS[["Authorised counters / partner feeds — R3"]] -.ingestion API.-> API
  API -.R4.-> PAY[[Payment gateway]]
```

**Trust boundaries:** public internet ↔ edge (CDN/WAF) ↔ application tier ↔ data tier. The intelligence worker has a read-only DB role plus write access only to its output tables.

## 2. Containers (deployables)

| Container | Tech | Responsibility | Scaling |
|---|---|---|---|
| `web` | Next.js 16 | Public pages (SSG/ISR), devotee booking UI, i18n | Stateless, CDN-fronted |
| `console` | Next.js 16 (client-heavy), PWA | Temple workspace, platform admin, scanner | Stateless |
| `api` | NestJS 12 (Node LTS) | All business logic, REST `/v1`, SSE, auth endpoints | Stateless, horizontal |
| `worker` | Same image as `api`, different entrypoint | BullMQ consumers: hold sweeper, notifications, aggregations, schedule materialisation | Horizontal by queue |
| `intelligence` | Python 3.12+, FastAPI, pandas, scikit-learn | Simulated-data generation (R1), forecasting/recommendation scoring (R3) | Scheduled batch |
| `postgres` | PostgreSQL + PostGIS | System of record | Managed, vertical + read replica later |
| `valkey` | Valkey 8 | Cache, rate limits, queues, pub/sub | Managed |
| object storage | S3-compatible | Images (resized variants), exports | Managed + CDN |

## 3. Backend module map (modular monolith)

```mermaid
flowchart TB
  subgraph api[apps/api — NestJS]
    IDN[identity<br/>Better Auth, sessions, OTP]
    TEN[tenancy<br/>temples, memberships, roles, policies]
    CAT[catalog<br/>temple profiles, search, geo, media]
    CNT[content<br/>drafts, review, provenance, translations]
    SCH[scheduling<br/>darshan types, templates, exceptions, slot materialisation]
    BKG[booking<br/>holds, bookings, attendees, cancellation, idempotency]
    TKT[ticketing<br/>QR tokens, validation, check-ins]
    CRD[crowd<br/>sources, observations, estimates, history, recommendations, SSE]
    OPS[operations<br/>announcements, pauses, capacity overrides, reports]
    NTF[notifications<br/>templates, channels, outbox]
    AUD[audit<br/>append-only log]
  end
  BKG --> SCH
  BKG --> TEN
  TKT --> BKG
  CRD --> SCH
  CRD -.reads.-> TKT
  OPS --> SCH
  OPS --> CNT
  CAT --> CNT
  BKG -- domain events --> NTF
  BKG -- domain events --> AUD
  OPS -- domain events --> AUD
  TKT -- CheckedIn event --> CRD
```

Rules:
- Each module owns its tables (prefix or schema) and exposes an application-service interface; cross-module reads go through those interfaces or read-only views.
- Side effects (email, audit, crowd recompute) are triggered by **domain events written to an outbox table in the same transaction**, then dispatched by the worker → no lost or phantom notifications.
- Layering inside each module: `controller (HTTP) → application service (use cases) → domain (entities, policies, state machines) → repository (Drizzle)`. Domain code has no framework imports.

## 4. Key flows

### 4.1 Hold → confirm booking (free darshan, R1)

```mermaid
sequenceDiagram
  participant U as Devotee (web)
  participant A as API
  participant DB as Postgres
  participant Q as Worker/Outbox
  U->>A: POST /v1/holds {slotId, pax} (Idempotency-Key)
  A->>DB: BEGIN; UPDATE slot_inventory SET held=held+pax WHERE fits RETURNING; INSERT booking_hold(expires_at); COMMIT
  A-->>U: 201 hold {holdId, expiresAt}
  U->>A: POST /v1/bookings {holdId, attendees[]} (Idempotency-Key)
  A->>DB: BEGIN; lock hold; validate; UPDATE slot_inventory SET held-=pax, booked+=pax; INSERT booking(CONFIRMED), attendees, outbox(BookingConfirmed); mark hold CONSUMED; COMMIT
  A-->>U: 201 booking {ref, passToken}
  Q->>DB: poll outbox
  Q->>Q: send email with QR, write audit, invalidate availability cache
```
If the hold expires first, the sweeper (or lazy check) returns `held` capacity and confirmation fails with `409 HOLD_EXPIRED`.

### 4.2 Gate check-in

```mermaid
sequenceDiagram
  participant S as Gate staff (scanner PWA)
  participant A as API
  participant DB as Postgres
  S->>A: POST /v1/temples/{tid}/check-ins {token, admitCount}
  A->>A: verify signature & kid, temple matches staff membership
  A->>DB: BEGIN; SELECT booking FOR UPDATE; check status/date/window; check admitted+admitCount<=pax; INSERT check_in; UPDATE booking.admitted; outbox(CheckedIn); COMMIT
  A-->>S: 200 {result: VALID, remaining} | 409 {result: ALREADY_USED ...}
```

### 4.3 Crowd information pipeline

```mermaid
flowchart LR
  M[Staff observation<br/>OBSERVED] --> OBS[(crowd_observations)]
  C["Check-ins / bookings<br/>system-derived"] --> EST
  SIM["Simulator<br/>SIMULATED only"] --> OBS
  OBS --> EST["Estimator (TS, R1)<br/>wait = queue / throughput"]
  EST --> SNAP[("crowd_snapshots<br/>with dataClass, confidence, asOf")]
  OBS --> AGG[Nightly aggregation] --> HIST[("crowd_hourly_stats<br/>HISTORICAL / SIMULATED")]
  HIST --> REC[Recommendation v1 rules]
  INT[Python forecasting R3] --> FC[("crowd_forecasts FORECAST")]
  SNAP --> SSE["SSE /live"] --> UI[Crowd panel + badge]
  HIST --> UI
  FC --> UI
  REC --> UI
```

## 5. Multi-tenancy
- Shared database, shared schema; every tenant-scoped row has `temple_id`.
- Tenant context derived from the authenticated membership, never from client input alone; repository methods require a `TempleScope` value object.
- Public read models (temple profile, availability) are tenant-agnostic but only expose published content.
- Per-temple configuration (`temple_settings`): booking mode, hold TTL, max group, booking window, cancellation cutoff, freshness threshold, crowd level thresholds, timezone (default Asia/Kolkata).

## 6. Caching strategy
| Data | Where | Invalidation |
|---|---|---|
| Temple profile pages | CDN + Next.js ISR | On content publish → API calls revalidate webhook (tag-based) |
| Availability per date | Valkey, 5–15 s TTL | On hold/confirm/cancel event; correctness never depends on cache (writes hit Postgres) |
| Crowd snapshot | Valkey latest + SSE | On new snapshot |
| Search | Postgres (trigram/GIN) | n/a |

## 7. Deployment (proposed, see ADR-021 / OD-05)

```mermaid
flowchart TB
  CDN[CDN + WAF] --> LB[Load balancer]
  LB --> WEBc[web x2]
  LB --> CONc["console x1-2"]
  LB --> APIc["api x2+"]
  APIc --> RDS[("Managed Postgres + PostGIS<br/>PITR backups")]
  APIc --> VAL[(Managed Valkey)]
  WRKc["worker x1+"] --> RDS
  WRKc --> VAL
  INTc["intelligence (scheduled)"] --> RDS
  APIc --> S3[("Object storage")]
  CI[GitHub Actions] -->|build, test, scan, push images| REG[("Container registry")] --> deploy
```
Environments: `local` (Docker Compose), `ci` (Testcontainers), `staging` (auto-deploy from `main`), `production` (manual approval — requires founder sign-off per project rules).

## 8. Cross-cutting concerns
- **Security:** see `SECURITY_DESIGN.md` (authn, RBAC, rate limiting, CSP, secrets, audit, DPDP).
- **Observability:** OpenTelemetry traces API→DB; request ID propagated to logs and Sentry; dashboards for booking throughput, hold expiry, check-in latency, observation freshness.
- **Time:** all timestamps stored UTC (`timestamptz`); slot definitions in temple-local time with explicit timezone; DST-free for India but code stays timezone-correct.
- **Resilience:** idempotency keys; outbox pattern; graceful degradation (crowd panel shows "temporarily unavailable" without blocking booking); SSE auto-reconnect.
- **Backups:** managed PITR, daily snapshot retention ≥ 7 days staging / 30 days production; restore drill before production launch.

## 9. Scalability path
| Trigger | Step |
|---|---|
| API CPU | Add instances (stateless) |
| Read load on DB | Read replica for catalog/search/history reads |
| Release-window bursts on one temple | Virtual waiting room (Valkey token gate) + per-user rate limits; same Postgres invariant |
| Observations volume (R3 sensors) | Monthly partitions, rollups, optional TimescaleDB evaluation |
| Catalogue > 10k temples / complex search | Dedicated search engine |
| Team/ownership growth | Extract a module (e.g., `crowd`) into a service — boundaries already in place |
