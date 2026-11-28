# Product Requirements — Mandir Darshan Seva

**Status:** Draft v0.1 — awaiting founder approval
**Last updated:** 2026-11-28
**Related:** `PROJECT_BRIEF.md` (vision, source of truth), `COMPETITIVE_LANDSCAPE.md`, `USER_STORIES.md`, `IMPLEMENTATION_ROADMAP.md`, `OPEN_DECISIONS.md`

---

## 1. Source analysis — what the founder documents say, and what we changed

| Source | Key content | How it is carried forward |
|---|---|---|
| `Mandir_Online_Ticketing_Startup_Idea.txt` | Slot booking, QR entry, donations, prasad delivery, admin capacity settings; pilot with a *mid-sized private temple*; Flutter/React + Flask + Firebase/Postgres. | Slot booking, QR, admin capacity → **Release 1**. Mid-size-temple pilot strategy → **retained** (see `COMPETITIVE_LANDSCAPE.md` §4). Donations/prasad → **deferred**. Original stack → **superseded** by ADRs. |
| `Complete_Mandir_Darshan_Business_Plan.txt` | "Live updates on darshan availability", "real-time footfall", VIP/express darshan, Aadhaar verification, kiosks, partnering with 10–15 major temples in 6 months. | "Live/real-time" → **replaced** by provenance-labelled crowd data (no fabricated live data). VIP/express → only as **temple-defined darshan types**. Aadhaar → **excluded** pending legal review (privacy/DPDP; see SECURITY_DESIGN). Kiosk → **future** (staff-assisted booking in console covers R1). "Partner with Tirupati, Vaishno Devi…" → **unrealistic** as `NATIVE`; these are `EXTERNAL_OFFICIAL`. |
| `Mandir_Darshan_Seva_PROJECT_BRIEF.md` | Five capability pillars, crowd-data integrity rule, booking authorisation principles, phased delivery. | **Primary source of truth.** This PRD operationalises it. |
| Competitor sheet | 15 platforms across 5 categories. | See `COMPETITIVE_LANDSCAPE.md`. |
| Footfall sheets (50 & 70 temples) | Unsourced estimates, peak days/seasons. | Seed data for **simulated** demo crowd patterns and festival calendar only. |

## 2. Product capability map

Seven capability domains. Each maps to a backend module (see `HLD.md`). Release tags: **R1** = first release (web), **R2** = mobile, **R3** = crowd intelligence v2, **R4** = payments & pilot, **R5+** = ecosystem.

```
Mandir Darshan Seva
├── 1. Discovery & Guidance ........ temples, search, profiles, timings, rules, facilities, festivals, maps
├── 2. Darshan & Booking ........... darshan types, schedules, slots, holds, bookings, groups, cancel, waitlist
├── 3. Tickets & Entry ............. QR passes, validation, check-in/out, gate ops
├── 4. Crowd Intelligence .......... observations, estimates, history, forecasts, recommendations, alerts
├── 5. Temple Operations ........... console, staff/roles, capacity mgmt, announcements, reports, emergency controls
├── 6. Platform Administration ..... tenants, onboarding, content verification, data sources, audit, support
└── 7. Engagement & Ecosystem ...... accounts, notifications, i18n, planning/itineraries, AI assistant, integrations, payments
```

