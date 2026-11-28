# Competitive Landscape & Source-Data Assessment

**Status:** Draft v0.1 — for founder review
**Last updated:** 2026-11-28
**Inputs:** `Expanded_Temple_ETicketing_Competitors.xlsx` (15 rows), `Top_50_Indian_Temples_with_Estimated_Daily_Footfall.xlsx` (49 rows), `Top_70_Temples_India_Daily_Footfall.xlsx` (70 rows), plus web research conducted 2026-11-28.

> Convention: **[Sheet]** = claim taken from founder spreadsheet, not independently verified. **[Verified]** = confirmed from a published source during research (link in Sources). **[Assessment]** = our engineering/product judgement.

---

## 1. Competitor spreadsheet — categorised

The 15 listed platforms fall into five distinct categories. They are not all direct competitors.

| Category | Platforms [Sheet] | What they do | Relationship to us |
|---|---|---|---|
| **A. Official temple portals** | Kashi Vishwanath (Sugam Darshan e-tickets, guest house), Siddhivinayak (pooja/donations), Shri Ram Janmbhoomi Teerth Kshetra (donations, aarti booking) | The temple's own authoritative booking channel | **Not competitors to replace.** We must never imply we are the official channel. We link out to them (see §4 booking modes). |
| **B. Government initiatives** | Temple 360 (live darshan of Jyotirlingas & Dhams, e-aarti) | Live-stream / remote participation | Adjacent; no booking or crowd intelligence listed. |
| **C. Devotional content & puja commerce** | Sri Mandir (10M+ downloads), Ghar Mandir, Templelinks (100+ temples), Pujaservices.com | Online pujas, prasad delivery, live darshan streams | Different job-to-be-done (remote devotion). Strong consumer brands — compete for app installs, not for visit planning. |
| **D. Temple ERP / POS** | 3ioNetra (claims 90L+ devotees, ₹250 Cr+/yr), QueueBuster Temple POS, Kshethrasuvidham, Punnyam Temple Suite, Sankalpa (Esha Labs), Appic Softwares | Back-office: billing, donations, accounting, counters | **Closest competitors to our Temple Console.** Strong on accounting/donations; spreadsheet lists no crowd intelligence or devotee-side planning. |
| **E. Booking aggregators** | YatraDham (e-queue booking with slot selection) | Multi-temple booking facilitation | Closest to the original "BookMyTemple" idea. Must be studied in detail before launch. |

**Data-quality notes on the sheet:** usage figures are self-reported or absent for 10 of 15 rows; 5 empty rows at the end; no column for "crowd information", "waiting time" or "planning", so the sheet cannot itself prove our differentiation.

## 2. Verified market reality (research, Nov 2026)

These facts materially shape the product:

1. **The largest shrines already run official, capacity-controlled digital systems.**
   - TTD (Tirumala) sells ₹300 Special Entry Darshan via its official site; during peak release windows roughly 6 lakh users hit the system at once against ~2.69 lakh tickets, and TTD states it runs on Google Cloud with load balancing and auto-scaling. [Verified]
   - Sabarimala restricts darshan primarily to the Travancore Devaswom Board's virtual-queue system with limited spot booking; the Kerala Police "Sabarimala Virtual Q" dates from 2011–12. Daily caps are actively tuned (e.g., 70k–80k, reduced on peak days) for crowd safety. [Verified]
   - Guruvayur launched a virtual queue trial on 4 Aug 2026 (8 slots/day × 300 devotees, Tue/Thu), following a Kerala High Court direction, and later expanded it. [Verified]
2. **Courts and boards treat crowd management as a safety issue**, not just convenience. Capacity is changed on short notice. → Our capacity model must support same-day, auditable overrides and emergency pauses.
3. **No-shows are material** (Sabarimala reported 12,500–15,000 virtual-queue no-shows per day in one season). [Verified] → Check-in data is essential for honest crowd estimates; bookings ≠ attendance.
4. **Payment providers already sell temple bundles** (e.g., Easebuzz markets donation pages, 80G receipts and darshan slot booking for temples). [Verified] → Donations/receipts are commoditised; not our wedge.

## 3. Footfall spreadsheets — assessment

