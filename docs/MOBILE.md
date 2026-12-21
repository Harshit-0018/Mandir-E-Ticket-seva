# Mobile app (R2) — Android and iOS

`apps/mobile` is the Expo app (SDK 58, Expo Router, TypeScript). It uses the same API, contracts, design
tokens and English/Hindi text as the website (ADR-005, ADR-036).

## What it does today
- **Temples:** search, temple page with photo and credit, crowd now (every value labelled with its data
  class, time and confidence — never shown as live unless observed), timings, rules, official booking link
  for `EXTERNAL_OFFICIAL` temples.
- **Booking (NATIVE and DEMO temples):** pick a day and slot → sign in with an emailed code → hold places
  (countdown) → name the people → confirm. Full slots: join the waitlist; offers open with the places held.
- **My bookings:** upcoming/past, waitlist (position, offer, leave), booking detail with the **QR entry pass**.
  Passes are saved on the phone, so they open at the gate **without internet**; signing out removes them.
- **Account:** language (English/हिन्दी/தமிழ், follows the phone at first), sign out, **delete account in the app**
  (required by app stores), links to About/Privacy/Terms.

- **Temple staff (gate roles):** *Account → Scan passes at the gate*: camera or typed reference; online the
  server decides; **download today's list** (no names) and the app keeps checking passes when the network
  drops, queues the admissions and sends them when it returns (ADR-037).

- **Narad ji** tab: ask about any temple (typed, or with the keyboard microphone), adjustable large text,
  big buttons, answers read aloud (`expo-speech`), sources shown; "Ask Narad ji about this temple" on temple screens.
- **Festivals** tab: 2026–2028 calendar with date basis, crowd warning, temples and source.

- **Booking notifications** (*Account*, ADR-041): confirmed, cancelled, a reminder within 24 h of the darshan,
  waitlist offers — in the app's language; tapping opens the booking. Shown only in phone builds that have the
  Expo project id; never on the web.

## Switch on push notifications (founder, free, about 20 minutes)
1. **Expo:** project `mandir-darshan-seva` created; its Project ID is in `app.json` (`extra.eas.projectId`).
2. **Firebase (Android delivery, free):** console.firebase.google.com → *Add project* → *Add app → Android*,
   package `com.mandirdarshanseva.app` → download **google-services.json**.
3. GitHub → repository → *Settings → Secrets and variables → Actions* → new secret `GOOGLE_SERVICES_JSON` with the
   file's whole text. The "Android test app (APK)" workflow writes it into the build (never committed). For EAS
   builds instead, add a **file** environment variable `GOOGLE_SERVICES_JSON` in expo.dev.
4. **Connect Expo to Firebase (no tools to install):** Firebase → ⚙ *Project settings* → *Service accounts* →
   **Generate new private key**. GitHub → *Settings → Secrets and variables → Actions*: secret
   `FCM_SERVICE_ACCOUNT_JSON` = that file's whole text, and secret `EXPO_TOKEN` = a token from expo.dev → *Account
   settings → Access tokens*. Then *Actions → "Set up push notifications (Expo + Firebase)" → Run workflow*
   (`scripts/expo/setup-push.mjs`; no keystore needed for push). Never paste these files into chat.
5. Run the "Android test app (APK)" workflow (or an EAS build). Install it, sign in, *Account → Turn on notifications*, book a demo darshan:
   the notification arrives in a few seconds.
iPhone notifications need the paid Apple Developer account — waits for founder approval.

## Darshan Day (ADR-069)

For a confirmed visit today in India, open Home or My Bookings and choose the visit. Pass opens
first. Open the ticket online before travelling and look for the saved confirmation. In airplane
mode, reopen it from Bookings. Reconnect and retry to refresh the visit. Only eligible demo
bookings offer the online Queue tab. The simulated token is separate from the entry pass.
Visit guide shows sourced crowd information, published tips, rules and facilities when available.
Check directions, Narad ji, the optional queue notification and large text on a physical phone.

