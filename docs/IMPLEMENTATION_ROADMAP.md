# Implementation Roadmap (v0.1)

**Status:** Proposed — awaiting founder approval
**Last updated:** 2026-11-28
**Principle:** prove one complete, reliable journey (web, `DEMO` temples) before widening. Each milestone ends with working, tested, deployed software — not mock screens.

---

## 1. Engineering stages (from project brief) and where we are

| # | Stage | Status |
|---|---|---|
| 1 | Understand product & research | ✅ Draft complete (this doc set) |
| 2 | Finalise requirements & journeys | 🟡 Drafted — `PRODUCT_REQUIREMENTS.md`, `USER_STORIES.md` await approval |
| 3 | Research & compare technology | 🟡 Drafted — `ARCHITECTURE_DECISIONS.md` awaits approval |
| 4 | System architecture & HLD | 🟡 Drafted — `HLD.md` |
| 5 | Detailed LLD | 🟡 Core algorithms drafted; remaining sections per module (LLD §9) |
| 6 | Database design & API contracts | 🟡 Strategy + inventory drafted |
| 7 | UI/UX design system | ⬜ Direction only |
| 8 | Dev environment & repository | ⬜ Blocked on approval |
| 9–12 | Build, test, harden, deploy | ⬜ |

Stages 5–7 complete *per milestone* just ahead of implementation (design one module deeply, then build it) rather than designing everything up-front.

## 2. Release plan

| Release | Theme | Key outcome | Gate to start |
|---|---|---|---|
| **R1** | Pilot-ready web platform | Website + console + API + crowd v1 on DEMO temples and verified INFO_ONLY/EXTERNAL temples; staging deployed | Founder approves foundation docs |
| **R2** | Mobile & reach | Expo app (Android + iOS) with devotee flows, staff scanner mode, push, offline tickets & offline-tolerant scanning, waitlist, +1 regional language | R1 API stable (v1 contract frozen for used endpoints) |
| **R3** | Crowd intelligence v2 | Python forecasting, festival/peak forecasting, authorised counter ingestion API, zone heatmaps, alerts, recommendation v2, model monitoring | ≥ 8 weeks of real or high-fidelity data from a pilot or partner |
| **R4** | Real pilot & payments | First `NATIVE` temple pilot (authorisation recorded), Razorpay paid darshan/refunds if authorised, DPDP compliance complete, RLS, production launch | Signed temple authorisation; legal review; founder approval for production |
| **R5+** | Ecosystem | Multi-temple itineraries, nearby services, grounded multilingual assistant, partner API, donations/prasad via authorised providers | Product validation from R4 |

Rationale for ordering:
- **Web before mobile:** fastest path to a full end-to-end system; API contracts harden before a second client depends on them; mobile reuses everything.
- **Crowd v1 (rules) before ML:** ML without real data would be theatre; v1 already exercises the provenance pipeline and UX.
- **Payments late:** legally and operationally heavy; free booking proves the core reliability first and avoids fake payment flows.

## 3. Release 1 milestones (build order)

