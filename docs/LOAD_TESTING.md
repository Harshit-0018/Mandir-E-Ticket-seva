# Phase 12C | Isolated directory performance

## Reproduce with Node 24 and Docker

From the repository root, install locked dependencies and build the API with its workspace dependencies. Use unused ports on a test workstation. These containers discard test data on stop. Never point these ports at a forwarded service.

```sh
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@mds/api
docker run --rm -d --name mds12c-db -p 127.0.0.1:55482:5432 -e POSTGRES_DB=mds_load -e POSTGRES_USER=mds -e POSTGRES_PASSWORD=mds --tmpfs /var/lib/postgresql/data postgis/postgis:17-3.5
docker run --rm -d --name mds12c-cache -p 127.0.0.1:56482:6379 valkey/valkey:8-alpine
# Wait for PostGIS to finish initialisation before seeding.
docker exec mds12c-db pg_isready -U mds -d mds_load
node apps/api/scripts/load.mjs seed
node apps/api/scripts/load.mjs
node apps/api/scripts/load.mjs sustain
node apps/api/scripts/load.mjs ceiling
docker stop mds12c-cache mds12c-db
```

No target argument is accepted. The driver starts its own local Nest API on a random loopback port with fixed local database and cache addresses. It rejects redirects. Email and push use capture mode. It runs without background jobs, CDN, TLS, external network delays, Next.js rendering or real device traffic. The default 10-connection pool and Valkey rate-limit middleware are active. All clients use one address so the child process alone uses a 100,000 reads/minute test budget. Production settings are unchanged. Heavy stages are manual only. CI checks the metric calculations.

## Interpretation

One simulated active browser schedules a read every two seconds, staggered over each interval. A quarter of reads each target page one, page two, text search and profile details. The mix spans four listing locales, eight terms and 36 profiles (33 public listings plus three demos). The baseline and change share an identical seeded database. A SHA-256 fingerprint of 144 fixture responses precedes each run. During load, validate status, JSON, profile slug or listing count, length and first slug.

Times are milliseconds from scheduled start through JSON parsing and result checks. This includes client scheduling delay. Requests time out at five seconds. Missed starts over two seconds late count as failures. A stage must have zero failures and p95 no more than 500 ms. Stop escalation on first failure. Results include a separate burst of 100 simultaneous identical page-one reads after a two-second pause. The burst is a contention test, not sustainable throughput.

The comparison uses 10 requests per browser per level. The sustained run uses 30. Compare within one machine and fixture. The injection client, Node process and Docker share CPU. Host scheduling and the repeated query mix affect results. No conclusions about live concurrency, daily unique users, booking throughput, gate throughput or festival readiness follow from this test alone.

## Measurements

Node 24.16.0 on Windows with local Linux Docker services. Baseline d17121058c31. The fixture fingerprint matched before and after. A preliminary seed-overlap run was discarded.

| Browsers | Offered reads/s | Baseline p95 | Optimised p95 | Optimised failures |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 25 | 37 | 41 | 0 |
| 100 | 50 | 37 | 39 | 0 |
| 200 | 100 | 39 | 39 | 0 |
| 400 | 200 | 121 | 46 | 0 |
| 800 | 400 | 5295 | 155 | 0 |

Baseline at 800 missed or failed 2,805 of 8,000 scheduled reads. The 100-request burst went from 615 to 170 ms p95. Low-load differences are small and not uniformly faster. The longer check had zero errors or missed starts at 400 (12,000 reads, p95 44, p99 73) and 800 (24,000 reads, p95 108, p99 189).

A second ramp passed 400 (59 ms), 800 (122 ms), 1,000 (202 ms) and 1,200 (448 ms aggregate p95, 529 ms profile p95). At 1,600 p95 reached 4,438 ms and 1,758 of 16,000 scheduled starts were missed by the driver. Those were not HTTP errors. The combined client and server on this machine could not keep pace. These short stages bracket degradation, not an exact maximum.

Before committing to any numeric service level, agree the actual temple traffic mix and validate on isolated matching infrastructure with representative data, background jobs, client network delay and a longer soak. Keep sign-in, OTP, admission and booking budgets separate.

## Phase 13G | Booking surge regression checks

Run the API Vitest tests matching booking-lane and booking-ingress. The first simulates 5,000 simultaneous attempts with two blocked workers and 48 waiting places. It expects 4,950 immediate overload responses, orderly completion of 50 admitted actions and independent confirmation progress. The second uses local HTTP to check rejection, Retry-After and recovery.

Run booking.int-test and system.int-test with the API integration configuration on disposable PostGIS and Redis only. The inventory race uses 40 accounts competing for ten places. Concurrent identical retries must produce just one hold. These tests establish invariants, not throughput or a live hosting limit.

## Phase 13H and 13I | Deployment interruption rehearsal

Use a disposable test database and cache only. From apps/api with the integration test environment configured, run `pnpm exec vitest run -c vitest.integration.config.ts booking.int-test -t drains`. Use the booking, payments, crowd, system and outbox integration suites for broader recovery checks.

1. Two local API instances share PostGIS and Valkey. A signed-in test account holds two places at a demo temple and opens a crowd stream.
2. A database row lock deliberately blocks confirmation. The test verifies a real waiting transaction before asking Nest to close the first instance.
3. Readiness and a new hold must return 503, the client gets retry guidance and the stream ends before the lock is released.
4. After the original confirmation commits, repeat it on the other instance with the same key. Expect the original reference, zero held places and exactly two booked places.

This exercises the application lifecycle through app.close(). It does not kill a hosted process. For a forced interruption, check booking state before submitting anything new. Check pending delivery claims after their lease expires. Review failed deliveries before retrying because the external provider may have accepted a previous attempt.