| Issue | Detail | Implication |
|---|---|---|
| Unsourced estimates | Neither sheet cites a source or date. | Cannot be shown to users as facts. |
| Sheets disagree | e.g. Tirumala 50,000 vs 50,000–100,000; Shirdi 25,000 vs 25,000–50,000; Akshardham 12,000 vs 15,000–25,000. | Use ranges only; record provenance as `ESTIMATE_UNVERIFIED`. |
| Mixed units | Point values vs ranges vs "Seasonal: 40,000+". | Normalise to `{min, max, seasonal: bool}` during import. |
| Duplicates | "Taraknath Temple" appears twice in the 70-list. | De-duplicate on import. |
| Scope ambiguity | Lists include the Golden Temple (gurdwara), Velankanni & Poondi (churches), Belur Math, Ranakpur (Jain). | **Product decision needed:** "temples" only, or all pilgrimage sites? → `OPEN_DECISIONS.md` OD-02. |
| Useful signal | "Peak Days/Seasons" and "Crowd Notes" columns (e.g., Tuesdays at Siddhivinayak, Thursdays at Shirdi, Brahmotsavam, Mandala season). | Good seeds for the **simulated** demo dataset and festival-calendar model, always labelled `SIMULATED`. |

**Rule:** spreadsheet footfall numbers may seed *simulated* data and internal prioritisation; they are never displayed as observed or official figures.

## 4. Strategic consequence: three booking modes

Because authoritative systems already exist at major shrines, the platform must model each temple's relationship explicitly:

| `booking_mode` | Meaning | Our role |
|---|---|---|
| `NATIVE` | The temple has authorised Mandir Darshan Seva to run its darshan slot/queue system. | Full booking, QR, check-in, capacity, crowd data from our own check-ins. |
| `EXTERNAL_OFFICIAL` | The temple has its own official system (e.g., TTD, Sabarimala). | Information, planning and crowd guidance; **"Book on official site"** deep link. No scraping, no proxy booking, no resale. |
| `INFO_ONLY` | No online booking exists. | Guidance, timings, facilities, crowd information where available. |
| `DEMO` | Fictional/sample temple for development and demos. | Full flows, visibly marked as demonstration. |

This is the most important product-architecture implication of the research.

## 5. Where we differentiate [Assessment]

Nobody in the sheet (as described) combines all of:

1. **Honest crowd intelligence** — every number labelled Observed / Estimated / Historical / Forecast / Simulated, with freshness and confidence.
2. **Crowd-aware planning** — "when should I go?" recommendations across slots and days, including temples we don't book for.
3. **A virtual-queue + operations console for mid-size temples** that lack TTD-scale systems — the realistic first `NATIVE` pilots (the original idea doc already suggested a mid-sized private temple).
4. **One devotee experience** across `NATIVE`, `EXTERNAL_OFFICIAL` and `INFO_ONLY` temples.

Risks: ERP vendors (category D) could add crowd features; puja apps (category C) own consumer attention. Our defensibility is data quality, trust labelling and operational usefulness to temple staff — not feature count.

## 6. Research still required before launch

- Hands-on review of YatraDham, 3ioNetra and two official portals (flows, languages, accessibility).
- Which mid-size temples lack an official queue system and might pilot (founder-led outreach).
- Legal review of linking/using publicly released temple information.

## Sources
- [TTD clarifies booking demand and infrastructure — Telangana Today](https://telanganatoday.com/heavy-demand-drives-competition-for-rs-300-darshan-tickets-ttd)
- [Kerala Police — Sabarimala Pilgrim Management System](https://keralapolice.gov.in/page/sabarimala-pilgrim-management-system)
- [Sabarimala quota limits — Onmanorama](https://www.onmanorama.com/news/kerala/2024/12/21/sabarimala-pilgrimage-tdb-to-limit-daily-quota-of-virtual-queue-to-manage-crowd.amp.html)
- [Sabarimala no-shows — Onmanorama](https://www.onmanorama.com/news/kerala/2024/11/30/pathanamthitta-no-increase-virtual-queue-slots-pilgrims-avail-spot-booking.amp.html)
- [Guruvayur virtual queue trial — Onmanorama](https://www.onmanorama.com/news/kerala/2026/08/04/guruvayoor-virtual-queue-launch.html)
- [Easebuzz payment solutions for temples](https://easebuzz.in/payment-solutions-for-temples/)
