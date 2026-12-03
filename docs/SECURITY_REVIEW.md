# Security review — OWASP ASVS 4.0.3 Level 2 (M8, 2026-12-03)

Scope: API (`apps/api`), website (`apps/web`), console (`apps/console`), review deployment (`deploy/review`). Method: walk through each ASVS chapter against the code and tests, fix gaps found, and record what remains. Evidence points to tests that run in CI on every change. This is an engineering self-review, not a penetration test; an independent test is recommended before public launch.

Legend: ✅ meets L2 · ⚠️ partly / accepted with reason · ⬜ not applicable in R1.

| ASVS chapter | Status | How it is met (evidence) | Remaining |
|---|---|---|---|
| V1 Architecture | ✅ | Modular monolith with enforced module boundaries (ESLint rules); threat model in SECURITY_DESIGN §1; all business rules in the API; ADRs 001–034. | — |
| V2 Authentication | ✅ | Passwordless email OTP (Better Auth): hashed codes, 5-minute expiry, single use, attempt limit, per-IP limits in Postgres (`identity.int-test`: lockout, 429). No passwords stored. | Phone OTP when DLT registration is possible (R2). |
| V3 Session management | ✅ | Server-side sessions in Postgres; `HttpOnly`, `SameSite=Lax`, `Secure` in production; sign-out deletes the session; account deletion deletes all sessions (`privacy.int-test`); expired sessions purged hourly (`system.int-test`). | — |
| V4 Access control | ✅ | Deny by default: global auth guard; temple and platform permission guards; structural test that every route is public, permission-guarded or self-scoped (`tenancy.int-test`); cross-tenant isolation tested on every temple route; owner-only booking reads return 404 to others. | — |
| V5 Validation, sanitisation, encoding | ✅ | Every request body/query validated with Zod contracts (unknown fields refused on writes); parameterised SQL only (Drizzle / `sql` template); React escapes output; 100 KB body limit. | — |
| V6 Stored cryptography | ✅ | Entry passes PASETO v4.public (Ed25519) with key ids, rotation and revocation, official test vectors; OTPs hashed; secrets generated on the server (`deploy.sh`) and never committed (secret scan in CI). | Key storage in a managed KMS when moving to paid hosting. |
| V7 Errors and logging | ✅ | RFC 9457 problem responses without stack traces; structured logs with request ids and secret redaction; audit log is append-only (database trigger); 5xx counted on the status page. | Central log search (with paid hosting). |
| V8 Data protection | ✅ | Minimal personal data (no ID numbers, payments or location); data export and deletion (DPDP); deleted rows provably anonymous (CHECK); attendee names not in audit rows; `Cache-Control: no-store` on personal responses; outbox redacts email after sending. | Legal review of retention (audit rows keep actor email). |
| V9 Communications | ✅ | HTTPS only via Caddy (Let's Encrypt, HSTS); internal traffic on a private Docker network. | — |
| V10 Malicious code | ✅ | Lockfile with frozen installs; `pnpm audit --prod`: 1 moderate finding in `esbuild` ≤ 0.24 reached only through `drizzle-kit` (build-time tool, dev server never run in production) — accepted. No dynamic code execution. | Renovate/Dependabot for update PRs. |
| V11 Business logic | ✅ | Capacity, idempotency and pass single-use enforced in the database as well as code (concurrency tests: 40 racers / 10 places, 20 simultaneous scans); per-user daily booking limit; **new in M8:** per-IP API limit (1,200 reads and 240 writes a minute — generous because many devotees share one temple Wi-Fi address), `429` with `Retry-After` (`system.int-test`). | — |
| V12 Files and resources | ⬜ | No file uploads in R1; images only from Wikimedia Commons (allow-listed). | Object storage design when uploads arrive. |
| V13 API | ✅ | REST with OpenAPI kept in sync (CI drift check); CORS limited to the two site origins with credentials; Origin check on every state-changing request (CSRF, tested); JSON only. | — |
| V14 Configuration | ✅ | Environment validated at start-up; production refuses to start without SMTP, a pass-signing key, sign-in limits and the API limit; Swagger UI off in production. **New in M8:** API responses send `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `CSP default-src 'none'`; website and console send a Content Security Policy (`frame-ancestors 'none'`, `object-src 'none'`, scripts only from the site, API as the only other origin) and `X-Frame-Options: DENY` (E2E checks the headers). | ⚠️ `script-src` allows `'unsafe-inline'` for Next.js's inline bootstrap; nonces would make every page dynamic and disable caching. Revisit with Next.js hashed-script support. |

## Fixed during this review
- Website pages could be framed (clickjacking) → `frame-ancestors 'none'` + `X-Frame-Options`.
- No Content Security Policy on the website or console → added.
- API responses had no defensive headers → added.
- No general request limit (only sign-in was limited) → per-IP limit in Valkey.
- Expired sessions (with IP address and browser) and sign-in codes were never removed → hourly retention job.
- Signed-out pages called an endpoint that answered 401 on every load (noise that hides real errors) → session check that answers 200; session reads are exempt from the sign-in limiter so visitors sharing one IP are never shown as signed out.

## Recommended before public launch
1. Independent penetration test.
2. Legal review of the privacy notice, terms and retention.
3. Managed secrets and off-site backups when moving to paid hosting.