| Domain | Capability | R1 | R2 | R3 | R4 | R5+ |
|---|---|:-:|:-:|:-:|:-:|:-:|
| 1 | Temple catalogue, search (text, state, deity, tags), filters | ✅ | | | | |
| 1 | Temple profile: timings, darshan types, rules, dress code, facilities, accessibility, source & last-verified date | ✅ | | | | |
| 1 | Map view & "Open in Maps" directions | ✅ | | | | |
| 1 | Nearby temples (PostGIS radius) | ✅ | | | | |
| 1 | Festival/event calendar per temple | ✅ basic | | ✅ forecasting link | | |
| 1 | Nearby accommodation/food/parking | | | | | ✅ |
| 2 | Darshan types & schedules (recurring + exceptions) | ✅ | | | | |
| 2 | Slot availability, hold, confirm (free bookings) | ✅ | | | | |
| 2 | Group booking (lead devotee + attendees, temple max) | ✅ | | | | |
| 2 | Cancellation per temple policy | ✅ | | | | |
| 2 | Waitlist / auto-promotion | | ✅ | | | |
| 2 | Paid darshan, refunds | | | | ✅ | |
| 2 | `EXTERNAL_OFFICIAL` deep link "Book on official site" | ✅ | | | | |
| 3 | Signed QR pass (web + downloadable) | ✅ | | | | |
| 3 | Staff scanner (console PWA, online validation) | ✅ | | | | |
| 3 | Offline-tolerant scanning with sync | | ✅ | | | |
| 3 | Exit counting | | | ✅ | | |
| 4 | Data provenance model (OBSERVED/ESTIMATED/HISTORICAL/FORECAST/SIMULATED) | ✅ | | | | |
| 4 | Manual crowd observations by staff (queue length, wait, density level) | ✅ | | | | |
| 4 | Booking/check-in-derived occupancy & wait estimate | ✅ | | | | |
| 4 | Historical patterns (hour × weekday heatmap) | ✅ (sim data) | | ✅ real | | |
| 4 | Less-crowded slot recommendation (rules-based v1) | ✅ | | ✅ ML v2 | | |
| 4 | Forecasts (day/festival) via Python service | | | ✅ | | |
| 4 | Authorised sensor/counter ingestion API | | | ✅ | | |
| 4 | Zone heat maps, alerts on change | | | ✅ | | |
| 4 | Camera/CV analytics | | | | | ⏸ only with authorisation + legal review |
| 5 | Temple console: profile/content edit, schedules, slot templates, capacity overrides | ✅ | | | | |
| 5 | Bookings list, search, manual check-in, staff-assisted booking | ✅ | | | | |
| 5 | Announcements (shown on temple page) | ✅ | | | | |
| 5 | Emergency pause of bookings / capacity cut | ✅ | | | | |
| 5 | Reports (daily bookings, check-ins, no-shows, wait trends) | ✅ basic | | ✅ | | |
| 5 | Staff & role management within a temple | ✅ | | | | |
| 6 | Temple onboarding (create tenant, set booking mode, invite admin) | ✅ | | | | |
| 6 | Content verification workflow (draft → review → published, provenance) | ✅ | | | | |
| 6 | Data-source registry (authorised / simulated) | ✅ | | | | |
| 6 | Audit log viewer | ✅ | | | | |
| 6 | Support tools, moderation, integration config | | | | ✅ | ✅ |
| 7 | Accounts: phone OTP / email OTP, profile, saved devotees | ✅ | | | | |
| 7 | Email notifications (booking, reminder, change) | ✅ | | | | |
| 7 | SMS (requires DLT registration) | ⏳ OD | | | | |
| 7 | Push notifications | | ✅ | | | |
| 7 | UI languages: English + Hindi | ✅ | +regional | | | |
| 7 | Accessibility (WCAG 2.2 AA target), low-bandwidth mode | ✅ | | | | |
| 7 | Visit planner (single temple, crowd-aware) | ✅ basic | | ✅ | | |
| 7 | Multi-temple itineraries | | | | | ✅ |
| 7 | Grounded multilingual assistant (RAG over verified content) | | | | | ✅ |
| 7 | Donations, prasad, pooja services | | | | | ✅ only via authorised temple/provider |

## 3. Users and their needs

### 3.1 Personas

| Persona | Context | Top needs | Design consequences |
|---|---|---|---|
| **Devotee — planner** (25–45, smartphone, plans ahead) | Visiting a known temple with family | Timings, which slot is least crowded, book, ticket on phone | Fast slot picker with crowd hints; group booking; QR in wallet/download |
| **Devotee — first-time pilgrim** | Unfamiliar temple, possibly other state | Rules, dress code, entry gate, what to carry, directions | Rich, verified guidance; "Plan your visit" checklist; language choice |
| **Elderly devotee / accessibility needs** | Often assisted by family | Wheelchair access, queue length, seating, priority lines **as officially offered** | Accessibility section per temple; large-type mode; no false promises |
| **Low-bandwidth / budget phone user** | 3G/patchy network, older Android | Works on slow networks, small downloads | SSR/static temple pages, image budgets, text-first fallback |
| **Temple administrator** (trust office) | Desktop in office | Configure schedules/capacity, see bookings, publish notices, reports | Console with clear tables, bulk edits, audit history |
| **Gate staff / volunteer** | Phone at entrance, busy, sometimes poor signal | Scan fast, clear valid/invalid, handle groups | Full-screen scanner, big colour states, sound/haptic, group count |
| **Operations / crowd officer** | Monitors crowd on peak days | Record observations, see current estimate, pause/limit bookings | Ops dashboard, one-tap observation entry, emergency controls with confirmation |
| **Platform admin / content reviewer** (our team) | Internal | Onboard temples, verify content, manage data sources, investigate issues | Super-admin area, review queue, audit logs, impersonation-free support tools |

### 3.2 Needs by stakeholder (summary)

- **Devotees:** trustworthy info; realistic expectations of crowd/wait; guaranteed booking integrity (no overbooking, no fake confirmation); quick retrieval of ticket; respectful, calm UI; own language.
- **Temple administrators:** control (they own rules/capacity); visibility (who is coming); safety (cut capacity instantly); low effort (templates, not daily manual setup); accountability (audit trail).
- **Staff:** speed and clarity at the gate; works on phone; minimal training.
- **Platform admins:** tenant isolation; provenance on every fact; safe onboarding; observability.

## 4. Product scope by surface

