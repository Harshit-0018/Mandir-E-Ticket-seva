# Progress Log

**Last updated:** 2027-01-01

## Current state

- Phase 14A. The [demo onboarding rehearsal](pilot-kit/REHEARSAL.md) follows one enquiry through separate workspace creation, invitation acceptance, booking, a staff wait observation, a queue call, gate admission and daily reconciliation. One online entry plus one offline entry synced to two admissions. A repeat scan was refused. Gate staff could not open the daily report or founder status. No native authority was granted in this journey. Chrome passed checkin-m5, demo-queue and pilot-r4 without retries using temporary PostGIS, Valkey, captured mail, simulated camera and direct local application launch with extended timeouts. Console and web builds, E2E types and changed-file lint passed. Next, rehearse a busy festival day on disposable services (14B) and check the physical gate phone before a pilot.

- January recovery (ADR-098). Readiness returned 200 with database, PostGIS and cache up on the previous API. Both public catalog pages matched all 33 sitemap entries plus three demos. No private records were inspected. Hosted startup now distinguishes resource errors without printing driver messages. The staging worker logs policy selection and pause/resume transitions. Local API build, changed-file lint and 238 API tests passed. Next, verify rollout, observe a quiet period in Render and compare the Neon usage graph before estimating savings.

- Phase 13J (ADR-098). Staging-only worker pauses, demand wake-up and sustained-activity warnings. In an isolated first-hour clock simulation, 18 of 360 ten-second poll opportunities dispatched work checks plus one safety snapshot. No measured CU savings yet. Local API tests (237), integration tests (32 across system, booking, crowd and outbox), changed-file lint and API types passed. Next, after the database compute allowance renews, verify the latest main deployment, readiness, outstanding deliveries and the Neon usage graph. See [review settings](DEPLOY_FREE.md).

- Phases 13H/I (ADR-097). Coordinated API and standalone worker shutdown, live stream cleanup and a [two-instance recovery drill](LOAD_TESTING.md). Local checks passed for 233 API unit tests, 40 integration tests across booking, payments, system, crowd and outbox, changed-file lint and API type checking. Tested application closure on disposable services only. Next proposed step is a demo temple onboarding rehearsal with no real devotee data.

- Phase 13G (ADR-096). Separate hold and confirmation limits, bounded FIFO waiting, account concurrency protection and shared retries. Local API unit tests (232), booking and system integration tests (10), changed-file lint and API type check passed. See [surge checks](LOAD_TESTING.md). No live load testing. Next proposed step is graceful shutdown during deployments.

- Phase 13F (ADR-095). Web homepage streams crowd information separately. In a local production build with 18 synthetic delayed outlooks, hero HTML arrived at 968 ms before any finished, full stream at 2507 ms and peak concurrency four. Chrome checked 24 language/theme/viewport combinations with external images blocked. Mobile font registration now selects 7/7/3/0 faces for en/hi/ta/te from 17 bundled files. Mobile and web tests (62 and 11), lint, both type checks and website build passed. Check Android startup and offline language changes on a real phone. Next, 13G traffic spike protection.

- Phase 13D/E (ADR-094). Recoverable outbox claims, independent delivery progress, bounded concurrency, prioritised dispatch, adaptive polling and separate provider cooldowns. See [delivery recovery](DELIVERY_RECOVERY.md). A local wake signal reduces delivery latency after idle periods. API unit suite passed (228), as did focused local integration runs (25, 31 and 17 tests with overlapping coverage), lint and types. No live messages or payments tested. Confirm real delivery and observe queue latency during a controlled rehearsal. Next, 13F web and mobile performance.

- Phase 13C (ADR-093). Public profile documents reuse verified versions, filter queries share one round trip and simultaneous public requests share pending work. Website polling skips duplicate loads and pauses hidden forecasts. Passed 224 API and 10 web unit tests plus seven isolated catalogue integration tests. The controller test reduced 400 overlapping requests to four service calls across four routes. Re-publication and hiding a warm profile passed. Next, address long outbox transactions and external delivery retries (13D). Pilot traffic capacity remains unverified.

- Phase 13A/B (ADR-092). Render boot now checks the migrated database without seeding, granting access or applying migrations. Explicit staging required for hosted demo commands. Tenant queries use the same transaction connection with local timeouts and slow scope warnings. Staff list projections cut synthetic composite row volume by 46% with similar SQL time. Local API build, 222 unit tests, 27 integration tests, migrated boot and empty database refusal passed. See [release checklist](DEPLOY_FREE.md). Next, confirm separate infrastructure before onboarding, verify demo schedules and rehearse booking/admission peaks before tuning pool size. Phase 13C covers caching.

- Phase 12E (ADR-091) adds encrypted manifest matching, transactional restore, tenant role recovery, freshness checks and the [incident checklist](BACKUP_RESTORE.md). Disposable PostgreSQL 17/PostGIS rehearsal passed with 28 migrations, 54 public tables, 32 forced tenant policies, two synthetic gates, current and legacy restores, refusal and freshness tests. No production backup accessed. Next, confirm independent key custody and the next scheduled drill before onboarding. Physical scanner handover testing remains open.

- Phase 12D (ADR-090) adds private API caching defaults, masked account emails, mobile session and permission refresh, protection against late pass downloads, signed-out gate list cleanup and confirmed local My Yatra cleanup. 173 targeted unit tests, 16 real database authentication and permission tests, three web browser tests, web production build, lint and affected client types passed. Checked 24 web layouts. Next, verify handover and logout on a physical phone, then rehearse recovery (12E). Offline revocations still require reconnection.


- Phase 12C (ADR-089) added isolated API load testing and reduced directory work. On local Docker, 800 browsers sustained 400 reads/s for one minute at 108 ms p95. Short ramp passed 1,200 and missed target at 1,600. No production capacity claim. See LOAD_TESTING.md for scope and reproduction. API tests (220), benchmark metric check, focused catalogue and booking concurrency integration tests passed. Next, review security and privacy (12D) and rehearse representative booking and gate demand in isolation before agreeing pilot limits.

- Phase 12B (ADR-088). Mobile and console require explicit single-scanner handover, limit offline entry by list age and pending people, preserve retry identity and review refusals individually. Local pass checks, mobile, console and translation suites passed (120 tests). Next, rehearse two physical devices, loss of connectivity, restart, refusal review and controlled reopening with demo passes before a real pilot. Phase 12C remains isolated capacity testing.

- Phase 12A (ADR-087) adds independent web, console, API readiness and TLS checks, optional founder outage and recovery email and failing keep-awake status. Four local monitor tests and all eight read-only probes passed. Next, confirm direct email delivery after founder configuration, then rehearse offline gate handover (12B). See DEPLOY_FREE.md.


- Phase 11E (ADR-086) adds the personal pilgrimage passport from My Yatra and temple details on web and mobile in four languages. Repeat visits on different dates count separately. Local only, no proof of entry. 124 unit tests, web build and passport Playwright journey with axe passed using a local sample directory. Captured 24 responsive web layouts. Next, check persistence and removal on physical Android with the test APK.

