# Security & Privacy Design (v0.1)

**Status:** Draft baseline — expanded with threat model detail in Stage 5 and reviewed again in Stage 11.
**Last updated:** 2026-11-28
**Baseline standard:** OWASP ASVS 4.x Level 2 (web/API), OWASP MASVS (mobile, R2).

---

## 1. Assets & threats (initial)

| Asset | Threats | Primary controls |
|---|---|---|
| Slot capacity & bookings | Overbooking via races; bots hoarding slots; scalping/resale | DB invariants (LLD §3.2); per-user hold/booking limits; rate limits; attendee names on pass; non-transferability policy; virtual waiting room for bursts |
| QR passes | Forgery, replay, screenshot sharing | Ed25519 signatures; server-side state check; single admission per pax; window checks; scan logs |
| Devotee personal data | Leakage, over-collection | Data minimisation (no ID numbers); TLS; encryption at rest; least-privilege roles; DPDP processes |
| Temple admin actions | Account takeover, insider misuse | OTP + optional TOTP 2FA for console (mandatory for temple_admin & platform roles); audit log; role separation |
| Crowd information | Fabricated/false data → safety risk | Provenance model; authorised sources only; staff identity on observations; anomaly flags |
| Platform availability | DDoS at release windows | CDN/WAF, rate limits, autoscaling, waiting room |
| Secrets | Leakage in repo/CI | Secrets manager; no secrets in code; secret scanning in CI (gitleaks); short-lived CI credentials (OIDC) |

## 2. Authentication
- Better Auth; passwordless OTP (phone via DLT-registered SMS provider, email). OTP: 6 digits, 5-min expiry, max 5 attempts, resend throttling, per-IP/per-identifier rate limits, constant-time compare.
- Sessions: server-side session records; rotating session tokens; idle timeout (devotee 30 days rolling, console 12 h); revoke all sessions on role change/suspension.
- Console: TOTP 2FA required for `temple_admin`, `platform_admin`, `content_reviewer`; recommended for others.
- Mobile (R2): tokens in SecureStore/Keychain.

## 3. Authorisation
- Temple-scoped RBAC (ADR-012), deny by default, permission checks in guards **and** application services.
- Repository APIs require `TempleScope`; integration tests assert cross-tenant access fails for every console endpoint (generated test matrix).
- Platform admin cannot silently act as temple staff; any support access is explicit, time-boxed, and audited.

## 4. Application security controls
- Input validation with Zod on every endpoint; output encoding by React; strict CSP (nonce-based) on web & console; `X-Frame-Options: DENY` on console; HSTS.
- CSRF protection for cookie sessions; SameSite cookies.
- SSRF: no user-supplied URLs fetched server-side (official booking URLs are stored, not fetched).
- File uploads (media): type sniffing, size limits, image re-encoding, stored privately, served via CDN with signed/derived URLs.
- Dependency security: Renovate/Dependabot, `pnpm audit`, `pip-audit`, CodeQL, container image scanning; Next.js/NestJS advisories tracked.
- Logging: no OTPs, tokens or full phone numbers in logs (masking).

## 5. Privacy — DPDP Act 2023 & DPDP Rules 2025
DPDP Rules were notified on 13–14 Nov 2025 with phased commencement; most data-fiduciary obligations apply from **13 May 2027**. We design for them now so R4 pilot launch is compliant:
- Clear, itemised notice at sign-up (purpose, data, rights, grievance contact), in English and Hindi.
- Consent records (versioned notice, timestamp) stored; withdrawal as easy as giving.
- Data principal rights: access, correction, erasure (US-704), grievance redressal channel. **Built in M7:** access (`GET /me/export`, "Download my data"), correction (name on the account page) and erasure (`DELETE /me`, ADR-033 §4). Still to build: grievance channel and consent records.
- Purpose limitation & retention schedule (DATABASE_DESIGN §4); automated anonymisation jobs.
- Breach response runbook (detection → assessment → notification to Board and affected users within the timelines the Rules prescribe).
- Processor contracts with email/SMS/cloud vendors.
- Children: devotees under 18 are attendees, not account holders; no profiling of minors.
- **Explicitly out of scope:** Aadhaar or other government-ID verification, biometrics, face recognition, camera analytics — each would require legal review and a separate ADR.
- Legal review by a qualified professional before production launch (we are engineers, not lawyers).

**M8:** OWASP ASVS L2 self-review and fixes recorded in `SECURITY_REVIEW.md`; privacy notice, terms and about pages published on the website (EN/HI) with a contact address.

## 6. Crowd-safety considerations
- Emergency pause is fast (one action + confirmation) and never blocked by non-critical dependencies.
- Public crowd panels show staleness; when data is stale or the system is degraded, the UI says so instead of showing the last value as current.
- The platform never instructs devotees on crowd behaviour beyond the temple's own announcements.

## 7. Operational security
- Separate cloud accounts/projects for staging and production; least-privilege IAM; DB not publicly reachable.
- Encrypted backups; restore drills.
- Audit log append-only; admin access to production data requires break-glass procedure (logged).
- Incident response contacts & runbooks in `docs/runbooks/` (Stage 12).

## Access matrix test (Dec 2026)
`apps/api/src/modules/tenancy/access-matrix.int-test.ts` reads every `/v1/temples/{templeId}/…` route and its required permission from `apps/api/openapi.json` and checks that (1) an administrator of another temple gets 403 on all of them and (2) gate staff, viewers, content editors and operations officers get 403 exactly where `templeRoleAllows` says no. New endpoints are covered automatically. The console mirrors this with a page check (another temple, or a page outside the role, shows an explanation instead of the page); the API remains the enforcement point, with row-level security underneath (ADR-043).
