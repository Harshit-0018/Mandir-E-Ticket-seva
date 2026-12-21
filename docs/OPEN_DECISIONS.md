# Open Decisions

**Last updated:** 2026-12-15 (statuses brought in line with what has been built; nothing decided on the founder's behalf)
Decisions that materially affect product, architecture, cost, security, legal or UX and therefore need the founder. Each has a recommendation so it can be approved quickly. Technical decisions owned by engineering are listed separately at the end.

| ID | Decision | Options | Recommendation | Needed by | Status |
|---|---|---|---|---|---|
| **OD-00** | Approve foundation docs (PRD, ADRs, HLD, roadmap) | Approve / approve with changes | Approve, then start M0 | Before any code | ✅ Approved 2026-11-28 |
| **OD-01** | Data-access layer | Drizzle (recommended) / Prisma 7 (preferred originally) | **Drizzle** — PostGIS, constraints and concurrency SQL stay type-checked (ADR-008). Prisma is a workable fallback. | M0 | ✅ Drizzle (approved 2026-11-28) |
| **OD-02** | Catalogue scope | (a) Hindu temples only (b) Indic traditions incl. Jain/Sikh/Buddhist sites (c) All places of worship & pilgrimage incl. churches, dargahs | (b) for R1 catalogue with neutral data model that supports (c) later; the founder sheets already include gurdwara, church and Jain sites | M2 | 🟡 In practice Hindu mandirs only so far (a gurdwara and a Buddhist site were left out on purpose, 7 Dec); data model supports more — founder to confirm |
| **OD-03** | Product name, domain(s) | "Mandir Darshan Seva" + domain purchase | Confirm name; check trademark & domain availability (purchase is a spend — needs approval) | M8 | ⏳ Open |
| **OD-04** | R1 UI languages | EN only / EN+HI / EN+HI+regional | **EN + HI**; add pilot region's language in R2 | M7 | ✅ In use: English, Hindi, Tamil, Telugu (founder asked for Tamil and Telugu; ADR-041, ADR-050). Native-speaker review pending |
| **OD-05** | Hosting provider & monthly budget | AWS Mumbai / GCP Mumbai-Delhi / Vercel + managed DB / single VPS | **₹0 now** (founder constraint): Oracle Always Free VM + R2 + Resend Free for staging (see `COST_PLAN.md`); AWS ap-south-1 once a pilot budget exists | M8 | 🟡 ₹0 free tiers in use: Render, Vercel, Neon, Upstash, Brevo (ADR-038). Paid hosting needs approval |
| **OD-06** | Phone OTP via SMS | Register on TRAI DLT (needs Indian registered entity, fees) / use a provider's pre-registered OTP route / email OTP only in R1 | Email OTP in R1; DLT once a legal entity exists | M1 (decide), M8 (enable) | 🟡 Email OTP only (zero-cost constraint) |
| **OD-07** | Pilot temple strategy | Mid-size temple without virtual queue (recommended) / large temple partnership | Mid-size, founder-led outreach running in parallel with R1–R2 | R4 | 🟡 Pilot kit and temple-permission records built (ADR-046); pilot temple not yet chosen |
| **OD-08** | Payments & merchant of record | Temple's own merchant account via our integration / platform as aggregator (regulated) / no payments | Temple as merchant of record; we integrate (no fund holding). Legal review first. | R4 | 🟡 Razorpay test mode built (ADR-047); merchant of record and live payments still open |
| **OD-09** | Real temples in R1 catalogue | 0 (demo only) / ~10 verified / 50+ | **~10–15 carefully verified** INFO_ONLY/EXTERNAL_OFFICIAL temples + 3 DEMO temples | M2 | ✅ 100 real temples in seed (15 founder-checked, 18 team-researched, 67 public-reference listings) + 3 demo temples. Source research confers no booking authority. |
| **OD-10** | Temple imagery source | Own photography / licensed stock / temple-provided / Wikimedia Commons (licence + attribution) | Wikimedia Commons with attribution for R1 + temple-provided later | M2 | ✅ Wikimedia Commons with credit and licence in use (32 of 33 temples) |
| **OD-11** | Legal: entity, privacy policy, terms, legal review | — | Engage a lawyer before production (R4); draft policies in R1 for staging | R4 | ⏳ Open |
| **OD-12** | Source repository | New GitHub repo (name, private, owner account) | Private repo under founder's account; I push via feature branches + PRs | M0 | ✅ Repo `Harshit-0018/Mandir-E-Ticket-seva` linked; work lands through pull requests with CI |
| **OD-13** | Admin surface split | Separate `console` app (recommended) / inside public web app | Separate `console` (ADR-004) | M0 | ✅ Separate console (approved 2026-11-28) |

## Engineering-owned decisions (no founder action needed, recorded for transparency)
| ID | Decision | Plan |
|---|---|---|
| ED-01 | NestJS 12 vs 11.1 | ✅ NestJS 12 chosen after the M0 spike (validation, OpenAPI, logging verified). Better Auth and BullMQ are verified in M1 |
| ED-02 | PASETO v4 vs JWS-EdDSA library | ✅ PASETO v4.public on Node's built-in crypto (ADR-031) |
| ED-03 | NativeWind vs alternative for RN styling | Spike in Stage 7 before R2 |
| ED-04 | Simulator in Python vs TS | ✅ TypeScript in the API (ADR-032 §6); Python does forecasting (ADR-042) |
| ED-05 | Tile hosting (self-hosted PMTiles vs free tier) | Self-hosted PMTiles on object storage |
