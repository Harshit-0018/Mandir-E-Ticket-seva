# User Journeys & Stories — Release 1

**Status:** Draft v0.1 — awaiting founder approval
**Last updated:** 2026-11-28
**Format:** `ID — As a <role>, I want <goal>, so that <benefit>.` followed by acceptance criteria (AC). Story IDs are stable and referenced by tests and PRs.

---

## 1. Core journeys

### J1 — Devotee: discover → plan → book → visit
1. Lands on home → searches "Ganesh temple Pune" or browses by state/deity.
2. Opens temple profile → reads timings, rules, facilities, accessibility; sees crowd panel ("Typical crowd for Tue 10:00: High · Historical · based on 8 weeks of simulated data").
3. Opens darshan type → slot picker shows availability + crowd hint per slot + "Suggested: 07:00 (usually quieter)".
4. Signs in with phone/email OTP (only now — browsing never requires login).
5. Adds attendees (saved devotees), confirms → slot held for 10 min → confirms booking.
6. Gets confirmation page + email with QR pass; can view in "My bookings".
7. On the day: shows QR at gate → staff scans → "Valid · 4 attendees · Slot 07:00–08:00" → checked in.

### J2 — Devotee at an `EXTERNAL_OFFICIAL` temple
Profile and crowd guidance as in J1, but CTA is "Book on official site ↗" with an explainer that bookings are handled by the temple's own system.

### J3 — Temple admin: set up darshan for next month
Logs into console → creates darshan type "General Darshan" → defines weekly schedule template (slots, capacity per slot, max group size, booking window, cancellation cutoff) → adds exception for festival day (reduced capacity) → publishes → availability appears on website.

### J4 — Gate staff: scan passes
Opens console scanner (PWA) on phone → scans QR → sees large green/red result with reason → for groups, confirms number entering (partial entry allowed) → next.

### J5 — Ops officer: peak-day crowd management
Records observation "Main queue ≈ 1,200 people, ~90 min" → estimate updates on public page as `OBSERVED · 2 min ago` → if unsafe, triggers "Pause new bookings for today" with reason → public page shows notice; audit entry recorded.

### J6 — Platform admin: onboard a temple
Creates temple tenant → sets booking mode → enters/imports profile content with sources → submits for review → reviewer publishes → invites temple admin by email → admin activates account.

## 2. Stories by epic

### E1 Discovery & Guidance
- **US-101** — As a devotee, I want to search temples by name, city, state or deity, so that I can find the right temple quickly.
  AC: typo-tolerant search (Postgres trigram); results show name, location, image, booking mode badge; empty state with suggestions; works without login.
- **US-102** — As a devotee, I want a temple profile with timings, darshan types, rules, dress code, facilities and accessibility, so that I know what to expect.
  AC: each fact block shows "Source · Last verified <date>"; unverified sections hidden or marked "Unverified"; page renders server-side and is indexable.
- **US-103** — As a devotee, I want to see nearby temples, so that I can plan multiple visits.
  AC: within configurable radius (default 25 km) using PostGIS; sorted by distance.
- **US-104** — As a devotee, I want directions, so that I can reach the right entrance.
  AC: "Open in Maps" deep link to the temple's (or specified gate's) coordinates; no paid maps API required.
- **US-105** — As a devotee, I want to see announcements and festival dates, so that I'm aware of changes.
  AC: active announcements shown at top of profile with validity period; festival list for next 90 days.

### E2 Darshan & Booking
- **US-201** — As a devotee, I want to see available slots for a date with remaining capacity indicators, so that I can choose.
  AC: states: Available / Filling fast (<20%) / Full / Not yet open / Closed / Paused; counts may be bucketed for privacy of operations (temple setting).
- **US-202** — As a devotee, I want to hold a slot while I enter details, so that I don't lose it mid-form.
  AC: hold lasts 10 min (temple-configurable 5–15); countdown shown; expiry releases capacity automatically; one active hold per user per darshan type.
- **US-203** — As a devotee, I want to book for my family in one booking, so that we enter together.
  AC: attendees count ≤ temple `max_group_size`; each attendee has name + age band (no ID numbers in R1); per-user daily booking limit enforced.
- **US-204** — As a devotee, I want booking confirmation to be reliable even if I double-tap or my network drops, so that I don't get duplicate bookings.
  AC: `Idempotency-Key` honoured for 24 h; retry returns same result.
- **US-205** — As a devotee, I want to cancel a booking before the cutoff, so that others can use the slot.
  AC: capacity returned atomically; email sent; after cutoff the cancel action is disabled with explanation.
- **US-206** — As a devotee, I want "My bookings" with upcoming and past bookings, so that I can find my ticket.
- **US-207** — As a devotee at an `EXTERNAL_OFFICIAL` temple, I want a clear link to the official booking site, so that I book through the right channel.
  AC: link opens external URL with `rel="noopener"`; disclaimer text; no booking form shown.