| Surface | Users | R1 scope | Later |
|---|---|---|---|
| **Public website** (`apps/web`) | Devotees | Home, discovery/search, temple profile, crowd panel, slot picker, booking flow, my bookings, ticket view, account, static pages (about, privacy, terms, data-honesty explainer) | Planner, itineraries, assistant |
| **Mobile app** (`apps/mobile`) | Devotees, staff (scanner mode) | — | R2: parity with web devotee flows, offline tickets, push, staff scanner |
| **Temple Console** (`apps/console`) | Temple admins, staff, ops | Temple workspace: dashboard, content, schedules & slots, capacity overrides, bookings, scanner (PWA), observations, announcements, reports, staff | Advanced analytics, festival planning |
| **Platform Admin** (inside `apps/console`, separate role-gated area) | Our team | Temples & onboarding, content review, users & roles, data sources, audit | Integrations, support desk |
| **Backend API** (`apps/api`) | All clients | Modules listed in HLD; REST + OpenAPI; jobs | Partner API, ingestion API |
| **Intelligence service** (`services/intelligence`) | Internal | Simulated-data generator (R1, can be TS script) | R3: forecasting & recommendation models |

## 5. Launch-critical vs future

### 5.1 Release 1 definition ("Pilot-ready web platform")

A devotee can discover a temple, understand how to visit, see honestly labelled crowd information, pick a less-crowded slot, book (free), receive an email + QR pass, and be checked in by staff; a temple admin can configure all of it and see the results; a platform admin can onboard the temple. All on sample (`DEMO`) temples and a curated set of real temples in `INFO_ONLY`/`EXTERNAL_OFFICIAL` mode with verified, sourced content.

**Must-have (R1 acceptance gates):**
1. Booking never exceeds capacity under concurrent load (proved by automated concurrency test and k6 load test).
2. Every crowd/wait value in UI and API carries `dataClass`, `asOf`, `source` and (for estimates) `confidence`; simulated data can never be labelled otherwise (DB-enforced).
3. QR pass validates server-side; a pass cannot be checked in twice; cancelled/expired passes are rejected.
4. All state transitions (booking, capacity, content publish) are audit-logged.
5. Temple data isolation: a temple user cannot read/write another temple's data (automated authorisation tests).
6. Lighthouse mobile performance ≥ 90 on temple profile page; WCAG 2.2 AA on core flows (axe checks in CI).
7. English + Hindi UI strings complete for devotee flows.
8. Staging environment deployed with CI/CD, error monitoring, backups, and seeded demo data.

**Explicitly not in R1:** payments, mobile apps, SMS (unless DLT registration completed), ML forecasting, sensor ingestion, donations/prasad, itineraries, AI assistant, Aadhaar/ID verification, camera analytics.

### 5.2 Future capabilities
See `IMPLEMENTATION_ROADMAP.md` for R2–R5 sequencing and rationale.

## 6. Non-functional requirements

| Area | Requirement (R1 target) |
|---|---|
| Correctness | Zero overbooking; idempotent booking creation; exactly-once check-in per attendee. |
| Availability | Staging best-effort; production target 99.5% monthly for R1/R2, revisited before a real `NATIVE` pilot. |
| Performance | API p95 < 300 ms for reads, < 500 ms for booking create (excluding email); temple page TTFB < 500 ms from India (cached). |
| Burst load | Design for release-window bursts: virtual waiting room / rate limits per user and IP; capacity decrement is a single conditional SQL update (see LLD). Load-test target R1: 200 booking req/s sustained on one slot without correctness loss. |
| Low bandwidth | Temple page ≤ 200 KB critical-path transfer on first load (excluding lazy images); works on 3G profile. |
| Accessibility | WCAG 2.2 AA; minimum 16 px body, scalable text, high-contrast mode, screen-reader labels, no colour-only status. |
| Security | OWASP ASVS L2 baseline; see `SECURITY_DESIGN.md`. |
| Privacy | DPDP Act 2023 + Rules 2025 alignment (most obligations effective 13 May 2027 — we design for them now); data minimisation (no ID numbers in R1). |
| Data residency | Primary data stored in an India region (decision OD-05). |
| Observability | Structured logs, traces, error tracking, booking/check-in business metrics. |
| Localisation | All user-facing strings externalised; content model supports per-language fields with review status. |
| Auditability | Append-only audit log for admin and state-changing actions, retained ≥ 1 year. |

## 7. Product rules (non-negotiable)

1. **Data honesty:** never present simulated, estimated or historical crowd data as live. Show "No reliable data" rather than invent.
2. **Authority:** a booking is "official" only for `NATIVE` temples with recorded authorisation. Demo temples are visibly marked.
3. **No proxy booking** on `EXTERNAL_OFFICIAL` systems; link out only.
4. **No guaranteed wait times;** show ranges and confidence.
5. **Temple rules win:** capacity, darshan types, pricing, group limits, and cancellation policy are temple-configured.
6. **Provenance on content:** each factual field (timings, rules) has a source and last-verified date.

## 8. Assumptions (to validate)
- A1. First real `NATIVE` pilot will be a mid-size temple (1k–10k daily visitors) without an existing virtual-queue system.
- A2. R1 bookings are free; paid darshan arrives in R4 only with an authorised merchant arrangement.
- A3. Devotees accept phone/email OTP login; no password accounts.
- A4. Gate staff have Android phones with a browser; network is mostly available (offline mode deferred to R2).
- A5. English + Hindi suffice for R1 demonstration; regional languages added with pilot temple's region.