| M | Milestone | Scope | Exit criteria (verified) |
|---|---|---|---|
| **M0** | Foundation | Monorepo, TS configs, lint/format, boundary rules; Docker Compose (PostGIS, Valkey, Mailpit); NestJS skeleton with health, config validation, logging, OTel, Sentry; contracts & api-client packages; OpenAPI generation; Next.js web & console shells with design tokens v0; Python service skeleton; GitHub Actions (lint, typecheck, unit, integration with Testcontainers, build); CLAUDE.md & docs in repo | `pnpm dev` starts everything; CI green; ADRs ACCEPTED |
| **M1** | Identity, tenancy, audit | Better Auth (email OTP; phone OTP behind provider interface with dev sink); users/me; memberships & roles; guards & policy service; platform-admin bootstrap CLI; audit log; outbox + dispatcher; console login & temple switcher | Cross-tenant authorisation test matrix passes; OTP rate limits tested |
| **M2** | Catalog & content | Temples, translations, sources, gates/zones/facilities, media upload & variants, content revision & review workflow, trigram + geo search; **web:** home, search, temple profile (ISR), nearby; **console:** content editor, platform review queue, temple onboarding | Temple page Lighthouse ≥ 90 mobile; review workflow E2E; provenance footer rendered |
| **M3** | Scheduling | Darshan types, weekly templates, exceptions, materialisation job, public availability endpoint; console schedule UI | Materialisation idempotency tests; overlap constraint tests |
| **M4** | Booking | Holds, confirm, cancel, limits, idempotency, sweeper + lazy expiry, booking emails; **web:** slot picker, hold countdown, attendees, confirmation, my bookings | Concurrency test (N parallel holds never exceed capacity); k6 200 req/s on one slot with zero overbooking; E2E booking journey |
| **M5** | Ticketing & check-in | Signing keys, pass tokens, pass page + email QR, scanner PWA (camera), manual lookup, partial admission, no-show job | Scan validation p95 < 400 ms locally/staging; double-admission impossible (tests) |
| **M6** | Crowd intelligence v1 & operations | Data sources, observations UI, simulator (Python or TS), snapshots + estimator, hourly stats, recommendations, SSE live updates, crowd panel & heatmap, ops dashboard, pauses, capacity overrides, announcements | Provenance constraint tests (simulated can't be labelled otherwise); stale-data UI tests; SSE reconnect test |
| **M7** | Quality pass | Hindi UI, accessibility audit (axe + manual), performance budgets, reports, empty/error/offline states everywhere, account deletion | WCAG 2.2 AA on core flows; budgets in CI |
| **M8** | Staging release | Infra provisioning (after OD-05 approval), CD to staging, backups, monitoring dashboards, security review (ASVS L2 checklist), seeded demo, demo script & walkthrough | Founder demo sign-off |

## 4. Working agreement per milestone
1. Inspect codebase & docs → 2. short implementation plan in `PROGRESS.md` → 3. finalise LLD/DB/API details for that milestone → 4. implement → 5. tests (unit, integration, E2E as applicable) → 6. fix → 7. verify in running app → 8. update docs & `PROGRESS.md` → 9. report: built / changed / tests run & results / remaining / decisions needed.

## 5. Risks to the plan
| Risk | Mitigation |
|---|---|
| No pilot temple willing by R4 | R1–R3 still deliver a strong INFO_ONLY/EXTERNAL planning product; keep outreach running in parallel (founder) |
| Real crowd data unavailable | Staff observations + check-in data from pilot are sufficient for v1/v2; sensors optional |
| Framework churn (Next/Nest/Expo majors in 2026) | Pin versions, monthly upgrade window, Renovate |
| SMS DLT registration needs a legal entity | Email OTP in R1; phone OTP when entity ready |
| Scope creep from long-term vision | Release gates above; new ideas go to backlog, not into the current milestone |

## Mobile Phase 8 — family circle

Phase 8A–8E covers invited groups, proposed itineraries, booking and queue summaries,
voluntary check-ins and Narad handoff (ADR-075). Next milestone is a two-phone demo
with permission, expiry, offline and accessibility checks. Keep ticket ownership private.
Review any future delegated passes or remote notifications separately before launch.

## Directory Phase 9A and 9B

100 real listings and three demos in the seed. Next verify machine-language summaries,
refresh seasonal guidance, confirm booking destinations manually and obtain suitable
licensed photographs. Check storage, compute and transfer before another batch.

## Directory follow-up

Phase 9C (ADR-077) adds sourced rail and airport options to 100 real profiles. Across the catalogue, 98 have credited photos, 50 have regular hours, 46 have festival highlights, 13 have facility lists, 10 have new visitor notes and four have separate aarti times. No change to booking authority. See [directory review](DIRECTORY.md). Next, verify missing images and visitor information against official publications, review language quality and run on-device checks.

## Public directory visibility (ADR-078)

Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority.

Demonstrate the original directory to prospective partners. Restore approved profiles individually through the console.

## Partnership walkthrough

Phase 10B (ADR-079) adds a sign-in-free simulation to For Temples and Administrators. Run a practice shift, book family groups, pause reservations, call the next group, simulate gate scans and download a labelled CSV. The pilot link leads to the existing enquiry form. Next, review onboarding for Phase 10C. Business proposal and pilot audit work remain separate.

## Partnership onboarding

Phase 10C extends the existing partnership enquiry (ADR-046). Administrators select their needs, enter contact details and review a masked summary before consenting. Only an accepted submission shows the tailored meeting checklist. No local persistence, new data fields, paid services or booking permissions. Next, review the existing leads console for Phase 10D.

## Founder dashboard

Phase 10D (ADR-080) upgrades the existing platform request inbox at /admin/temple-requests. Open Partnerships to search enquiries and filter by stage, interest and follow-up. Overdue and due reminders appear first. Expand Manage to see masked contact links, staff notes and recent activity. The dashboard never sends reminders or grants booking permission. Next, prepare the Phase 10E partnership proposal.