## Run it on your phone (free, no store account)
1. Install **Expo Go** from the Play Store / App Store.
2. On a computer with this repository: `pnpm install`, then
   `cd apps/mobile && EXPO_PUBLIC_API_URL=https://api.<your-review-domain> EXPO_PUBLIC_WEB_URL=https://<your-review-domain> npx expo start --tunnel`
3. Scan the QR code shown in the terminal with the phone's camera (iPhone) or Expo Go (Android).

## Build installable files (free Expo account; no store fees)
`npx eas-cli@latest login`, then from `apps/mobile`:
- set the server once: `npx eas-cli env:create --name EXPO_PUBLIC_API_URL --value https://api.<domain> --environment preview`
  (and `EXPO_PUBLIC_WEB_URL` the same way);
- `npx eas-cli build --profile preview --platform android` → an `.apk` link you can install on Android phones.
- iPhone test builds need an Apple Developer account (paid) — **founder approval needed**.

Publishing to Google Play (one-time fee) or the App Store (yearly fee) costs money and needs the founder's
accounts, so it waits for explicit approval.

## How it is tested
- `pnpm --filter @mds/mobile typecheck`, `lint`, `test` (helpers).
- `pnpm --filter @mds/mobile bundle:native` compiles the real Android and iOS (Hermes) bundles.
- `pnpm build` also exports the app for the web; the E2E test `e2e/mobile-app-r2.spec.ts` runs the app's own
  screens at phone size against the real API: browse → sign in → book → QR pass → pass opens offline →
  Hindi → Tamil. Device-only behaviour (keychain storage, camera, push notifications) is checked on a phone
  before release; the push server side is covered by `push.int-test.ts`.

## Identifiers
App name *Mandir Darshan Seva*, scheme `mandirdarshan://`, bundle/package id `com.mandirdarshanseva.app`
(can change freely until the first store upload). Icon: the simple temple mark in `assets/` (replaceable).

## Phase 3 device checks

1. Hold two demo places. Review names and age groups, edit one and confirm that the timer keeps running.
2. Confirm once. Open the entry pass, enlarge it and use Android Back to return. Repeat in airplane mode.
3. Reconnect on the visit date and join the demo queue from My bookings. Switch to Pass. Call the group
   from the staff console and tap the call to open the separate demo code.
4. Background the app through the deadline. Reopen and check that the old call code stays hidden.

## Phase 4 device checks

1. Save two temples, close and reopen the app, then check Saved. Switch languages and remove one.
2. Save a real catalogue entry and check For you. Verify the explanation for each match.
   A demo favourite must never generate recommendations. Empty results are possible.
3. Check a temple with a linked upcoming festival. Compare the date, basis and source with the calendar.
4. From Saved, open the planner. Up to five published favourites are preselected. With more,
   choose up to five from the list. Set the number travelling and try extra rest.
5. Open the itinerary in Narad ji. Check the group and date, edit the draft and send it.
   Verify the same temples appear in the response. Check the phone in both themes with large text.

## Phase 5 device checks

1. Open Narad ji, choose a saved temple and ask about timings. Check the source and save or
   remove the temple from the answer. Try a typed draft while tapping a suggested question.
2. From a multi-stop plan, review the stops and group before sending. Try a follow-up, then
   Start again. Confirm the earlier itinerary no longer appears.
3. Under Voice & privacy, try spoken replies, stop playback and test microphone denial.
   Choose local answers, reopen and verify the preference. Local answers still require internet.
4. Check Android Back in the picker and settings, keyboard clearance with large text and the
   opening lines of a long answer. Check both themes and all four languages.

## Phase 6 device checks

1. Sign in and open the bell on Home or Alerts from Account. Check that browsing does not prompt
   for notification permission. Confirm a demo visit more than 31 minutes away.
