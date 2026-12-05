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
- **Account:** language (English/हिन्दी, follows the phone at first), sign out, **delete account in the app**
  (required by app stores), links to About/Privacy/Terms.

- **Temple staff (gate roles):** *Account → Scan passes at the gate*: camera or typed reference; online the
  server decides; **download today's list** (no names) and the app keeps checking passes when the network
  drops, queues the admissions and sends them when it returns (ADR-037).

- **Narad ji** tab: ask about any temple (typed, or with the keyboard microphone), adjustable large text,
  big buttons, answers read aloud (`expo-speech`), sources shown; "Ask Narad ji about this temple" on temple screens.
- **Festivals** tab: 2026–2028 calendar with date basis, crowd warning, temples and source.

Not in the app yet (later R2 step): push notifications (needs an Expo project id from the founder's free account).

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
  Hindi. Device-only behaviour (keychain storage, camera) is checked on a phone before release.

## Identifiers
App name *Mandir Darshan Seva*, scheme `mandirdarshan://`, bundle/package id `com.mandirdarshanseva.app`
(can change freely until the first store upload). Icon: the simple temple mark in `assets/` (replaceable).