- Phase 11D (ADR-085). Open Narad Ji with a saved route for next stop, day, preparation and access prompts. Local replies work independently of AI quota. 120 unit tests, two My Yatra browser tests, accessibility, lint, types and web build passed. Checked four languages in both themes at three web widths. Physical Android testing pending. Next, review on-device feedback before Phase 11E (pilgrimage passport).
- Phase 11C (ADR-084). On web and mobile, save a route and choose Family and/or Senior comfort in My Yatra. New saves include group size and available access notes. 116 unit tests, types, lint, web build, Playwright persistence and accessibility passed. Checked 24 web layouts with sample data. Physical Android review pending. Next, evaluate 11D journey-aware Narad Ji after feedback.
- Phase 11B (ADR-083). Save a plan in the planner and open My Yatra for the next planned stop, travel and timing guidance, and a route-specific preparation checklist on web and mobile. Progress stays with the local copy. 113 unit tests, type checks, lint, web build and browser accessibility, persistence and removal checks passed. Checked four languages, both themes and three web widths with sample data. Physical Android review pending. Next, gather feedback before family and senior assistance (11C).
- Phase 11A My Yatra (ADR-082). Open /my-yatra from the account menu or planner, or My Yatra from mobile Home. Saved routes are device-local and distinct from bookings. Shared rules retain legacy mobile plans. 109 unit tests, web build and dashboard accessibility/removal test passed. Web UI checked in four languages, both themes and three sizes with a simulated booking. Physical Android review pending. Next, evaluate 11B preparation checklists after feedback.
- Public temple enquiries (ADR-081). The founder note, console overview and contact form replace public rehearsal and pilot steps in four languages. 22 web and translation tests passed. Browser checks covered three widths, both themes and simulated enquiry responses. The web build and public contact navigation test passed. Next, review incoming meeting requests in Partnerships. Private partnership follow-up stays in the console.
- Phase 10D (ADR-080) upgrades the existing platform request inbox at /admin/temple-requests. Open Partnerships to search enquiries and filter by stage, interest and follow-up. Overdue and due reminders appear first. Expand Manage to see masked contact links, staff notes and recent activity. The dashboard never sends reminders or grants booking permission. Next, prepare the Phase 10E partnership proposal. Local pilot API tests, types, lint and unit checks passed.
- Phase 10C extends the existing partnership enquiry (ADR-046). Administrators select their needs, enter contact details and review a masked summary before consenting. Only an accepted submission shows the tailored meeting checklist. No local persistence, new data fields, paid services or booking permissions. Next, review the existing leads console for Phase 10D. Local web and translation checks and five pilot integration tests passed.
- Phase 10B (ADR-079) adds a sign-in-free simulation to For Temples and Administrators. Run a practice shift, book family groups, pause reservations, call the next group, simulate gate scans and download a labelled CSV. The pilot link leads to the existing enquiry form. Type checks, unit tests, lint and the production build passed locally. Verified the corrected client labels across four languages, both themes and three viewport sizes, plus simulated duplicate rejection and report download in English. Next, review onboarding for Phase 10C. Business proposal and pilot audit work remain separate.
- Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority. Local type checks, lint, unit tests, build and seven Python tests passed. Console show and hide actions passed on fixtures in both themes at three widths. Next, confirm 33 real sitemap entries and check hidden URLs after rollout. Keep future expansion profiles hidden until the founder selects them.
- Phase 9C (ADR-077) adds sourced rail and airport options to 100 real profiles. Across the catalogue, 98 have credited photos, 50 have regular hours, 46 have festival highlights, 13 have facility lists, 10 have new visitor notes and four have separate aarti times. No change to booking authority. See [directory review](DIRECTORY.md). The existing 100 published profiles passed local upgrade validation. Type checks, lint and unit tests passed. Next, confirm the live import, find suitable photos for Nathdwara and Gurugram, review regional descriptions with native speakers and verify more schedules.
- **Directory Phase 9A–9B (ADR-076)** The seed now covers 100 real listings across 23 states and union territories, plus three separate demos. Existing listings get supplementary public references and search aliases. Eight have new facility evidence and two get darshan windows. All 67 additions are informational, with approximate map points, English descriptions and short machine-generated regional summaries. Fresh local seed integration passed all four cases. The mobile catalogue follows filtered pages. Next, confirm live totals after the background seed, review regional text with native speakers and source more hours and licensed photos.
- **Mobile Phase 8 (ADR-075)** Family circle uses one-time invitations, group proposals, RSVP-based planning, opt-in visit summaries, local reminders, demo queue updates, manual safety messages and family handoff to Narad. Migration 0025 and account export/deletion included. All 21 targeted circle, queue, privacy and tenancy integration tests passed after classifying the account routes. Formatting, lint, types, unit tests, native exports, Python checks and seven Python tests passed. The family journey passed in the browser preview with 144 layouts checked and 12 English phone accessibility scans clear. Next, run the [two-phone checklist](MOBILE.md#phase-8-device-checks) before any store release.
- **Phase 7 verification** PR #106 passed GitHub integration, security and all seven browser groups at 294ea78. On Windows the scanner rerun passed, while simulation and database setup exceeded local time limits. The Alerts test now counts visits within the active agenda because Expo may keep Home mounted. The targeted rerun passed. See the mobile checklist for device and dependency follow-up.
- **Mobile Phase 7 (ADR-074)** Home adds local greetings, a booking countdown and clearable recent temples alongside existing personalised discovery. Saved summaries and an opt-in route work offline. Includes reduced motion, selection haptics, shared catalogue requests, startup and recovery improvements, Heritage launch colours and an Android release checklist. Local lint, type checks, 49 mobile tests, seven Python tests, builds and native exports passed. The web preview covered 96 layouts and eight English phone accessibility scans. Next, [test on Android](MOBILE.md#phase-7-release-checklist) and review the SVG dependency before store submission.
- **Mobile Phase 6 (ADR-073)** Alerts opens from Home and Account with eligible visits, active waitlist offers and linked festivals. Native controls offer three lead times, private copy and optional festival reminders. Local builds, native exports, lint, format, type checks, unit suites (45 mobile), seven Python tests and five isolated browser journeys passed. Expo web fixtures covered 96 layouts and eight English phone accessibility scans. Scheduling tests used a simulated device. Docker unavailable locally, full integration and browser suites run in CI. Next, complete the [Android reminder checks](MOBILE.md#phase-6-device-checks) before release hardening.
- **Mobile Phase 5 (ADR-072)** Narad ji now offers a saved-first temple picker, itinerary review, linked sources, explicit fallback status and voice and privacy settings. Local checks passed including native exports, 36 mobile tests, seven Python tests and four isolated browser journeys. Tested 120 Expo web fixture layouts and ten English phone accessibility scans. Docker unavailable locally. Full database and browser suites run in CI. Next, follow the [Phase 5 Android checklist](MOBILE.md#phase-5-device-checks), especially voice permissions and large-text keyboard clearance, before planning reminders.
- **Mobile Phase 4 (ADR-071)** Explore, Saved and For you connect temple details and festivals to group planning and an editable Narad ji draft. Local builds, formatting, lint, types, unit suites (33 mobile), seven Python tests, three isolated browser tests, native exports and 120 Expo web fixture layouts passed. Ten English phone axe scans reported no violations. Docker unavailable locally. Full integration and browser suites run in CI. Next, follow the [Phase 4 device checklist](MOBILE.md#phase-4-device-checks) and finish the two-phone demo gate checks before expanding the assistant.
- **Mobile Phase 3 (ADR-070)** Review and edit the group before confirming, enlarge the saved entry pass offline and follow demo queue calls from Pass or Visit guide. Local builds, formatting, lint, type checks, unit suites (30 mobile), seven Python tests and two isolated mobile browser tests passed. Expo web fixtures covered 120 layouts across four languages, three widths and two themes. Docker unavailable locally. Database and full browser checks run in CI. Next, follow the [device checklist](MOBILE.md#phase-3-device-checks) with a second phone at the demo gate.
- **Mobile Phase 2 (ADR-069)** Darshan Day opens from Home and My Bookings on the IST visit date until slot end for confirmed groups with remaining admissions. Local checks passed including 29 mobile tests, seven Python tests, two isolated browser regressions and 72 Expo web layouts using demo fixtures. Next, verify the Android test APK on two phones, including offline pass recovery and queue calls, before Phase 3 booking and pass refinements.
- **Mobile Phase 1 (ADR-068)** [Screen audit](MOBILE_SCREEN_AUDIT.md) covers 13 Expo screens and two callback routes. Home adds a local riverfront illustration, language switcher, upcoming booking shortcut and six-result batches. Local Playwright verified late search responses and bounded crowd requests. Next, validate keyboard, large text and offline pass access on Android and iOS before Darshan Day Mode.
- **Booking-only queue (ADR-067)** My Bookings opens the queue for confirmed same-day demo tickets until slot end. Staff use Virtual darshan queue to review, refresh, call and scan. Next, validate a two-device booking and cancellation with demo staff.
- **Previous virtual queue demo (ADR-066)** Superseded by ADR-067. No real temple activation.
- **CI checkpoint** PR #97 merged in 3m16s, with all seven groups and required checks passing on main.
- **CI balancing** PR #96 checks completed at 3m56s and merged at 4m04s. The first browser group spent 113s in Playwright. Seven groups now share the same 74 cases (four groups of 11, three of 10). Keep monitoring elapsed time including runner startup.
- **CI benchmark** PR #95 merged after 5m41s including 123s in GitHub runner setup on shard 1. Follow-up uses test discovery to avoid four redundant Expo exports. All 74 test IDs still match. Next, track the slowest runner and the open-to-merge time for subsequent PRs.
- **CI timing (ADR-065)** Playwright runs in five isolated groups behind the same required check. Local test discovery matched all 74 cases exactly once (15, 15, 15, 15, 14). Compare PR open-to-merge times against the 6m24s mean for PRs #90–94. Next, monitor runner queue times and slowest groups over five PRs.
- **Narad ji follow-up** PR #93 passed CI before and after merge. Render reported c58b8ba1096c. Family planning passed the live seven-turn check. Cloudflare assisted results varied (3/6, 4/6, then all fallback). Extend local recognition for luggage storage and Tamil visit timing. Next, compare fallback and provider results separately and inspect aggregate quota, failure and rejection counts.
- **Narad ji 4.0 (ADR-064)** keeps family trip dates across relative edits, prepares visits with sourced guidance and nearby temple links, and adds interactive checklists, optional spoken replies and an aggregate interpretation rate. Next, test microphone permissions and native pronunciation with families on a phone. Monitor valid responses alongside blocked requests and the live evaluation.
- **Reliability checkpoint** PR #92 passed the unchanged six-case live evaluation on the second run, with 11 of 12 assisted checks across both runs.
- **Narad ji reliability (ADR-063)** PR #91 passed all five checks on both branches. The live evaluation improved from 1/6 to 5/6 twice. Trip planning missed the group size or pace check, with one fallback. The follow-up recognises group nouns and requests for breaks independently of the provider. Next, repeat `node scripts/evaluate-narad.mjs --review` after deployment. Count only assisted results.
- **Narad ji 3.0 (ADR-062)** uses automatic assistance for eligible questions, with a local privacy preference. Next, check spoken Hinglish on a physical device and review phrasing with native speakers.
- **Narad ji Phase 2 (ADR-061)** provides quota monitoring and local fallback. ADR-062 replaces the original per-chat control.
- **Narad ji 2.0 Phase 1 (ADR-060)** uses the current conversation to personalise and edit plans on web and mobile. Next, test family conversations with native speakers and verify the mobile handoff on a physical device.
- **Smart Darshan Planner (ADR-059)** adds personal visit windows to the web trip planner. Next, review a family itinerary with the founder and compare the time allowances with temple feedback before changing them.
- **Mobile gate scanner (ADR-037):** New admissions remain queued while earlier scans upload. Next, verify on Android with intermittent connectivity and a restart before the next pilot.
- **Implementation:** M0–M8 complete (foundation; identity, tenancy & audit; catalog & content; scheduling; booking; ticketing & check-in; crowd intelligence & operations; quality pass with Hindi website, account rights, reports and performance budgets; staging release with monitoring, security review and demo script). R2 complete: temple photos, waitlist, the Expo mobile app (devotee flows, offline passes, offline-tolerant staff scanning), Tamil as the third language, and push notifications. R3 so far: festival calendar 2026–2028, Narad ji, and crowd intelligence v2 (hourly forecasts, Green/Yellow/Orange/Red crowd alerts with push, festival-peak warnings, counter devices, model monitoring). Live on free hosting (Render + Vercel + Neon + Upstash, `docs/DEPLOY_FREE.md`).
- **Documentation:** foundation set approved 2026-11-28 (ADRs ACCEPTED, plus ADR-026 amendments); M6 decisions in ADR-032; M7 decisions in ADR-033; M8 decisions in ADR-034; R2 decisions in ADR-035–037 (`MOBILE.md`); R3 festival calendar ADR-039, Narad ji ADR-040; Tamil and push ADR-041; crowd intelligence v2 ADR-042; production hardening ADR-043 (`BACKUP_RESTORE.md`); `ACCESSIBILITY_AUDIT.md`, `SECURITY_REVIEW.md` (ASVS L2), `DEMO_SCRIPT.md`.
- **Repository:** https://github.com/Harshit-0018/Mandir-E-Ticket-seva (public).
- **Next:** Release 1 is feature-complete. Founder: switch on the review site (`DEPLOY_REVIEW.md`), run the demo (`DEMO_SCRIPT.md`) and sign it off; native-speaker review of Hindi. R2 done. Founder: native-speaker review of Hindi and Tamil; free Expo + Firebase setup so push reaches phones (`MOBILE.md`). R3 crowd intelligence v2 done. Production hardening done (ADR-043): row-level security, nonce CSP, error reporting, nightly encrypted backups with a recovery drill, calibrated forecast ranges, saved family members. Founder: `BACKUP_PASSPHRASE` secret, optional free Sentry DSN (`BACKUP_RESTORE.md`, report). Pilot readiness done (ADR-046); Razorpay test-mode payments done (ADR-047); WhatsApp booking and Narad ji built (ADR-048) — founder: Meta WhatsApp setup (`DEPLOY_FREE.md`).

## Log

### 2026-12-18 — Narad ji 3.0
- Word-based group counts, family and quieter-hour preferences, date clarification and validated reply wording. Explicit counts survive AI guesses on later edits. No cost or provider configuration change.
- Regression coverage includes the founder’s Hinglish Kashi request, a date-only edit with a conflicting provider response, privacy preference persistence and rejection of invented facts. Docker is unavailable locally. Integration and browser suites run in GitHub Actions.

### 2026-12-18 — Narad ji Phase 2A–2D
- First-run integration testing exposed the lazy cache connection. The assistant now explicitly connects before checking the shared cap. Local Chrome checked 54 layouts with synthetic data, including both console themes and all four web languages.
- Added bounded model interpretation, validated planner edits, multilingual next questions, usage and fallback counters on System status and an opt-in evaluation script. Setup and rollback are in DEPLOY_FREE.md.
- Local unit tests passed with simulated provider responses. Integration and browser tests run on GitHub because local Docker is unavailable. Real Cloudflare model quality requires founder credentials. No card, new paid service or database migration.

### 2026-12-18 — Narad ji family trip conversations
- Browser regression review found a directory entry containing “Crowd” matched a question about a crowded temple. Exclude generic topics from name matching and verify single-temple follow-ups. Language switch tests wait for the menu to report that it opened before selecting a language.
- Added short follow-ups, common spelling variants, weekday planning, date and group adjustments, pace choices and a round trip between the website planner and chat. Clear the conversation to reset its preferences.
- Local checks covered the workspace and Python suites. Chrome checked 48 responsive combinations with fixture data. Added API and browser regression tests for context, validation, planner links and reset. Database and full browser suites run on GitHub because local Docker is unavailable.

### 2026-12-17 — Smart Darshan Planner
- The website now accepts daily hours, party size and pace. The API accounts for travel, rest, published hours and group availability. A suggestion never reserves a slot. Existing app and Narad links still work.
- Visitors can edit, refresh, print or share a plan. Links include trip preferences and recalculate on opening. Added domain, database and browser regression coverage.
- Local format, lint, type checks, unit tests, builds and Python checks passed. Docker was unavailable locally. GitHub passed integration and accessibility journeys on the initial revision. Chrome review then caught a refresh that ignored form edits. Both buttons now submit the current preferences. Recheck the shorter-day regression on the latest PR run.

### 2026-12-16 — Mobile gate sync (ADR-037)
- Reproduced two lost-update cases before the fix. Saving a second scan while the first upload was pending could lose the new scan. Concurrent local saves could also overwrite each other.
- Serialized local changes and shared one upload between the timer and Send now. Remove only completed keys from the latest queue. Preserve the original device and key after a lost online response. Older offline records keep their existing device default.
- Record refusals before removing them from the queue. A storage error is shown in all four languages and an unreadable queue is left intact.
- Seven scanner regression tests passed locally with simulated storage and network responses. Device drill pending. Test with a demo pass, interrupt connectivity, scan another pass during sync, restart, reconnect and reconcile both entries against the server.

### 2026-12-16 — Failed messages explained; API stays awake; forecast trigger (ADR-058)
- System status now lists failed outgoing messages by kind with the latest error (personal data masked) and a "Send again" button for platform admins (audited). New permission `platform.system.manage`.
- The API pings itself every 10 minutes in production, because GitHub ran the keep-awake schedule once in 16 hours. With a GitHub token (`FORECAST_DISPATCH_TOKEN`) the API also starts the hourly forecast when it is over an hour old; GitHub's own schedule ran it once or twice a day. Founder: add the token on Render (`DEPLOY_FREE.md`).
- Console: temple switcher placeholder reads "Choose a temple…"; the late forecast row explains why.
- Tests: unit (error masking, forecast trigger timing), system integration 6/6 (failures listed and masked, retry 403 for temple staff, requeue and audit).

### 2026-12-15 — Console redesign (ADR-057)
- **Look and layout:** warm charcoal dark theme (default) and a new warm ivory light theme, switchable from the menu and remembered; distinct page, menu and card shades; wider pages with smaller side margins; consistent cards, figures and status labels. Contrast of both themes is checked by a unit test.
- **Menu:** folds to icons on desktop (remembered), still resizable; slides over the page on phones and tablets; demo temples are marked "Demo" next to the role; icon-only sign-out; skip link.
- **Home:** temple workspace cards that say plainly whether a temple is a demonstration or bookable here; platform staff get a compact overview (active temples split by booking mode, new temple requests, content reviews, system status), each only if their role allows it.
- **Today:** headline figures first (people expected, entered with progress, crowd now, waiting time — crowd values always with their data class and time, otherwise "No recent report"), a strip with the last 15 minutes, last hour, not attended and cancelled; quick actions with icons; sessions and crowd on the left, alerts, announcements, pauses and emergency on the right; a freshness pill that turns amber when offline or a refresh fails.
- **Bookings:** date, reference search, darshan and slot filters; All / Confirmed / Cancelled / Not attended tabs with counts; six-figure summary; sortable columns; 25 per page; a side panel with slot, payment, entry progress, who is coming and activity; CSV export of the filtered list without names.
- Crowd, scan (gate mode, offline), schedule, members, reports, audit and platform pages keep their functions and take the new styling. Missing label for the forecast job on System status added.
- Two fixes found by CI late in the evening: the console's offline gate list now adds tomorrow's bookings from 22:00 IST (gates open 30 minutes before the first slots after midnight; each booking keeps its own gate window), and crowd pattern recomputes for one temple take turns (advisory lock), so two runs at once no longer collide.
- Tests: console unit tests (theme contrast, booking filters/sort/summary/CSV, late-evening offline list) 34/34; crowd integration 20/20; E2E console journey now checks theme and folded menu survive a reload (with an accessibility scan), and the check-in journey checks the booking list, details panel, status tabs and the name-free CSV.

### 2026-12-15 — Faster first load (ADR-056)
- The slow first open was Render's free plan putting the API to sleep after 15 minutes. A GitHub workflow now pings it every 10 minutes (free), which also keeps notifications and crowd jobs running. The app explains the wait if loading takes over 6 seconds (en/hi/ta/te). Lasting fix (paid always-on, about US$7/month) awaits approval.

### 2026-12-15 — Hindi, Tamil and Telugu temple translations checked
- Founder confirmed that native speakers checked the Hindi, Tamil and Telugu temple translations, including the new place names and timing labels. They are published as `REVIEWED` (no machine-translation note); the next deploy marks existing ones through a reviewed content revision, only where the text is unchanged. Seed integration tests updated (4/4).

### 2026-12-15 — Low-crowd notifications (ADR-054), offline gate scanning in the console (ADR-055), translated places and labels (ADR-053)
- **"Notify me when crowd is low"** in the app's crowd screen: one push the first time today that the temple's own reading is low (never a forecast), in the phone's language, with its source; closes itself at midnight IST; up to 5 temples. API `GET/POST /v1/me/crowd-watches`, `DELETE …/{slug}`; migration `0021_crowd_watches`; export and account deletion include it.
- **Console gate mode works offline:** the day's list (no names) is saved in the browser; passes are checked against it without network ("Checked offline"), admissions are queued and sent when the network returns. Offline logic shared with the app in `packages/pass-check`.
- **Translated places and labels:** town, district, address line, timing labels and timing notes of the 33 real temples in Hindi, Tamil and Telugu; deity names translated for display everywhere; temple cards show the translated town. These labels are machine translations, so Tamil and Telugu temple pages show the "machine translation" note again until a native speaker ticks them in the console.
- Tests: crowd integration (watch lifecycle: needs a phone, idempotent, busy → nothing, low staff report → one labelled push, closed, cancel, expiry, export), seed integration (labels, summaries in the page language, untouched texts get labels, edited ones kept), console content-model (labels kept on save), i18n (deity names), E2E check-in journey now admits one person offline and syncs.

### 2026-12-15 — Tamil and Telugu temple translations checked
- Founder confirmed that native speakers of Tamil and Telugu checked the temple translations. They are now published as `REVIEWED` (no machine-translation note); the next deploy marks the existing ones through a reviewed content revision, but only where the text is unchanged. Hindi stays `MACHINE` until reviewed. Seed integration test updated (new, promoted and edited cases).

### 2026-12-15 — Temple texts in Hindi, Tamil and Telugu (ADR-053); security fixes; docs housekeeping
- All 33 real temples now have Hindi, Tamil and Telugu texts (name, description, about, rules, dress code, accessibility, tips), machine-translated by Claude from the English. They are marked `MACHINE` until a native speaker checks them: the website and app show a note with a link to the English, and the console has "Checked by a native speaker" to clear it. Added through the normal content workflow on the next deploy (`db:seed:temples`); text written or checked by people is never replaced. Search and lists use the page language, and names are searchable in all four scripts. Demo temples stay English.
- Security: dependency overrides for minimatch (Expo fingerprint, Sentry bundler) and esbuild (drizzle-kit's loader); `pnpm audit --prod` down from 7 to 3 moderate, all css-what under react-native-svg (fix needs an ESM-only major that breaks css-select; it only parses the app's own SVGs). drizzle-kit, Expo export/prebuild and fingerprint checked with the new versions.
- Docs: the second "ADR-050" (gate to office alerts) renumbered ADR-052; `OPEN_DECISIONS.md` statuses brought up to date.
- Tests: seed integration (translations, status, per-language profile and search, reviewed text kept, idempotent), console content-model unit test, i18n coverage for the new strings.

### 2026-12-14 — Simple crowd forecast, phases 3–4: console compatibility and integration (ADR-051)
- Console kept as it is (forecast grid, observations, quick update, alerts, model runs). Added only: "What devotees see now" now opens with the exact headline devotees get (`GET /temples/{id}/crowd/outlook`, `crowd.read`), refreshed after each staff update; alert-threshold help says the same figures set devotee levels.
- Narad ji's whole-temple crowd level now comes from the same outlook, so website, app, console and Narad ji agree. The app refreshes the outlook every minute and when it returns to the front.
- Security: staff endpoint permission and tenant checks tested; Expo CLI's `cross-spawn` pinned to a patched 7.x (no critical/high advisories left; 6 moderate and 1 low remain in build tooling).
- Tests: unit (all packages, incl. Narad consistency), integration 169/169, E2E 67 passed (M8 fails locally only: Wikimedia blocked), builds for web, console, API and Android/iOS bundles, Python checks.

### 2026-12-14 — Simple crowd forecast for devotees, phases 1–2 (ADR-051)
- One outlook endpoint `GET /catalog/temples/{slug}/crowd/outlook`: five levels with each temple's thresholds, source and freshness on every value, best time today, today by hour, seven days.
- Website crowd tab, directory and home cards, and the app (new crowd screen, status on the temple's Crowd tab, offline copy) redesigned around it. Old forecast panel, heatmap and live panel removed.
- Deferred: "Notify me when crowd is low" (not shown). Not started: console Crowd Control Centre (phase 3) and Narad ji/integration (phase 4).
- Tests: outlook unit 14, crowd integration (outlook empty/staff/stale/simulated/404), full integration 169/169, E2E crowd journeys updated.




### 2026-12-14 — Console: resizable menu, clearer sections, page access check, access matrix test
- Sidebar can be resized by dragging its edge (or with the arrow keys when focused; double-click resets); the width is remembered in the browser (224–440 px).
- Menu section headings (Today, Manage, Records, Platform) are bold, in the brand colour and followed by a rule; every menu item has an icon; the temple appears as a card with a role badge; the signed-in person shows with an initial and name.
- Page access check in the console: another temple's address shows "You do not have access to this temple"; a page outside the person's role shows "This page is not part of your role" with a link to their start page. Same page-to-permission list as the menu (unit-tested). The API already refuses these requests.
- API access matrix test generated from openapi.json: every temple endpoint (about 60) refuses another temple's administrator, and gate staff, viewers, content editors and operations officers are refused exactly where their role lacks the permission.
- Today's date is written out ("Monday, 14 December 2026").

### 2026-12-14 — Console: home-screen install, gate to office alerts, "How this works"
- Installable console (PWA): manifest with PNG and maskable icons in the brand colours, opens full screen from the home screen and goes straight to the person's start page when they work at one temple; "Install on this phone" button where the browser offers it, a one-line hint on iPhones. Chrome reports no installability problems.
- Alert the office (ADR-052): a red button in the scanner and in gate mode; pick what is happening (crowd surge, medical, security, lost person, scanner problem, other) and an optional note; the office sees it at the top of Today (refreshes every 15 seconds now, with a chime) until someone marks it as dealt with. New table `staff_alerts` (migration 0020, row-level security), audited, integration- and E2E-tested.
- Fewer words on screen: page explanations and long help texts sit behind a small "How this works" toggle (crowd, schedule, bookings, reports, members, audit, scanner and admin pages; quick crowd, model runs, devices, simulation, alert thresholds, time windows, special dates). Warnings and safety text stay visible.

### 2026-12-14 — Console: control room, gate mode, one-tap crowd, role-based menu
- Today is a live control room: quick actions, big tiles (people expected, entered with progress, entered in the last 15 minutes and last hour), "Happening now" and "Next session" cards, and a compact table of the coming sessions (booked against capacity, entered, status; all sessions on request). API: dashboard gains `sessions` and `admittedLast15m` (integration-tested in ticketing).
- Scanner gate mode: full screen, screen kept awake, camera in the big view, solid result screens with large icon and words, sound and vibration per result, "Admit all N" in one tap (or fewer), back to scanning by itself after an admission. The standard scanner is unchanged.
- One-tap crowd update (Today and Crowd pages): four level buttons that save at once and a waiting-time stepper; ordinary staff observations, shown to devotees as reported by the temple.
- Menu by role and task (Today / Manage / Records) with the role shown; gate staff see Today, Scan passes and Crowd. Workspace links open each role's start page (no more 403 on Members for gate staff). Clearer empty states on Today, Bookings, Schedule, Announcements and Reports.
- Not in this change: offline scanning in gate mode (the existing offline pack is used only by the app).
- Verified: lint, typecheck, unit tests, API integration tests (ticketing, crowd, operations); E2E 68 passed, 1 known local-only failure (Wikimedia blocked).

### 2026-12-13 — Telugu, the fourth language (ADR-050)
- Website in Telugu at `/te` (all 898 website and app messages), app language picker, Narad ji understands and answers Telugu (keywords, months, dates, temple names), WhatsApp chat, push notifications and emergency messages in Telugu, festival calendar in Telugu, Telugu state names, Telugu fields for darshan types and temple texts in the console. Telugu web fonts (Noto Sans/Serif Telugu) self-hosted. Migration `0019_telugu`.
- Tests: i18n (Telugu coverage and placeholders), Narad unit (Telugu understanding and answers), WhatsApp unit (Telugu detection), calendar integration (Telugu festival texts and search), full integration 159/159, E2E Telugu website journey (language switch, festivals, Narad ji; desktop and phone, accessibility checks).
- Founder: native-speaker review of Telugu joins the Hindi/Tamil review list.

### 2026-12-13 — Emergency mode for temples (ADR-049)
- Console *Today*: **Start emergency mode** (message + confirmation) → every new booking stops, the message appears at the top of the temple page on the website and in the app, and everyone booked for today gets an app notification, an email (their language) and, if they wrote to us on WhatsApp in the last day, a WhatsApp message. **End emergency mode** reopens bookings and tells them. Counts reached are shown; start and end are audited. Existing bookings are never cancelled.
- API: `GET/POST /v1/temples/{id}/emergency`, `POST …/emergency/{eid}/end`; status/live stream and dashboard carry the emergency. Migration `0018_emergency_mode` (one active per temple, row-level security).
- Tests: 2 integration (full start → status → bookings refused → push + email → counts → end → reopened → audit; staff only, one active per temple in the database), WhatsApp integration (message to a recently active linked number), E2E in the M6 journey (console switch → devotee sees the alert live → Book buttons gone → end → back), with accessibility checks. Lint, typecheck, format, unit tests passed.

### 2026-12-13 — Photos for 17 more temples
- Free-licence Wikimedia Commons photos for 17 of the 18 team-researched temples (`real-temple-photos.ts`): author, licence and size from the Commons API, each checked by eye (temple buildings; no deity close-ups or public figures), credit and licence shown under the photo. Shrinathji (Nathdwara) keeps the placeholder: no suitable free photo on Commons.
- Applied on the next deploy through a reviewed revision, as before. Tests: seed integration (photo on every temple but Shrinathji); all 34 image URLs (originals and 500px thumbnails) loaded in a real browser.



### 2026-12-13 — App: new home screen, temple page, reminders, sharing, voice
- Temples tab opens on the Kashi photograph with "Find your temple" over it, the search box on top, deity chips and three shortcuts (Plan a trip, Ask Narad ji, Festivals); the article text is gone. Photo credit stays on the image.
- Temple page: "Today" card (open now / closes or next opening from published timings, crowd pill with its data label, Directions, Ask Narad ji); all sections visible (wrapping chips, no sideways scroll); Book darshan (or the official site) pinned at the bottom; temple name in the title bar after scrolling; duplicate demo badge removed.
- Calmer soft badges across the app; family members removed with a small trash icon; loading placeholders (skeletons) on temples, temple page and bookings.
- Darshan reminders: local notifications on the phone 1 day and 2 hours before each confirmed booking (on by default, switch on Account); kept in step with cancellations. Nothing goes through the server.
- Share on WhatsApp from a booking: details only (never the pass), demo bookings say so.
- Narad ji voice questions (en-IN, hi-IN, ta-IN) with expo-speech-recognition: the phone's speech service turns speech into text; no audio reaches our server.
- Verified: lint, typecheck, unit tests (opening-hours logic tested); E2E 66 passed, 1 known local-only failure (Wikimedia blocked). Voice and reminders need a phone check (not available in the web build).

### 2026-12-13 — App: bold headings, keyboard, profile, welcome greeting
- Headings use bold serif weights (Newsreader / Noto Serif Devanagari / Tamil 700) and larger sizes: temple names, section and forecast headings, screen titles and the results count stand apart from body text.
- Keyboard no longer hides typing: every scrolling screen adds room and lifts the focused field above the keyboard; Narad ji's question box rises with the keyboard (Android draws edge to edge, so the window is not resized for it).
- Account tab opens with an initial, "Namaste, <first name>" (from the Google name) and the email; sign out is the last item.
- Opening greeting: "Har Har Mahadev" with a line of thanks (en/hi/ta), about 2 seconds, tap to skip; skipped in automated test browsers.
- Verified: format, lint, typecheck, unit tests; E2E 66 passed, 1 known local-only failure (Wikimedia blocked). Keyboard behaviour needs a phone check (web export has no on-screen keyboard).

### 2026-12-13 — WhatsApp: book darshan and ask Narad ji (ADR-048)
- New API module `whatsapp`: Meta Cloud API webhook (verify token + signed POST), tap-to-choose booking (temple → darshan → day → time → people → names → confirm) through the same booking service, QR pass sent as an image, upcoming bookings, account linking with the email sign-in code, paid darshan handed to the website, everything else answered by Narad ji in English/Hindi/Tamil.
- Migration `0017_whatsapp` (`whatsapp_links`, `whatsapp_sessions`, `whatsapp_inbound`). Data export lists linked numbers; account deletion unlinks them. Privacy notice updated (en/hi/ta).
- Off until the four `WHATSAPP_*` values are set in Render (`render.yaml`, `DEPLOY_FREE.md`).
- Tests: 9 integration tests with a fake Graph API (verify, forged signature, menu, link + free booking + QR, duplicate delivery, paid → website, Narad + language, unlinked number, export + deletion), unit tests for signature, language and config. Full suite: 157 integration tests passed; lint, typecheck, format, unit tests passed.
- Not done: real-phone test (needs the founder's Meta setup); Hindi/Tamil chat text needs native-speaker review.

### 2026-12-12 — Website spacing & layout optimisation (look unchanged)
- Fluid page container: `max-width: 120rem`, `padding-inline: clamp(1rem, 3.2vw, 4rem)`; content now uses ~94% of the window at 1366–1920 px.
- Header nav spacing widened on xl/2xl; temple grid auto-fills (4 cols at 1366, 5 at 1920); list view goes 2–3 columns.
- Wider layouts for book (two columns with a sticky slot summary), bookings (2-column list), booking detail, account (2-column cards), for-temples, Narad ji, temple detail/best-time/trip-planner side columns; home shows a 4th featured temple on 2xl.
- About/Privacy/Terms: sticky "On this page" side nav on lg+ (new i18n key `web.onThisPage`, en/hi/ta).
- Temple photo uses wider aspect on xl+ so it does not grow too tall.
- No colour, font, button, card, radius, icon, feature, API or backend changes.
- Verified: no horizontal overflow at 1366/1440/1600/1920/820/390; format, lint, typecheck, unit tests clean; web production build OK; E2E 65 passed, 2 known local-only failures (Wikimedia blocked, Tamil timeout under load).

### 2026-12-12 — App: temple screen title
- App review after the redesign (phone size, en/hi/ta): sign-in, best time, crowd, trip, temple and home screens are consistent with the website. One issue fixed: the temple screen's top bar was empty; it now says "Temple" (मंदिर / கோயில்). A first attempt that put the temple's name there (PR #59) duplicated the page's main heading and failed the app E2E test after merging; corrected in the next PR.
- **Tests:** format clean; i18n 11/11; app unit 9/9; app E2E 2/2 after the fix. Merged on local results (GitHub Actions minutes used up for the month).
- **APK:** not rebuilt yet — the APK workflow runs on GitHub Actions (out of minutes) and Claude's workspace cannot reach Google's Android download servers. Latest published test APK is android-test-4 (2026-12-08, before the redesign).

### 2026-12-12 — App polish after checking it on screen
- The app had the new colours, fonts, light headers and home, but was never checked on screen during the redesign. Screenshots of its web build (phone size, light and dark) showed: bottom tab labels cut off ("My bookin…"), the temple screen's four equal buttons wrapping unevenly, deities as brass pills, Narad ji with a square icon and a plain bold title, and a heavy festival calendar grid.
- **Fixed:** shorter "Bookings" tab label (en/hi/ta), smaller labels and room for them on the web build; new shared `ActionList` (bordered rows with an arrow) — the temple screen now has one full-width "Book darshan" and a list for Ask Narad ji / Best time to visit / Add to a trip, and Account uses it for About / Privacy / Terms; deities as one muted line; Narad ji round avatar and serif welcome; festival calendar with an open grid (only festival days tinted, today outlined).
- **Tests:** format, lint, typecheck clean; app unit tests 9/9; app E2E (mobile-app-r2) 2/2. `DESIGN_SYSTEM.md` line about Baloo in the console corrected.

### 2026-12-12 — Redesign "Heritage", part 4 of 4: temple and platform console
- **Fonts:** Newsreader + DM Sans (Hind / Noto Sans Tamil) as on the website; Baloo removed from the console, so no part of the product uses it any more.
- **Shell:** left sidebar on large screens with the wordmark and "Console" label, temple switcher, a "Home" link, the chosen temple's sections grouped under its name (Today, Crowd, Scan passes, Bookings, Schedule, Announcements, Content, Members, Reports, Audit log — same permission checks as before), a "Platform" group (Temples, Content reviews, Temple requests, Platform audit log, System), and the signed-in email with Sign out. Current page marked with a maroon edge. Small screens: a bar with the name and a Menu button that opens the same panel.
- **Pages:** page headers ruled off; data tables with small-caps headers, ruled rows, hover, tabular figures and dates on one line; scrollable tables can be focused from the keyboard (accessibility check); sign-in with the temple drawing and serif title; the shared style pass (corners, borders, weights). No change to features, data, permissions or behaviour; simulated crowd data stays labelled.
- **Checked:** console screenshots desktop (light and dark) and phone: sign-in, home, Today, Crowd, Bookings, Reports, Schedule, Members, admin Temples and audit; Menu panel on phone; no horizontal overflow.
- **Tests:** format, lint, typecheck clean; all unit tests pass; E2E 65/67 on the full local run, then the console journeys re-run after the fix (4/4); the other local failure is the workspace's Wikimedia block (passes in CI).
- **Redesign complete:** all four parts are merged. Follow-ups are listed below.
- **Follow-ups worth doing (not done):** real temple photos for the temples that still have none; native review of the Hindi/Tamil copy added during the redesign; a hand-drawn set of small icons for the console; app screens for festivals list details and best-time charts could get the same card treatment as the website.

### 2026-12-12 — Redesign "Heritage", part 3 of 4: festivals, trip planner, crowd intelligence, Narad ji, information pages, global states
- **Festivals:** parchment page header with eyebrow and serif title; year switch as a segmented control; month tiles on the shared border style; festival list rows and date blocks without dark tiles. Festival cards: date column with a rule, serif name, and one quiet meta line ("In 8 days · Expect very large crowds · Panchang date · regions") instead of four pill badges; past festivals on a muted background instead of faded opacity.
- **Trip planner:** parchment header; chosen temples as outlined maroon chips; plan summary as a maroon band; day headers muted; stops marked with a thin brass rule (fill only).
- **Crowd intelligence:** serif headings for "Crowd right now", forecast and usual-waits table; data-class and stale labels squared instead of pills; alert edges thinner. No change to figures, labels, freshness or confidence (ADR-017); simulated data stays labelled everywhere.
- **Narad ji:** maroon avatar (no dark/brass tile), eyebrow and serif welcome, suggested questions as bordered rows with an arrow, solid input bar (no gradient fade), placeholder no longer cut on phones, honesty note shown once on the welcome screen.
- **For temples, About, Privacy, Terms:** light editorial headers (no dark band), numbered sections with serif headings. **404 and error pages:** centred, temple drawing, serif title, shared buttons.
- **App:** trip and Narad ji screens use maroon instead of the dark band for chosen temples, the plan summary and the avatar.
- **Checked:** screenshots desktop/phone (en, hi, ta) and dark: festivals, trip plan, crowd tab, Narad ji, For temples, Privacy (hi), 404; no horizontal overflow.
- **Tests:** format, lint, typecheck clean; all unit tests pass; E2E 65/67 locally — both failures are the workspace's Wikimedia network block (blocked photos stall the home page; one test hit its time limit there).

### 2026-12-12 — Redesign "Heritage", part 2 of 4: discovery, temple pages, sign-in, booking, passes, account
- **Reference:** the approved Varanasi direction plus the founder's HTML mock (card styling, 4:3 photos, filter chips, step layout). Its invented "Verified" badges and figures were not copied.
- **Shared:** `lib/ui.ts` (fields, buttons, chips, panels, tabs, segmented control), `PageIntro` (breadcrumb, eyebrow, serif title), `TempleMark` (line temple drawing: wordmark, photo-less temples, empty states). One style pass over every part-2 file: 4–12 px corners, 1 px borders, no card shadows, no brass text, no dark bands, `container-page` widths, serif headings at medium weight.
- **Temples search:** editorial intro, filter panel, deity chips, result count with active filters and "Clear", grid/list switch, paging buttons. **Temple card:** 4:3 photo (or a quiet drawing instead of the dark Om tile), place, name, deities, two-line description, demo label, crowd reading with its label.
- **Temple page:** light, image-led header (breadcrumb, deities, serif name, place; Book darshan / Crowd right now, or the official-site box for external temples, or the information-only note; Best time and Add to trip links); underlined section tabs; lighter side panels. **Best time to visit:** light header with breadcrumb; simulated label in warning colour.
- **Sign-in** (email code; the same code signs up, so it covers sign-up and recovery): two columns with what an account gives, a form card, errors under the field (`aria-invalid`), "Sending…"/"Checking…" states, large code field.
- **Booking:** step bar with outlined current step; slot summary as a light card with a maroon edge (price inline); hold timer panel; stepper "+" in maroon. **My bookings:** intro, underlined Upcoming/Past tabs, light date blocks, "View pass" outline. **Booking/pass page:** maroon ticket header, danger button from the shared set. **Account and family members:** shared fields, larger serif headings.
- **App:** screen openers (`Hero`) are now the light serif header used on the website; text inside them on temple, best-time, booking and pass screens recoloured.
- **Checked:** desktop and phone screenshots (en/hi/ta, light): temples, temple page (external, demo booking tab, timings), best time, sign-in; no horizontal overflow.
- **Tests:** format, lint, typecheck clean; unit 250 passed; E2E 65/67 locally — the Wikimedia network block in Claude's workspace (known) and one Tamil test that timed out under load and passed on its own re-run (6/6).

### 2026-12-10 — Light theme warmed to the reference's peach-cream
- Founder found the light theme too pale. Light tokens re-sampled from the reference image: page #F7EBDF, cream cards #FCF4EA, muted #F2E3D2, borders #E4D0BA, peach tint #F8E3CA, warm brown text #2A201B / #5C4A3F, deeper maroon actions #862D27 (hover #6E231E). Dark and high-contrast themes unchanged. All 74 contrast tests pass; E2E theme, accessibility, crowd and booking journeys re-run (21 passed).

### 2026-12-10 — Light / dark theme switch on the website
- **Built:** a theme choice in the header (sun/moon/screen icon → Light, Dark, Match my device; in the Menu panel on phones). Remembered for a year in a cookie, so the server renders the chosen theme on the first paint (no flash); "Match my device" (the default) keeps following the phone or computer setting. Native controls follow the theme (`color-scheme`). English, Hindi and Tamil labels. The app already follows the phone's setting.
- **Tests:** unit (theme parsing); E2E on desktop and phone: light on a dark device, dark, back to device, each kept after reload, accessibility checks in light and dark; existing header journeys re-run.

### 2026-12-10 — Fix: Render API builds failing (PR #50 and #51 not deployed)
- Render made its global npm folder read-only, so the build's `npm install -g pnpm` failed (EROFS) before any of our code ran; the live API stayed on PR #49. The build now installs pnpm into a folder inside the build (`.render-tools`) and puts it on the PATH. Tested in a clean checkout: install and API build succeed.

### 2026-12-10 — Redesign "Heritage", part 1 of 4: design system, header/footer, home page (website + app) — PR #51
- **Direction:** the Varanasi-sunset reference (only approved direction). Look and feel only: no feature, data or API changes. `DESIGN_SYSTEM.md` rewritten as v2.
- **Design system:** new colour tokens in light, dark and high-contrast (ivory, ink, terracotta + hover, brass as a fill only, sage, dark-earth footer); radii 4–12 px and quiet shadows as tokens; Newsreader + Noto Serif Devanagari/Tamil headings, DM Sans + Hind/Noto Sans Tamil text (OFL, Fontsource; Baloo removed from website and app). `@mds/ui-web` buttons, fields, cards and labels restyled. Branch `redesign-heritage` did not exist on GitHub, so it was created from `main` and the fonts installed here.
- **Website:** ivory header (serif wordmark; Temples, Trip planner, Festivals, Narad ji, My bookings; For temples; language and account menus; Plan a visit; "Menu" panel below 1280 px); dark footer with columns; new home page with a credited Wikimedia Commons photo of the Varanasi ghats (Marcin Białek, CC BY-SA 3.0), pill search, quick actions, real temples with their own photos, browse by state/deity, crowd panel with data class/time/confidence ("simulated, not a live reading" for demo temples; honest empty state), trip-planner band, festivals, Narad ji, trust points (no ratings, reviews or user counts), For temples. Tamil headline sizes step down so long words fit phones. Stale crowd zones are now marked with a dashed tinted box instead of 80 % opacity (the opacity made muted text fail contrast).
- **App:** shared tokens give it the new colours; Newsreader/DM Sans (Noto Serif Devanagari/Tamil, Hind) chosen by the app's language; light headers; quieter cards, squared labels; home screen with the same credited photo, serif headline and a trip-planner card; date blocks light; brass no longer used as text.
- **Console:** not redesigned (founder's instruction). It shares the tokens and `@mds/ui-web`, so it already shows the new colours, smaller corners and 1 px inputs; its fonts stay as they were until its own part.
- **Checked:** screenshots of the home page at desktop 1440, tablet 820 and phone 390 in English, Hindi and Tamil, light and dark; no horizontal overflow; menu panel on tablet and phone. Photos from Wikimedia cannot load in Claude's workspace (network rule), so the photo itself was checked by URL (same Commons path rule as the existing temple photos), not on screen.
- **Tests:** format, lint, typecheck clean; unit 248 passed (design-tokens 74 incl. contrast for every theme, i18n 11); integration 148 passed; E2E 63 of 64 locally with the 5 first-run failures fixed (footer repeated a sentence and a link, one link needed an underline, phone tests now open the menu, stale-zone contrast); the remaining local failure is the workspace blocking Wikimedia (a console "tunnel failed" error), which CI does not have. E2E updated for the new headline and header (`mainNav` helper).
- **Next:** part 2 — temple discovery, temple pages, sign-in, booking and passes.

### 2026-12-10 — Paid darshan with Razorpay, test mode (ADR-047)
- **Built:** prices on darshan types (demo temples only for now); paying for a hold through Razorpay Checkout on the website and, in the app, in the phone's browser and back; the booking is made only after the server verifies Razorpay's signature (or its signed webhook if the browser closed), exactly once. Automatic refunds for cancelled paid bookings, payments that arrive too late, and duplicate payments (outbox, retried). Prices on the temple and booking pages, total and "test payment" note, paid/refunded on the booking page; console price field and a Paid column. Without Razorpay keys nothing pretends to take payment. Demo Ganesh Mandir has "Special Darshan (paid)" at ₹100. Migration `0016_paid_darshan`.
- **Tests:** 9 integration tests against a fake Razorpay (prices and 402 for unpaid holds, happy path once with repeats and webhook, forged signatures and other people's orders, webhook-only booking after a failed attempt, late payment refunded, cancellation refunded, app payment page and signed callback, demo-only prices in the database, no keys = off); unit (signatures with a known vector, rupee formatting, env: test keys only); E2E (prices, total, test note, payment off without keys; desktop and phone).
- **Founder:** create a free Razorpay account and add the 3 test values in Render (`DEPLOY_FREE.md` → "paid darshan"). Real test-mode payments have not been run yet (no keys). Live payments need your approval later (KYC, legal review, the temple's own account).

### 2026-12-09 — Fix: sign-in broken on the live site
- After the AUTH_BASE_URL fix (PR #46) the API's auth address became `WEB_URL/backend`; Better Auth routes by that address's path, so it expected `/backend/v1/auth/*` while requests arrive at `/v1/auth/*`, and every sign-in (email code and Google) failed. Better Auth now gets the origin only, and Google's redirect address is set explicitly to `WEB_URL/backend/v1/auth/callback/google` (used for both the authorisation and the token exchange).
- Regression test with a production-style `/backend` address (email sign-in, Google redirect address in both steps, app start address); it fails on the old code and passes now.

### 2026-12-09 — Pilot readiness: temple permissions, "For temples" page, pilot kit (ADR-046)
- **Temple permissions:** platform admins record a temple's written permission in the console (*Temples → Permissions*: who signed, role, date, end date, where the letter is kept). Online booking for a real temple can be switched on only while a booking permission is active; the database refuses anything else, and new bookings stop by themselves when it expires. Records are never edited or deleted (revoke with a reason). Temples can no longer be created as "bookings on this platform" directly. Migration `0015_pilot_readiness`.
- **"For temples" page** on the website (`/for-temples`, English/Hindi/Tamil, footer link, sitemap): what a temple gets, how a pilot works, our commitments, and a request form. Requests go to the console's new *Temple requests* page and platform admins get an email. Privacy notice updated.
- **Pilot kit:** `docs/PILOT_GUIDE.md` (staff guide and checklist) and a one-page handout PDF (`docs/pilot-kit/`).
- **Tests:** integration 5 new (database and API refuse NATIVE without permission, demo stays demo, records kept, last permission protected, expiry stops holds, join requests with consent/honeypot/limit and staff tracking); E2E new journey (request on the website in English, Hindi and Tamil → email → console tracking → information-only temple → permission → booking on → revoke refused → off → revoke), desktop and phone, accessibility checks.
- **Founder:** Hindi/Tamil wording of the new page joins the native-speaker review. Google sign-in is still paused (see 2026-12-08).
- **Next:** Razorpay payments in test mode for demo temples.

### 2026-12-08 — "Continue with Google" sign-in, website and app (ADR-045)
- **Built:** Google sign-in beside email codes (still the backup). Only name and email are kept (no photo, no Google tokens stored). A Google login with the same email as an existing account signs into that account. Website: button on the sign-in page, returns to where you were. App: opens Google in the phone's browser and comes back to the app (one-time code + secret verifier). The button is **hidden until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set in Render**; steps in `DEPLOY_FREE.md`.
- **API:** `GET /v1/sign-in/options`, `GET /v1/sign-in/google/mobile`, `…/finish`, `POST …/exchange`; Better Auth Google provider and callback at `<website>/backend/v1/auth/callback/google`; English, Hindi and Tamil strings.
- **Tests:** 10 new integration tests (new user, linking to an email-code account, forged state refused, app code works once and only with its verifier, error return, no keys = hidden and 404), env tests, app helper tests, an E2E check that the button is hidden without keys. Lint, typecheck, format, unit, 132/132 integration and the E2E suite pass (one known-flaky festival test passed on re-run).
- **Founder:** create the free Google keys and add them in Render (`DEPLOY_FREE.md` → "Continue with Google"). Not yet tried against real Google, because no keys exist yet.
- **Test app:** `android-test-4` (link in the release list).
- 2026-12-09 fix: the Render start script no longer sets AUTH_BASE_URL to the API's own address (it sent Google the wrong redirect address); it now defaults to the website's /backend.
- 2026-12-09 fix: the website now asks for the Google setting on every visit (it was cached for 5 minutes, so the button did not appear right after the keys were added).

### 2026-12-07 — Trip planner, "Best time to visit" pages, Narad ji plans trips (ADR-044)
- **Trip planner** (website `/trip-planner` en/hi/ta, app "Plan a pilgrimage"): choose up to 5 temples and dates → shortest travel order, day by day, rough road distance/time (travel day for long legs, train/flight suggested), opening hours, calmer hours with their data label, festival crowd warnings, closures moved to an open day, and how to book (slot buttons for temples bookable here, official site otherwise). Linked from the menu, home, every temple page ("Add to a trip") and Narad ji.
- **Best time to visit** page for every temple (`/temples/{slug}/best-time-to-visit`, en/hi/ta; app screen): opening hours, calmest/busiest hours and weekday averages where crowd data exists (labelled), calmest hours of the next days from the forecast, busiest festival days of the next 12 months, temple tips; FAQ structured data, hreflang and sitemap for Google. Real temples have no crowd data yet, and the page says so instead of guessing.
- **Narad ji:** understands trip questions with several temples and dates in English, Hindi, Hinglish and Tamil and answers day by day with buttons (full plan, book, official site); best-time answers add busy festival days, timings and the best-time page. Aliases for the 18 new temples. Still rule-based, grounded; it does not complete bookings itself.
- Website now sends only the page language's messages to the browser (no catalogues in JavaScript) — keeps the 300 KB budget.
- Tests: unit (planning rules 8, Narad trip 6, all packages), integration 122 (new: planner order/days/labels, demo slots and simulated labels, long journeys, closures, bad requests, best time real vs demo, Narad trips in English/Hindi, best-time answer), E2E 57 (new: planner journey with booking, Hindi plan, best-time pages with accessibility checks and noindex for demo, Narad → full plan); checkin-m5 flaky once, passes on re-run.

### 2026-12-07 — 18 more real temples (33 in total)
- Chosen from the founder's footfall spreadsheets: the busiest and best-known temples not yet listed whose official website could be identified. Ram Janmabhoomi (Ayodhya), Baidyanath Dham, Kedarnath, Badrinath, Omkareshwar, Trimbakeshwar, Srisailam, Padmanabhaswamy, Srirangam, Kanaka Durga, Dakshineswar, Tulja Bhavani, Akshardham (Delhi), Ambaji, Shrinathji (Nathdwara), Vitthal Rukmini (Pandharpur), Yadadri, Palani (`apps/api/src/cli/more-temples.ts`).
- **Not verified by the founder or the temples:** every page's sources say "Researched by the Mandir Darshan Seva team from public sources; not yet verified", and the review comment records it. Timings only where an official page states them (Akshardham; Omkareshwar note); otherwise the page points to the official website.
- Link-out only: Ram Mandir, Omkareshwar and Srisailam are EXTERNAL_OFFICIAL (their own sites issue passes); the rest INFO_ONLY.
- No photos yet for the new 18 (each needs a licensed photo checked by eye); cards show the Om placeholder.
- Left out on purpose: Golden Temple (Sikh gurdwara) and Mahabodhi (Buddhist) — not Hindu mandirs; temples whose official website could not be confirmed (e.g. Khatu Shyam, Salasar Balaji, Krishna Janmabhoomi, Kalighat, Kollur Mookambika, where fake sites exist).
- Seeds run on deploy, so they go live with the next Render deploy. Tests: seed integration (all 33 publish through the review workflow with provenance), full integration 112, unit, E2E 51 passed.

### 2026-12-07 — App matches the website (design, sections, booking, festivals, Narad ji)
- **Photos now load in the Android app:** Wikimedia refuses image requests without a descriptive User-Agent; the app now sends one (`lib/images.ts`).
- **Temple screen in sections:** Book darshan + Ask Narad ji buttons under the hero, then section tabs About · Book darshan · Crowd · Timings · Rules & dress code; About holds visiting tips and fold-open Getting there (with Google Maps and entry gates), Facilities, Accessibility, Sources.
- **Booking:** step bar, brown slot card, − / + people counter, hold countdown with a bar; step 3 on the pass after confirming.
- **My bookings:** Upcoming/Past tabs, ticket cards (date block, dashed tear line, "Starts in"); booking screen with a ticket header, "Starts in" and Get directions.
- **Temples list:** deity chips and crowd pills (fresh readings only, with source and age).
- **Festivals:** year → month tabs with counts → monthly calendar (today marked) → tap a festival for details; month list.
- **Narad ji:** chat screen (centred welcome and suggestions, bubbles, avatar, pinned composer with send), text-size buttons removed, lighter text sizes.
- Phone-sized type: hero 25 pt, headings 24/19/17.
- **Android test build:** `.github/workflows/android-apk.yml` (Actions → "Android test app (APK)") publishes an installable test APK as a pre-release.
- Tests: app typecheck, lint, unit 7, Android bundle; app E2E (booking, offline pass, scanner, family) passing.
### 2026-12-07 — Narad ji as a chat, smarter festival answers, calendar-style festivals page
- **Narad ji page** rebuilt like a chat app: centred welcome with suggestion cards, your messages on the right, Narad ji's on the left with an avatar, a composer pinned to the bottom (text, voice, send), Start again; lighter body font for answers (Hind, normal weight). The text-size buttons were removed (founder); the "Ask Narad ji" button sits bottom-right.
- **Narad ji understands more:** months in English, Hindi and Tamil ("festivals in October 2027", "अगले महीने के त्योहार", "இந்த மாதம்") → every festival that month with date and weekday; "may I…" is not taken for May; a festival word inside a temple's name ("Demo Ganesh Mandir") no longer triggers festival answers; when a temple has not given timings, the official website is offered. Still rule-based and grounded in verified data (ADR-040).
- **Festivals page:** year switch → month buttons with festival counts → a monthly calendar (Sunday-first, today marked, festivals on their days, multi-day festivals on each day) → click a festival for its full details (date, meaning, busy temples, source); month list beside the calendar and the next festival.
- Tests: Narad unit 17 (new month rules), assistant/calendar integration 10, full E2E updated (calendar navigation, month question) — all passing.
### 2026-12-07 — Journeys and polish (booking, my bookings, temples list, home)
- **Booking:** step bar (People → Names → Your pass), brown slot card, large − / + people counter (still a number field), hold countdown with a draining bar, bigger confirm button; the booking page after confirming shows step 3.
- **Booking page and My bookings:** ticket-style cards (date block, dashed tear line, "Starts in …", View pass), Upcoming/Past switch, loading skeleton, friendly empty state; booking page as a ticket (brown header, reference, people, Get directions) beside the QR pass.
- **Temples list:** deity quick-filter chips, Grid/List switch, Clear filters, crowd pill on every card (warning colour in words + where it comes from + age; shown only for a fresh reading, cached 1 min), cards lift on hover (not with reduced motion), illustrated empty state.
- "Ask Narad ji" button moved to the bottom-right (founder).
- **Home:** How it works (3 steps), Crowd now at temples (only fresh readings), Festivals this week band.
- New strings in en/hi/ta.

### 2026-12-07 — Temple pages in sections (founder's blueprint)
- Every temple page: hero (name, deities, quick buttons Book darshan / Crowd right now), then a section bar — **About · Book darshan (or Booking) · Crowd · Timings · Rules & dress code** — and only the chosen section shows (`?tab=…`, shareable, works without JavaScript, keeps scroll position). About also holds visiting tips, festivals at the temple and nearby temples.
- Side column of fold-open cards (native `<details>`): Getting there (open), Facilities, Accessibility, Official links, Sources, Entry gates.
- New strings in en/hi/ta. E2E updated to open sections (`openTempleTab`); full E2E 51 passed incl. axe.
### 2026-12-07 — Full-width dashboard layout (founder's sketch)
- Website header across the full width: name on the left; Temples, Festivals, My bookings (icons, current page marked); a globe **language menu** (English / हिन्दी / தமிழ்) and a round **account menu** (sign in, or account, my bookings, sign out). Sticky on scroll. Menus close on Escape/outside click and report their state to screen readers.
- Pages use the full width (up to 1536 px) instead of a narrow centred column; home opens with a large rounded hero panel holding the search; temple lists show 4 columns on wide screens.
- "Ask Narad ji" is a round button at the bottom-left of every page (opens Narad ji with the temple chosen on a temple page; hidden on Narad ji's page).
- Tests: E2E updated for the menus (and two date/markup-sensitive locators made exact); full E2E 51 passed, lint, typecheck, format clean.
### 2026-12-07 — Design v1 "Warm & vibrant" (website + console)
- Founder chose direction B of three mockups. New tokens (brand brown, saffron accent, cream; primary #B83D0B), Baloo 2 / Hind / Noto Sans Tamil fonts self-hosted, rounder cards and buttons with warm shadows (`DESIGN_SYSTEM.md` v1).
- App (2026-12-07, later): brown headers, Baloo 2 / Hind fonts (only the 7 weights used are bundled), brand hero on the temples list and temple screens with saffron deity pills, rounder cards with warm shadows, larger buttons and inputs, temple placeholder art. Tests: app typecheck, lint, unit 7; Android bundle; full E2E 51 passed (incl. the app's booking, offline pass and scanner journeys).
- Website: brown header and footer, new home hero with overlapping search card, "Browse by deity" tiles (en/hi/ta), saffron Narad ji band, restyled temple cards, temple page hero card; every page picks up the new cards, buttons, inputs and headings. Console shares the tokens and fonts.
### 2026-12-06 — Backup drill green; production migration fix
- First nightly backup runs exposed three drill bugs (missing PostGIS 18 image tag, PostGIS's own `spatial_ref_sys` counted as "not empty", `tee` hiding failures) and a weak RLS check. Fixed in PRs #28–#30: the manifest now records RLS policies/tables at backup time and the drill requires exactly those back; `pg_restore` no longer stops at the first harmless error. Drill passed on production data (41 tables, 18,803 rows).
- Passphrase guard: gpg reads only the first line of a passphrase, so the scripts now refuse a multi-line or short (<20 chars) `BACKUP_PASSPHRASE`.
- The drill also showed production had **no RLS policies and no `saved_attendees` table**: migration 0014 failed on Neon (`permission denied to set parameter "app.temple_id"` — a function-level SET clause needs superuser), so Render deploys since PR #27 stopped at the migrate step and the old version kept serving. Fixed in PR #31 and verified on production by the next drill (26 policies, 42 tables) (`set_config` inside plpgsql; 0014 edited in place because it never applied in production). CI now applies every migration as a non-superuser with CREATEROLE on a fresh database. Tests: integration 112/112, E2E green (one flaky gate-page run passed on re-run), non-superuser migrate → 26 policies.
### 2026-12-06 — Production hardening (ADR-043)
- **Temple data isolation in the database:** row-level security on all 26 temple tables; every temple-workspace request runs in one transaction as the plain role `mds_tenant` with its temple set, so PostgreSQL itself hides and refuses other temples' rows. System status shows whether it is active. Migration `0014_saved_attendees_rls`.
- **Content Security Policy with a per-response nonce** on website and console (no more `'unsafe-inline'` scripts); pages render per request, temple data stays cached.
- **Error reporting (Sentry, free, off until a DSN is set):** API 5xx, failed background jobs, website/console rendering errors; nothing personal is sent (scrubber unit-tested).
- **Backups:** nightly encrypted dump kept 30 days + automatic recovery drill (`backup.yml`, `scripts/backup/`, `BACKUP_RESTORE.md`); drill run here: 42 tables, 18,211 rows restored and verified; wrong passphrase and non-empty target refused.
- **Forecast ranges calibrated** on an unseen week: demo temples 65 % → 87–94 % of hours inside the range.
- **Saved family members:** up to 12 per account (name and age group); website account page and booking page (one-tap fill, opt-in "save new names"), app account and booking screens; export and deletion include them.
- Fixed: console invitation links could carry the token twice after sign-in (now reads exactly one).
- Tests: unit (API 99, Python 7, all packages), integration 112 (new: RLS confinement and refusal, workspace requests through the scoped transaction, saved family members), E2E (new: family members on the account and booking pages; CSP nonce per response on website and console), backup drill — all passing; lint, typecheck, format, actionlint, shellcheck clean.

### 2026-12-06 — R3: crowd intelligence v2 (forecasts, vigilance alerts, counter devices)
- **Warning scale (ADR-042):** Green / Yellow / Orange / Red, as used by India's weather and disaster services, always with words and a shape; new design tokens with contrast tests. Each zone now carries its colour; per-temple alert thresholds in crowd settings.
- **Forecasts:** Python forecaster (`services/intelligence/src/mds_intelligence/forecast`) — weekday × hour baseline, recent level, festival factors, 80 % ranges, 14 days hourly, back-tested every run. Hourly GitHub Actions workflow `forecast.yml` (needs the `FORECAST_DATABASE_URL` secret; skips without it). API `GET /v1/catalog/temples/{slug}/crowd/forecast`, console `…/crowd/forecast` and `…/crowd/model-runs`; status page lists the forecaster. Migration `0013_crowd_v2` (forecasts, model runs, alerts, counter keys; provenance triggers).
- **Alerts:** rising/easing crowds, festival peaks (7 days ahead), forecast peaks (3 days ahead); live on the temple page, in `status` and the live stream; console Today and Crowd pages with *Mark as seen*; push to devotees booked that day (en/hi/ta), rate-limited.
- **Counter devices:** keys created and revoked in the console (shown once, hash stored), `POST /v1/ingest/crowd`, per-key rate limit.
- **Recommendations v2** use the forecast and name the festival; reasons translated in Hindi and Tamil. **Narad ji** gives best times from the forecast with its accuracy and mentions crowd warnings.
- **Website:** crowd warnings banner, coloured gate tiles, *Crowd forecast* with day tabs, hourly bars with ranges, festival marks, a table view and the accuracy line (en/hi/ta). **Console:** alerts, crowd by gate, 14-day forecast grid, model monitoring table, counter-device keys, alert thresholds. **App:** warnings and a 3-day forecast on temple screens; alert pushes open the temple.
- Tests: unit — API 98 (new: vigilance, Narad forecast and warnings), Python 5, design tokens 68 (vigilance contrast), contracts 25; integration 109 (new 8: database guards, alert lifecycle with pushes and acknowledgement, simulated labelling, festival and forecast peaks with recommendations v2, counter keys, rate limit and permissions, and the real Python forecaster end to end); E2E 49 (new: forecast on the temple page in English and Hindi at desktop and phone size; staff report → live Red alert → acknowledged; forecast accuracy and counter key in the console; accessibility checks) — all passing; lint, typecheck, format clean.
- Founder: add the GitHub secret `FORECAST_DATABASE_URL` (steps in the R3 report). Hindi/Tamil wording joins the native-speaker review list.

### 2026-12-06 — R2 finished: Tamil and push notifications
- **Tamil (ADR-041):** website at `/ta` (492 messages), language links in each script, app language picker, festivals in Tamil (29 names and descriptions, temple notes), Narad ji understands and answers Tamil (Tamil keywords as word stems; temple names like திருப்பதி, மீனாட்சி, ராமேஸ்வரம்), Tamil darshan names and temple texts in the console (fallback to English). Migration `0011_tamil`.
- **Push notifications (ADR-041):** `POST /v1/me/push-devices` (+ `/unregister`), Expo push sender, notifications for booking confirmed/cancelled, a reminder within 24 h of the darshan, and waitlist offers, in the phone's language; uninstalled phones forgotten; devices removed with the account and listed in the data export. App: *Account → Booking notifications* (only where push can work), tap opens the booking. Migration `0012_push_notifications`.
- Also fixed on the live site this week: cache connection (10 s timeout, IPv4, start-up connection check) — the real cause was a mistyped port in Render.
- Tests: unit — API 91, i18n 10 (Tamil coverage), others unchanged; integration 101 (new: push 4; Narad ji and calendar in Tamil); E2E 46 (new: Tamil website journey; app switches to Tamil and hides notifications on the web) — all passing; lint, typecheck, format clean.
- Founder: Tamil native-speaker review; Expo project id + Firebase key for Android push (steps in `MOBILE.md`).

### 2026-12-05 — R3: festival calendar and Narad ji
- **Festival calendar (ADR-039):** 87 researched dates (29 festivals × 2026–2028) with how each date was obtained (panchang / announced / expected), source and checked date; linked to the temples where they matter most. API `GET /v1/catalog/festivals`; website `/festivals` (+ Hindi), home "Upcoming festivals", temple pages "Festivals at this temple"; app "Festivals" tab. Loaded by `db:seed:festivals` (start script runs it once per commit).
- **Narad ji (ADR-040):** `POST /v1/assistant/ask`, rule-based understanding (English, Hindi, Hinglish), answers only from verified content, labelled crowd data and the calendar, with sources; says when it does not know. Website `/narad` built for elderly visitors (text size, big buttons, read aloud, speak your question), floating "Ask Narad ji" button on home, festival and temple pages; app "Narad ji" tab with read aloud and a button on temple screens.
- Tests: API unit 86 (12 new: understanding, composing, honesty rules), integration 97 (new: festival calendar 4, Narad ji 6), E2E 44 (new: festivals + Narad ji, desktop and phone, with accessibility checks) — all passing; lint, typecheck, format clean.
- Founder: nothing needed for this step. Hindi wording is in the native-speaker review list.

### 2026-12-04 — Free hosting without a card
- Founder has no card for Oracle Cloud → new free, no-card setup: Neon + Upstash + Render (API) + Vercel (website, console) + Brevo (email). `render.yaml`, `apps/*/vercel.json`, `docs/DEPLOY_FREE.md` (step by step), ADR-038.
- Code: Brevo email over HTTPS; `/backend` pass-through so cookies stay first-party; optional site password; heartbeat spacing; start script that migrates and loads content once per commit; any long signing secret accepted (hashed to a seed).
- Tests: API unit 73 (new: Brevo sender, free-hosting env), the whole desktop E2E suite (23) run with the website and console calling the API through `/backend`; start script run against a fresh database (migrations, admin, 18 temples with 15 photos, ready); site password checked (401 without, 200 with).
- Founder: follow `DEPLOY_FREE.md` (about 30 minutes).

### 2026-12-04 — R2: staff scanner in the app (offline-tolerant)
- App: *Scan passes at the gate* for gate roles: camera QR or typed reference; online the server decides; offline the app verifies the pass signature with downloaded keys and checks the downloaded list (no names), admits locally, queues admissions with idempotency keys and sends them when the network returns; refusals are listed (ADR-037).
- API: `GET /v1/temples/{id}/check-ins/offline-pack` (today/tomorrow, audited); `PASS_IMPLICIT_ASSERTION` shared in contracts.
- Tests: integration (pack contents, no names, keys verify a real pass, date limits, role checks, audit); app unit tests (PASETO official vector, Node-signed pass, offline rules); E2E (admin admits 1 online, goes offline, verifies the QR on the phone, admits 2, comes back online, sync → server shows 3 admitted).

### 2026-12-04 — R2: mobile app (devotee)
- New `apps/mobile` (Expo SDK 58): temple search and pages (photo, crowd with data class/time/confidence, timings, rules, official link-out), booking with hold countdown and attendees, waitlist, My bookings, booking detail with the QR pass saved on the phone for offline use, account (language, sign out, in-app account deletion). English and Hindi. Original app icon. See `docs/MOBILE.md`, ADR-036.
- API: Better Auth bearer plugin (signed tokens) for the app; `set-auth-token` exposed to browsers. Formatting helpers moved to `@mds/i18n` (shared by web and app).
- Tests: integration (mobile session: sign in without cookies or Origin, token works for reads and writes, altered/unsigned tokens refused, sign-out revokes); mobile typecheck/lint/unit; Android + iOS Hermes bundles compile; E2E runs the app's web build at phone size: browse → sign in → book → QR → pass opens offline → Hindi.
- Founder steps (no cost): try it in Expo Go, or build an Android `.apk` with a free Expo account (`docs/MOBILE.md`). Store publishing needs approval (fees).

### 2026-12-04 — R2: waitlist
- Devotees can join the waitlist of a full slot (website: *Join waitlist* on full slots, the booking page offers it when a slot fills up, *My bookings* lists entries with position, offers and *Leave waitlist*). Freed places are offered in joining order as a 30-minute hold plus an email link that opens the booking with the places already held (ADR-035).
- API: `POST /v1/waitlist`, `GET /v1/me/waitlist`, `POST /v1/waitlist/{id}/leave`; worker step after the hold sweep; `waitlist.offered` email via the outbox; export and account deletion cover the waitlist. Migration `0009_waitlist.sql` (hand-reviewed checks and partial unique index). New error codes `SLOT_HAS_PLACES`, `WAITLIST_LIMIT_REACHED`; env `WAITLIST_OFFER_SECONDS` (default 1800).
- Tests: integration (waitlist: order and offer by hold + email, booking through the offer, expiry and passing on, smaller group using what a larger cannot, leaving releases places, limits, offer cut-off, deletion and export, database checks); E2E desktop + mobile journey (join from a full slot → cancellation elsewhere → email → book with the held place), with accessibility checks.

### 2026-12-04 — R2: temple photos
- One freely licensed Wikimedia Commons photo for each of the 15 real temples (`apps/api/src/cli/real-temple-photos.ts`): author, licence and size read from the Commons API; each checked by eye (temple building; no deity close-ups or public figures). Credit and licence show under the photo and link to the Commons file page.
- `seed-temples` now adds photos: new temples are published with theirs; an already published temple with no photo gets one reviewed revision adding it (so the review server picks them up on the next deploy). Editors' drafts are never overwritten.
- Website: custom image loader (`apps/web/src/lib/image-loader.ts`) — the browser loads photos straight from Commons' thumbnailer at Commons' standard widths (330/500/960/1280), so our server never fetches remote images.
- Tests: web unit (loader) 3/3; integration 81/81 (new: photo on every real temple, photo added to an already published temple, idempotent); E2E 36/36; lint, typecheck, format clean. All 40 thumbnail URLs the site can request were loaded in a real browser.

### 2026-12-03 — M8 Staging release
**Audit of the running product (screenshots of every page, desktop and phone, English and Hindi) — found and fixed**
- Temple pages with crowd history scrolled sideways on phones (positioned elements escaped their scroll areas) → contained; E2E now checks a demo temple page at 320 px in both languages.
- Every signed-out page logged a failed request (401) in the browser console → session check that answers 200. Testing that fix found that session reads counted against the sign-in rate limit (people sharing a temple's Wi-Fi could appear signed out) → session reads exempted (test: 120 reads from one IP).
- Real temples listed a fictional demo temple as "Nearby, 0.0 km" → real and demo temples never mix in Nearby; browsing lists real temples first.
- Hindi pages showed state names and darshan type names in English → Hindi state names; type names follow the page language.
- No About, Privacy or Terms pages and no contact address → added in English and Hindi, linked from the footer and the sign-in page; contact address on the review site.
- The temple list's loading skeleton caused layout shift (CLS budget failure) → removed.
- Console: stale "added in the next milestone" text; the founder (platform admin) could not open any temple workspace for demos → `demo-access` CLI makes them admin of the demo temples (run by each deploy).

**Built**
- **Monitoring:** heartbeats from every background job, 5xx counter, `GET /v1/admin/system` and the console **System status** page (services with latency, jobs On time/Late/Not run, outgoing-message backlog and failures, server errors in 24 h, totals, version); scheduled **uptime + certificate check** workflow every 30 minutes (GitHub emails on failure).
- **Security (ASVS L2 self-review, `SECURITY_REVIEW.md`):** per-IP API rate limit (429 with Retry-After), defensive headers on all API responses, Content Security Policy and anti-framing on website and console, hourly deletion of expired sessions/codes/attempt counters; dependency audit (1 moderate build-tool finding, accepted).
- **Staging:** the review site is the staging environment (CD after CI, backups); deploy now sets the version, rate limit, contact address and demo access.
- **Demo:** `DEMO_SCRIPT.md` — a 15-minute walkthrough.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 25, design-tokens 56, api-client 1, i18n 7, api 70 (incl. rate-limit windows), console 5 → **164 passed**.
- Integration: **80 passed** — new: API security headers; status page for platform staff only, heartbeats and error count, no emails in it; retention removes expired sessions/codes/counters and keeps live sessions; demo access only for demo temples, idempotent; rate limit 429 with headers, health exempt; Nearby keeps demo and real apart; real temples listed first.
- E2E (Playwright + Chrome): **36 passed, no retries** — new M8 journey: no console errors for signed-out visitors, CSP and anti-framing headers, About/Privacy/Terms in English and Hindi with axe, privacy link on Hindi sign-in, System status page with axe, demo temple with simulated history at 320 px in both languages without sideways scrolling; reflow test extended to the new pages.

**Not done (needs the founder or paid services):** first real deploy (founder's setup steps), demo sign-off, independent penetration test and legal review before public launch, temple photos, external error tracking (Sentry) and managed secrets with paid hosting.

**Decisions:** ADR-034.

### 2026-12-03 — M7 Quality pass
**Built**
- **Hindi website:** every devotee page in Hindi at `/hi/…` (English stays at plain paths), a language switch in the header that keeps the page and filters, Hindi dates, `hreflang` alternates and a bilingual sitemap. Temple content stays English (marked `lang="en"`) until reviewed Hindi content exists. ~230 Hindi messages; tests ensure every website message has a Hindi version with matching placeholders.
- **Account rights (DPDP):** "My account" page — edit name, **Download my data** (JSON: profile, staff access, bookings with attendees), **Delete account** (type DELETE): upcoming bookings cancelled and places returned, holds released, attendee names removed, sessions ended, name/email erased; refused while the person has staff access. Migration `0008_account_deletion` (database CHECK keeps deleted rows anonymous).
- **Temple reports:** console Reports page — daily slots, places, bookings, people, cancellations, entries, no-shows, fill %, crowd reports and average reported wait (labelled Observed/Simulated), totals, **Download CSV**; up to 92 days; no personal data. New permission `reports.read`.
- **States:** error pages with retry on website and console, translated not-found pages, loading skeletons for temple pages, offline/back-online banner on both apps.
- **Performance and accessibility in CI:** budgets on the production build (JS ≤ 300 KB compressed, LCP ≤ 2.5 s, CLS ≤ 0.1; measured ≈ 165 KB, ≤ 0.3 s, ≈ 0), reflow at 320 px, skip-link keyboard check, Hindi axe scans. Audit notes in `ACCESSIBILITY_AUDIT.md`.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 25, design-tokens 56, api-client 1, i18n 7, api 69 (incl. report domain 4), console 5 → **163 passed**.
- Integration (real PostgreSQL + PostGIS + Valkey): **73 passed** — new: personal data export (own data only, download headers, sign-in required); account deletion (confirmation and origin check, places returned, holds released, names removed, idempotent responses dropped, identity erased, sessions gone, audited without email, same email can sign up afresh); started bookings kept; database refuses a "deleted" row that still identifies someone; deletion refused for temple and platform staff; daily report JSON and CSV, 92-day limit, no names, other temples and devotees forbidden; route-guard structure test updated.
- E2E (Playwright + Chrome): **35 passed** (desktop + mobile) — new M7 journey: switch to Hindi → Hindi temple page with English content marked → Hindi sign-in and booking → back to English on the same page → temple report and CSV → download my data → delete account → report shows the cancellation; plus budgets, 320 px reflow, skip link, Hindi 404 and offline banner, `/en/…` redirect; axe clean throughout.

**Not done in M7 (open):** native-speaker review of the Hindi wording; Hindi temple content; Hindi console; screen-reader walkthroughs on real devices (M8); service-worker offline caching (R2).

**Decisions:** ADR-033 (M7 decisions).

### 2026-12-03 — Private review site (infrastructure)
- Founder approved a private, password-protected review deployment on Oracle Cloud Always Free (₹0). Built `deploy/review/`: one app image for api/web/console, PostgreSQL 17 + PostGIS built for Arm, Valkey, Caddy (HTTPS, basic auth on website + console, `noindex` + `robots.txt` disallow everywhere), nightly `pg_dump` backups kept 14 days.
- `deploy.sh` is idempotent: installs Docker, opens ports, adds swap, generates server-only secrets once, builds, migrates, grants platform admin, loads real + demo temples, health-checks. `.github/workflows/deploy-review.yml` runs it after CI passes on `main` or by hand; skips until `DEPLOY_HOST` is set.
- API: new optional `WEB_INTERNAL_URL` so publish-time page refresh goes over the private network instead of through the review password.
- Email via the founder's Gmail app password (Resend Free can't verify a DuckDNS domain).
- Verified here: API started with production settings (Gmail-style SMTP URL, signing key, origins) and reported ready; seed CLIs ran under production settings; foreign-origin POST rejected (403); Swagger off; env unit tests (7) pass; `shellcheck` and `actionlint` clean. **Not verified here:** Docker image builds and HTTPS — this workspace has no Docker daemon, so the first real deploy is the test.

### 2026-12-03 — First real temples (15, founder-verified)
- Researched 15 major temples, checked each against its official website where it loaded (7 fully, 7 partly; Guruvayur's site did not load), and the founder verified the sheet the same day.
- Published through the normal content workflow by a new idempotent CLI, `pnpm --filter @mds/api db:seed:temples` (`apps/api/src/cli/real-temples.ts`): 10 `EXTERNAL_OFFICIAL` (link to the official booking site only) and 5 `INFO_ONLY` (Siddhivinayak, Jagannath Puri, Somnath, Dwarkadhish, Banke Bihari). Every section names its real source: the official page, or "checked by the team against public sources and verified by the founder". No photos yet (Wikimedia photos to be chosen).
- Open items: Vaishno Devi registration time limit (official page vs Dec 2025 news) is described without numbers until confirmed; Mahakaleshwar PIN 456006 and Sabarimala PIN 689713 to be confirmed on a field visit or by phone.
- Tests: new integration test publishes all 15, checks booking-mode link rules, official sources, no schedules, sitemap and search — **68 integration tests passing**; page rendering checked on the website.

### 2026-12-03 — M6 Crowd intelligence & operations
**Built**
- **Provenance in the database (migration 0007):** data sources (staff, check-ins, simulator); a simulator can exist only on a DEMO temple; every observation's class follows its source; snapshots and hourly statistics that touch a simulated source must be SIMULATED, and real-only ones can never claim to be (triggers); observations append-only and partitioned by month.
- **Crowd module:** staff observations (queue length, waiting minutes, crowd level 1–4; per gate or whole temple; up to 2 h late), snapshots recomputed on every observation — wait by Little's law from the queue and the live gate-scan rate (or the temple's nominal rate) as a range with confidence; levels from temple thresholds; fresher staff reports shown as observed; stale after the freshness limit, hidden after 6 h. Weekday × hour patterns rebuilt hourly by the worker. Rules-based slot suggestions (top 3, reasons, basis and data class, never full slots). Demo simulator (deterministic, idempotent, DEMO-only; live reading every 10 min). Operations dashboard. Public crowd, pattern, status and recommendation endpoints and a Server-Sent Events stream (Valkey pub/sub across processes; full state on every event).
- **Operations module:** booking pauses (per darshan type or whole temple, optional end; enforced on hold and confirm; shown in availability and live) and announcements (draft / publish / edit / withdraw, severity, schedule). Everything audited.
- **Website:** one live connection per temple page (polling fallback); "Crowd right now" with a provenance badge on every value (class in words, time, age, confidence, "Out of date"); usual-wait heatmap as an accessible table; "Suggested times on this day" with their basis; pause notices that hide Book buttons; announcements banner.
- **Console:** Today (tiles, crowd, pause/resume with confirmation, announcements showing), Crowd (record, current view, history, settings, demo simulation), Announcements.
- **Demo seed:** eight weeks of simulated crowd history and thresholds for the three fictional demo temples.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 25, design-tokens 56, api-client 1, i18n 3, api 64 (incl. estimator, patterns, recommendations, simulator 16), console 5 → **154 passed**.
- Integration (real PostgreSQL + PostGIS + Valkey): **67 passed** — new: database refuses simulated sources on real temples, mislabelled observations, untainted snapshots/statistics built from simulated sources, foreign sources and edits to observations; staff observations → estimates/levels with confidence, staleness after the freshness limit and hiding after 6 h, public view; validation and roles; simulator end to end (all SIMULATED, idempotent, pattern, recommendations by pattern vs booking load, refused on real temples); racing workers write one live tick; pauses block holds and confirmations with the reason, other types unaffected, audit; announcements lifecycle and ordering; dashboard; **SSE: full state on connect, pushed updates, complete again after reconnect, 404 before streaming**.
- E2E (Playwright + Chrome): **18 passed** — new M6 journey: devotee page shows an honest empty state → a late staff report arrives live with "Reported by temple staff" and its age → marked "Out of date" past the freshness limit → queue report shown live as an estimate with confidence → staff level replaces it → simulated history labelled "Simulated demo data" on the heatmap and suggestions → pause appears live and Book buttons disappear → resume → urgent announcement appears live → withdraw; axe WCAG 2.2 AA clean on every new page.

**Not built in M6 (planned later):** per-slot capacity override (date-level capacity exceptions from M3 cover it today), festival-separated statistics (needs the festival calendar, R2), authorised counter/partner feeds (R3), forecasts (R3).

**Decisions:** ADR-032 (M6 crowd & operations decisions).

### 2026-12-03 — M5 Ticketing & check-in
**Built**
- **Passes:** PASETO v4.public (Ed25519) tokens on Node's built-in crypto, matching the official test vectors; minimal claims (reference, party size, validity), with no personal data; key registry with rotation and revocation; `ticket:keygen` CLI; production requires a configured key.
- **API:** pass endpoint for the booking owner; QR pass as an inline image in confirmation emails; gate check-in: verify (no change) and admit (idempotent, row-locked, partial admissions), by QR or typed reference; results VALID / ALREADY_USED / CANCELLED / NO_SHOW / TOO_EARLY / TOO_LATE / WRONG_TEMPLE / INVALID / NOT_FOUND; every scan logged and admissions audited; gate list; no-show marking in the worker; admitted bookings can't be cancelled online.
- **Database (migration 0006):** `signing_keys`, `check_ins`, `NO_SHOW` status, trigger keeping `admitted` monotonic.
- **Website:** "Your entry pass" QR on the booking page (demo passes labelled), entry progress.
- **Console:** Scan passes page (camera via Barcode Detection API with jsQR fallback, manual reference, gate picker, admit N of remaining, session history), installable web manifest, "Entered" column and totals on Bookings.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 20, design-tokens 56, api-client 1, i18n 3, api 48 (incl. PASETO vectors), console 5 → **133 passed**.
- Integration (real PostgreSQL + PostGIS): **57 passed** — new: pass issuance (deterministic, no personal data, owner only) and email QR; partial admissions with idempotent replay; manual reference; already-used; too early/too late; cancelled; wrong temple (nothing revealed); forged, unknown-key, retired-key (accepted) and revoked-key (refused) passes; unknown gate; **20 simultaneous admissions from two staff → exactly one**; DB refuses over-admission and decreasing `admitted`; no-shows; role checks; **scan p95 13 ms** (target < 400 ms).
- E2E (Playwright + Chrome): **17 passed**, including the M5 journey: the QR pass is **read by the scanner through Chrome's fake camera** → admit 1 of 2 → second person by typed reference → rescan refused as already used; axe WCAG 2.2 AA clean.

**Decisions:** ADR-031 (M5 ticketing decisions).

### 2026-11-30 — M4 Booking
**Built**
- **API (booking module):** holds with a 10-minute timer (one per user per darshan type), confirmation with attendee names and age bands, cancellation up to the cut-off, per-user daily limit, group-size limit, idempotency keys on every unsafe request, lazy expiry plus a worker sweeper, booking confirmation and cancellation emails through the outbox (demo bookings clearly marked), owner-only booking reads, temple bookings list for staff, public single-slot endpoint. Audit events for confirmations and cancellations (no attendee names).
- **Database (migration 0005):** `booking_holds`, `bookings`, `booking_attendees` (deferred trigger: attendees = pax), `idempotency_keys`.
- **Website:** sign-in with an emailed code; Book buttons on available slots; booking page with party size, hold countdown, attendee form, confirm or release; booking confirmation page with cancel (with confirmation); My bookings (upcoming / past). Personal pages are not indexed.
- **Console:** Bookings page by date with reference search, totals and attendee names (admin, manager, ops officer, gate staff).
- **Load test:** `apps/api/scripts/load-booking.mjs`.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 20, design-tokens 56, api-client 1, i18n 3, api 44 (incl. booking policy 11), console 5 → **129 passed**.
- Integration (real PostgreSQL + PostGIS): **52 passed** — new: full hold → confirm → email → cancel flow; idempotent replay, key reuse refused, missing key refused; group size, expiry, hold replacement, release, daily limit, cut-off, started slots; **40 concurrent devotees on a 10-place slot → exactly 10 holds, never above capacity**; 20 concurrent retries of one request → one hold; DB refuses overbooking and attendee/pax mismatch; staff permissions; sign-in required.
- E2E (Playwright + Chrome): **16 passed**, including the M4 journey (slot → sign-in → hold → attendees → confirm → email → My bookings → console list → cancel) with axe WCAG 2.2 AA scans on every new page.
- Load: 200 devotees, one 120-place slot, ~170 holds/s sustained in the 2-vCPU sandbox → **zero overbooking, exact final counts, no server errors**. The 200 req/s target is to be re-verified on staging hardware (M8); see ADR-030 §10.

**Decisions:** ADR-030 (M4 booking decisions).

### 2026-11-29 — M3 Scheduling
**Built**
- **API (scheduling module):** darshan types (draft/active/inactive), weekly time windows on chosen weekdays with validity dates, date exceptions (closed, capacity %, custom timings), slot materialisation inside each change's transaction, flagged-slot review, daily roll-forward sweeper in the worker, public darshan types / calendar / per-day availability with remaining-capacity buckets. Audit events for every change.
- **Database (migration 0004):** `darshan_types`, `schedule_templates` (exclusion constraint against overlaps), `schedule_exceptions`, `slots`, `slot_inventory` (capacity CHECK constraints).
- **Console:** Schedule page (darshan types, create form), darshan type page (activate/deactivate with confirmation, weekly windows, special dates, slots by date with review flags, details form). Role-aware: viewers, ops officers and gate staff read; temple admins and managers manage.
- **Website:** "Darshan timings and availability" panel on NATIVE/DEMO temple pages: darshan type choice, date strip with day status, slots marked Available / Filling fast / Full; no counts.
- **Demo seed:** fictional schedules for the three demo temples (including a festival-capacity day and a closure).

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 20, design-tokens 56, api-client 1, i18n 3, api 33 (incl. 11 materialiser tests), console 5 → **118 passed**.
- Integration (real PostgreSQL + PostGIS): **48 passed** — new: slot generation on activation, **idempotent re-materialisation**, exceptions, **overlap refused by API and by the database exclusion constraint**, booked slots never deleted or shrunk (flagged instead), capacity CHECK, roll-forward after downtime, booking-mode rule, roles and tenant isolation, public availability buckets, demo seed schedules.
- E2E (Playwright + Chrome): **15 passed**, including the M3 journey (create type → windows → overlap refused → activate → closed day → slots table → public availability → deactivate) with axe WCAG 2.2 AA scans.

**Decisions:** ADR-029 (M3 scheduling decisions).

### 2026-11-29 — M2 Catalog & content
**Built**
- **API (catalog module):** versioned temple content with draft → review → publish workflow, four-eyes review, field-level validation incl. mandatory provenance and booking-mode rules; published projection with typo-tolerant search (pg_trgm), state/deity/booking-mode filters, geo "near" search (PostGIS), nearby temples, facets, sitemap; stable gate ids; audit events for every step; outbox event → website cache revalidation. `db:seed:demo` CLI publishes three clearly fictional demo temples through the real workflow.
- **Database (migration 0003):** `content_revisions`, `temple_profiles`, `temple_gates` with partial unique indexes, GiST and trigram indexes.
- **Website:** new home (search, browse by state, temples), `/temples` search with filters and pagination (works without JavaScript), temple profile pages (timings, rules, facilities, gates, accessibility, directions links, official links, sources, "Source · Last verified" under every section, Wikimedia photo credit, nearby temples, JSON-LD), demo banner, official-booking link-out for `EXTERNAL_OFFICIAL`, 404/error states, sitemap, robots, secure revalidation endpoint.
- **Console:** temple "Content" editor (all sections, save draft / submit / withdraw, review comments, field errors), platform content editing from the Temples list, "Content reviews" queue with field-by-field diff and approve / request changes.

**Tests run (all passing locally, fresh databases)**
- Unit: contracts 17, design-tokens 56, api-client 1, i18n 3, api 22, console 5 → **104 passed**.
- Integration (real PostgreSQL + PostGIS): **42 passed** — full workflow and audit sequence, superseding and stable gates, four-eyes, booking-mode rules, role and tenant restrictions, search (typo, filters, geo, paging, bad input), cache headers, demo seed (idempotent, excluded from sitemap).
- E2E (Playwright + Chrome): **14 passed**, including the M2 journey (onboard → editor drafts → validation errors → submit → reviewer diff → approve → public page with provenance and official link → search → platform edit → cache refresh) with axe WCAG 2.2 AA scans — zero violations.
- Lighthouse (mobile, demo temple page, production build): Performance 97, Accessibility 100, Best Practices 100; SEO 66 only because demo pages are intentionally `noindex`.

**Decisions:** ADR-028 (M2 catalog & content decisions).

### 2026-11-28 — M1 Identity, tenancy & audit
**Built**
- **API:** Better Auth email-OTP sign-in (hashed OTPs, attempt limit, IP-based rate limits), sessions in Postgres, sign-out; `GET/PATCH /v1/me`; global auth guard; temple- and platform-permission guards with `TempleScope`; temple onboarding (`/v1/admin/temples`); members, invitations (create/revoke/accept), role/status changes; append-only audit log with cursor paging (`/v1/temples/:id/audit`, `/v1/admin/audit`); transactional outbox + worker; invitation emails; `admin:bootstrap` CLI; origin check (CSRF); test mailbox.
- **Database (migrations 0001–0002):** users/sessions/accounts/verifications/rate_limits, temples, platform_roles, memberships, invitations, audit_log, outbox; triggers for append-only audit and "keep one active temple admin".
- **Contracts:** roles → permissions map, identity/tenancy/audit schemas. **Packages:** `@mds/i18n` (English catalogue), `@mds/ui-web` (accessible components).
- **Console:** sign-in (email → code), home with workspaces, temple switcher, members (invite, change role, suspend/reactivate, revoke), audit log, platform temples onboarding, platform audit log, invitation acceptance.

**Tests run (all passing locally)**
- Unit: contracts 10, design-tokens 56, api-client 1, i18n 3, api 15 → **85 passed**.
- Integration (real PostgreSQL + PostGIS + Redis-protocol cache): **35 passed** — OTP flow, hashed OTP storage, brute-force lockout, 429 rate limiting, CSRF origin rejection, sign-out, profile audit; onboarding, duplicate slug, non-admin forbidden; invitation accept/only-invited-email/one-time/revoke; role permissions; suspension removes access; last-admin protection; **cross-tenant isolation on every temple endpoint**; **every route guarded** (structural test); audit paging & append-only triggers; outbox rollback, exactly-once with concurrent dispatchers, retry/backoff/give-up, token redaction.
- E2E (Playwright + Chrome): **9 passed**, including the full M1 journey (platform onboarding → emailed invitation → accept → invite staff → last-admin guard → audit → sign-out) with axe WCAG 2.2 AA scans of every screen — zero violations.

**Decisions:** ADR-027 (M1 implementation decisions).

### 2026-11-28 — M0 Foundation
**Built**
- Monorepo: pnpm workspaces + Turborepo; strict TypeScript 6; ESLint (incl. module-boundary rules) + Prettier.
- `packages/contracts`: Zod schemas for provenance (`DataClass`, `provenanced()`, taint rule), RFC 9457 problem details + error codes, health, domain enums.
- `packages/design-tokens`: v0 colour/type/spacing/motion tokens → CSS variables (light/dark/high-contrast, reduced motion) + Tailwind v4 theme.
- `packages/api-client`: typed client generated from the API's OpenAPI document (openapi-typescript + openapi-fetch).
- `apps/api`: NestJS 12, zod-validated env config, Drizzle + postgres.js, Valkey/Redis client, `/v1/health/live` and `/v1/health/ready` (DB, PostGIS, cache), global Standard Schema validation, problem+json error filter, pino logs with request IDs and secret redaction, Swagger UI at `/v1/docs` (non-production), OpenAPI emission, first SQL migration (postgis, pg_trgm, unaccent, btree_gist, pgcrypto).
- `apps/web`, `apps/console`: Next.js 16 + Tailwind v4 + tokens, security headers (console: noindex, frame-deny, camera allowed for the future scanner), honest development-build home pages with a live API status indicator.
- `services/intelligence`: Python 3.12+/FastAPI skeleton (uv, ruff, pytest).
- `docker-compose.yml` (PostGIS 17-3.5, Valkey 8, Mailpit); GitHub Actions CI with 5 jobs: lint/typecheck/unit/build + OpenAPI drift check, integration, E2E + accessibility, Python, secret scan.

**Tests run (all passing, local workspace)**
- Unit: contracts 6, design-tokens 56 (incl. WCAG 2.2 AA contrast for every text token in 3 themes), api-client 1, api 6 → **69 passed**.
- Integration (real PostgreSQL 16 + PostGIS 3.4 + Redis-protocol cache): **7 passed** (migrations idempotent, health ready, request-id propagation, problem+json 404, no x-powered-by, readiness 503 when cache down).
- E2E (Playwright with Chrome, desktop + mobile): **8 passed**, including axe WCAG 2.2 AA scans with zero violations on web and console.
- Python: ruff clean, pytest **1 passed**. Lint, typecheck, format check and production builds clean for all workspaces. OpenAPI generation is deterministic.

**CI on GitHub (PR #1):** all 5 jobs passed on the first run — lint/typecheck/unit/build + OpenAPI drift, integration (PostGIS 17-3.5 + Valkey 8 containers), E2E + accessibility, Python, secret scan. Merged to `main`.

**Next:** M1 — identity (Better Auth email OTP), tenancy & roles, audit log, outbox.

### 2026-11-28 — Zero-cost constraint
- Founder asked to spend ₹0 in the initial stage. Checked current free tiers and added `COST_PLAN.md`. Updated ADR-021 and OD-05/OD-06. The software stack is unchanged (all open source). Hosting and email move to free tiers, and SMS OTP is deferred.

### 2026-11-28 — Stage 1–4 foundation drafts
**Done**
- Analysed all project sources: project brief, startup idea doc, business plan, competitor sheet (15 platforms), two footfall sheets (49 and 70 temples).
- Researched current stable versions and constraints (Next.js 16.x, NestJS 12, Expo SDK 58 / RN 0.88, Prisma 7 / Drizzle 0.45 & 1.0 RC, Valkey vs Redis licensing, Better Auth, Google Maps India pricing, TRAI DLT, DPDP Rules 2025 timeline) and market reality (TTD, Sabarimala, Guruvayur official systems).
- Wrote: PRODUCT_REQUIREMENTS, COMPETITIVE_LANDSCAPE, USER_STORIES, ARCHITECTURE_DECISIONS (25 ADRs, all PROPOSED), HLD, LLD (core algorithms), DATABASE_DESIGN, API_SPECIFICATION, SECURITY_DESIGN, DESIGN_SYSTEM (direction), IMPLEMENTATION_ROADMAP, OPEN_DECISIONS, CLAUDE.md.

**Tests:** n/a (no code).

**Next:** on approval → M0 Foundation (see IMPLEMENTATION_ROADMAP §3).

## Status board
| Milestone | Status | Tests |
|---|---|---|
| M0 Foundation | ✅ Done — merged (PR #1), CI green | 69 unit, 7 integration, 8 E2E, 1 Python — all passing |
| M1 Identity, tenancy, audit | ✅ Done (PR #2) | 85 unit, 35 integration, 9 E2E — all passing |
| M2 Catalog & content | ✅ Done (PR #3) | 104 unit, 42 integration, 14 E2E — all passing |
| M3 Scheduling | ✅ Done (PR #4) | 118 unit, 48 integration, 15 E2E — all passing |
| M4 Booking | ✅ Done (PR #5) | 129 unit, 52 integration, 16 E2E, load test (zero overbooking) |
| M5 Ticketing | ✅ Done (PR #6) | 133 unit, 57 integration, 17 E2E — all passing |
| M6 Crowd v1 & ops | ✅ Done (PR #7) | 154 unit, 67 integration, 18 E2E — all passing |
| M7 Quality pass | ✅ Done (PR #11) | 163 unit, 73 integration, 35 E2E (incl. budgets) — all passing |
| M8 Staging release | ✅ Done (PR #12) — founder demo sign-off pending | 164 unit, 80 integration, 36 E2E — all passing |
| R2 Temple photos | ✅ Done (PR #13) | integration 81, E2E 36 — all passing |
| R2 Waitlist | ✅ Done (PR #14) | integration 85, E2E 38 — all passing |
| R2 Mobile app (devotee) | ✅ Done (PR #15) — device check + store publishing pending (founder) | integration 86, app unit, native bundles, E2E 39 — all passing |
| R2 Staff scanner, offline-tolerant | ✅ Done (PR #16) | integration 87, app unit 7, E2E 40 — all passing |
| R2 Push notifications | ✅ Built — reaches phones once the founder adds the Expo project id and Firebase key | integration 101, E2E 46 — all passing |
| R2 Regional language (+1): Tamil | ✅ Done — native-speaker review pending | i18n 10, integration 101, E2E 46 — all passing |
| R3 Festival calendar 2026–2028 | ✅ Done | integration 97, E2E 44 — all passing |
| R3 Narad ji assistant | ✅ Done | unit 86, integration 97, E2E 44 — all passing |