2. Enable local reminders, select only 30 minutes before and save. Test denial and the link to
   phone settings. Allow notifications, then save again. Reopening should not duplicate alerts.
3. Test generic reminder text with the phone locked and tap the reminder to open the booking.
   Cancel a later booking, check the schedule count, then sign out and verify cleanup.
4. Save a temple with a linked upcoming festival. Enable festival reminders and save. Expect one
   combined reminder per date at 18:00 IST the previous day. Refresh online after changes.
5. Check that expired offers disappear and that an offline refresh offers retry. Phone scheduling
   needs a native build. Browser previews cover the agenda only. Android can delay delivery.
   Remote push, when configured, has separate controls and can also send a day-before reminder.

## Phase 7 release checklist

The public test APK uses test signing. Keep real bookings disabled without authorisation.
Use a demo account. No Play submission or paid service is part of this change.

1. On Android, check a cold start and warm return with and without connectivity. Inspect the
   adaptive icon and splash, TalkBack order, large text, system motion reduction and haptics.
   Repeat in each supported language and light and dark themes.
2. Confirm a demo visit, open the countdown and compare the time and temple on the pass.
   Test the Phase 6 notification checklist above, including locked-screen privacy and tap routing.
3. View four temples. Check the newest three on Home, clear them, then verify session changes
   clear history. Check saved recommendations exclude demos.
4. Save two temples, open Saved online, then save a route in Trip planner. Enable airplane mode
   and reopen. Verify timestamps, demo labels and route stops, with no cached slots or crowd claims.
   Check an already downloaded pass offline. Remove the saved route offline and restart.
5. Reconnect, retry, and verify cancellation, expiry, revoked access, sign-out and account deletion.
   On a shared phone remove saved routes and favourites separately. Never use a personal pass as
   a screenshot fixture.
6. Before store release, verify release signing and backup exclusions for credentials and passes,
   review the merged manifest and SDK permissions, complete privacy and data-safety disclosures,
   verify deletion and support links, finish native accessibility and security testing, capture
   store screenshots and obtain founder approval. Record device, OS, build and results.

### Phase 7 dependency and privacy review

The production dependency audit on 21 December found three moderate advisories in
`react-native-svg → css-select → css-what` (6.2.2), with no high or critical findings.
The app uses local SVG primitives for artwork and QR paths. No remote CSS or SVG markup
loader was found. Review the next compatible SVG package before release. Avoid forcing a
major selector engine upgrade underneath the current Expo SDK.

Authentication stays in native secure storage. Cached passes remain in app storage and are
cleared on account exit. Check device backup and restore behaviour before a public launch.
The route and favourites are shared on the device. History is session-only. Review the
microphone, camera and notification prompts against actual device behaviour.

## Phase 8 device checks

1. Sign in on two phones with different demo accounts. Open Family circle from Home
   or Account. Create a circle with a nickname. Under Members generate an invitation.
   Share privately or scan the QR from the other phone. Enter a nickname and join.
   Check that a third account cannot reuse the invitation.
2. Choose temples and dates in the planner and share the proposed route. The organiser
   sets the trip. Confirm Going and request extra rest. Check the party size and pace
   before opening the editable Narad draft. No bookings are made automatically.
3. Make a demo group booking and open Visits. Share the visit. Check the other phone
   sees the summary without credentials. Join the demo queue from My bookings and
   call from the staff console. Check the foreground alert, then stop sharing.
4. Enable reminders on a physical phone with a shared visit more than 31 minutes away.
   Check the private notification, tap routing and cancellation after online refresh.
   Refresh online after changes, especially when another person cancels a visit.
5. Under Check in, agree on a meeting point. Send, change and clear a status.
   Test the dialler with a trusted number without placing a real call. Try offline
   recovery, denied camera permission, transfer, departure and account deletion.
   Check large text and TalkBack in English, Hindi, Tamil and Telugu.