### E3 Tickets & Entry
- **US-301** — As a devotee, I want a QR pass on screen and in email, so that I can enter.
  AC: QR encodes a signed token (no personal data); pass page shows temple, darshan type, date/slot, attendee count, booking reference, reporting instructions; printable.
- **US-302** — As gate staff, I want to scan a pass and get an unambiguous result in under a second, so that the queue moves.
  AC: result states (codes per LLD §8) VALID / `TICKET_ALREADY_USED` / `TICKET_OUTSIDE_WINDOW` (wrong date or slot window, with the booked slot shown) / `TICKET_CANCELLED` / `TICKET_WRONG_TEMPLE` / `TICKET_INVALID_SIGNATURE`; colour + icon + text + sound; p95 validation < 400 ms on 4G.
- **US-303** — As gate staff, I want to admit part of a group, so that late family members can enter later within the window.
  AC: check-in records attendee count; remaining count shown; total never exceeds booked.
- **US-304** — As gate staff, I want manual lookup by booking reference/phone, so that I can help people without a working phone.

### E4 Crowd Intelligence
- **US-401** — As a devotee, I want to see the current crowd level with how fresh and reliable it is, so that I can decide when to go.
  AC: panel shows level (Low/Moderate/High/Very high), estimated wait range, `dataClass` badge, "as of" time, source; if latest observation older than freshness threshold (temple-configurable, default 30 min) shows "No recent data" + historical pattern instead.
- **US-402** — As a devotee, I want typical crowd by hour and weekday, so that I can plan ahead.
  AC: heatmap with legend; label `HISTORICAL` or `SIMULATED`; sample size disclosed.
- **US-403** — As a devotee, I want slot suggestions that are usually less crowded, so that my visit is comfortable.
  AC: top 3 suggestions for selected date with reason text ("usually 40% quieter than 10:00 on Tuesdays"); never suggests full/closed slots; recommendation basis labelled.
- **US-404** — As ops staff, I want to record a crowd observation in under 10 seconds, so that the public estimate stays current.
  AC: fields: zone (optional), queue length estimate or density level, observed wait (optional), note; stored with staff ID and timestamp; immediately updates estimate.
- **US-405** — As a platform admin, I want every data source registered with its type and authorisation status, so that provenance is traceable.
  AC: sources: `STAFF_MANUAL`, `BOOKING_SYSTEM`, `CHECKIN_SYSTEM`, `SIMULATOR`, (R3) `COUNTER_DEVICE`, `PARTNER_FEED`; `SIMULATOR` output can only produce `SIMULATED` class (DB constraint).

### E5 Temple Operations (Console)
- **US-501** — As a temple admin, I want to define darshan types and weekly slot templates, so that availability generates automatically.
- **US-502** — As a temple admin, I want date-specific exceptions (closures, festival capacity), so that special days are handled.
- **US-503** — As a temple admin/ops officer, I want to pause bookings or reduce capacity immediately, so that I can respond to safety issues.
  AC: requires reason; confirmation dialog; existing bookings unaffected unless explicitly cancelled (with notification); audit-logged.
- **US-504** — As a temple admin, I want to search and view bookings and export a day's list, so that operations can prepare.
- **US-505** — As a temple admin, I want to publish announcements with start/end time, so that devotees see changes.
- **US-506** — As a temple admin, I want to invite staff and assign roles, so that each person has only what they need.
- **US-507** — As a temple admin, I want a dashboard (today's bookings, check-ins, no-shows, current crowd estimate), so that I see the day at a glance.
- **US-508** — As a temple admin, I want to propose content edits that go through review, so that public information stays accurate.

### E6 Platform Administration
- **US-601** — Onboard temple (tenant, booking mode, authorisation record, admin invite).
- **US-602** — Review queue for content changes (diff view, approve/reject with comment).
- **US-603** — Manage platform users, roles, suspend accounts.
- **US-604** — View audit log with filters (actor, temple, action, date).
- **US-605** — Manage data sources and mark temple-level authorisation documents (metadata only).

### E7 Accounts & Notifications
- **US-701** — Sign in with phone OTP or email OTP; rate-limited; no passwords.
- **US-702** — Manage profile, language preference, saved attendees (name + age band).
- **US-703** — Receive email on booking confirm/cancel/change and a reminder 24 h before.
- **US-704** — Delete my account and data (subject to legally required retention of booking records), so that my privacy is respected.
- **US-705** — Switch UI language (English/Hindi) and text size.

## 3. Out-of-scope stories (tracked for later)
Waitlist (R2), push (R2), offline scanning (R2), payments/refunds (R4), sensor ingestion (R3), forecasts (R3), itineraries (R5), assistant (R5), donations/prasad (R5+).
