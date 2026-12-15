# Design System (v2 — "Heritage")

**Status:** v2 chosen by the founder on 2026-12-10 from the Varanasi-sunset homepage reference. Implemented across the whole product in four parts (PRs #51, #55, #56, #57): website, mobile app and temple/platform console. Light theme re-sampled from the reference (warm peach-cream) on 2026-12-10; light/dark/match-device switch on the website. Console themes (ADR-057, 2026-12-15): warm charcoal dark (default) and warm ivory light, defined in `apps/console/src/lib/console-theme.ts` on top of the shared tokens; they change only neutrals and the accent (salmon #E5A595 on dark, terracotta #9C3D2D on ivory) and add a `sidebar` shade, keeping provenance, crowd-level and alert colours shared.
**Last updated:** 2026-12-12

## v2 at a glance
- **Colours (light):** warm peach-cream page `background` #F7EBDF, cream `surface` #FCF4EA (cards are cream, not white), `surfaceMuted` #F2E3D2, `border` #E4D0BA (sampled from the reference image on 2026-12-10, replacing the first, paler ivory); warm dark brown `text` #2A201B, `textMuted` #5C4A3F; deep maroon `primary` #862D27 (hover `primaryHover` #6E231E) for actions and links; antique brass `accent` #B18A54 **as a fill only** (rules, step numerals, markers; never text on light surfaces); peach `accentSoft` #F8E3CA for quiet bands; muted sage `sage` #6D795E (fill, white text) and `success` #4E5A41 (text) for positive states; dark earth `brand` #2B1D17 for the footer band. Dark and high-contrast themes have matching values. Every pairing is checked for WCAG AA in `tokens.test.ts` (74 tests).
- **Type:** Newsreader for headings (Noto Serif Devanagari / Noto Serif Tamil for Hindi and Tamil headings, slightly heavier, more line height); DM Sans for interface text (Hind for Hindi, Noto Sans Tamil for Tamil). All OFL-1.1, self-hosted with Fontsource on the web and `@expo-google-fonts` in the app (the app picks the script's files from its language). Baloo is gone from the website, app and console.
- **Shape:** corners 4–12 px (`rounded-sm` 4, `md` 6, `lg` 8, `xl` 10, `2xl`/`3xl` 12); the home search bar and avatars stay round. 1 px borders do the separating; shadows are quiet (`shadow-card`, `shadow-lift` for menus only). No gradients, glow or glass. Status labels are squared, used sparingly.
- **Layout:** `.container-page` (max 84 rem, 16/24/40 px gutters); `.eyebrow` (small caps label with a short brass rule) above section headings; sections vary (photo hero, tiles, side-by-side panel, parchment band, ruled lists) instead of one repeated card grid.
- **Header:** ivory, serif wordmark with a line temple mark; Temples · Trip planner · Festivals · Narad ji · My bookings (terracotta underline on the current page); "For temples" link, language menu, account menu, "Plan a visit". Below 1280 px the links move into a "Menu" panel; on phones the language and menu buttons show icons only.
- **Footer:** dark earth band, brand column and Explore / Your visits / About columns, then languages and photo-credit notes.
- **Home:** full-width Wikimedia Commons photograph of the Varanasi ghats ("Varanasi Munshi Ghat3.jpg", Marcin Białek, CC BY-SA 3.0, credited on the photo) with a solid parchment panel (eyebrow, serif headline, pill search); quick actions; three real temples with their own photos plus browse-by-state/deity links; terracotta crowd panel (one temple's fresh reading with data class, time, age and confidence; demo temples say "simulated, not a live reading"; an honest empty state otherwise); trip-planner band; festivals list beside a Narad ji panel; "What you can rely on"; "For temples".
- **Unchanged rules:** crowd colours always with words and a shape; provenance on every figure; touch targets ≥ 44–48 px; no fake ratings, reviews or user counts.

- **Shared building blocks (website):** `apps/web/src/lib/ui.ts` (fields, buttons, chips, panels, underlined tabs, segmented control), `PageIntro` (breadcrumb, eyebrow, serif title), `TempleMark` (line temple drawing for the wordmark, photo-less temples and empty states), `EmptyPanel`.
- **Console:** same tokens and fonts; operational layout — left sidebar on large screens (temple switcher, the temple's sections, platform sections, account), a Menu panel on small screens; page headers ruled off; data tables with small-caps headers, ruled rows, hover, tabular figures; scrollable tables are keyboard-focusable.
- **Labels:** small squared tags for data classes and states; prefer one quiet text line ("In 8 days · Expect very large crowds · Panchang date") to rows of pill badges.

### v1 (superseded)
"Warm & vibrant" (2026-12-07): deep temple brown bands, saffron accent, Baloo 2 headings, rounder shapes.

---

## 1. Principles
1. **Calm over loud.** Generous whitespace, restrained colour, no flashing urgency except genuine safety notices.
2. **Respectful and inclusive.** Multi-faith/multi-tradition neutral visual language; no single sect's iconography as brand chrome; temple imagery carries the devotional feeling, licensed and credited.
3. **Honest by design.** Data provenance badges (Observed / Estimated / Historical / Forecast / Simulated) are first-class components with consistent shape, colour, icon and text — never colour alone.
4. **Legible for everyone.** Base type 16–18 px, scalable to 200%; high-contrast theme; touch targets ≥ 48 px; Devanagari and regional scripts tested, not afterthoughts.
5. **Fast on slow networks.** System fonts fallback, subset web fonts, responsive images with explicit dimensions, skeletons over spinners.
6. **One system, three surfaces.** Shared tokens across web, console and mobile; console is denser but recognisably the same family.

## 2. Initial direction (to be validated with mood boards in Stage 7)
- **Palette idea:** warm neutrals (sandstone/ivory) as base; a deep saffron-to-vermilion accent used sparingly for primary actions; deep indigo/teal for information; semantic colours for crowd levels chosen for colour-blind safety (validated with simulators) and always paired with labels/icons.
- **Typography:** a humanist sans with full Indic coverage (e.g., Noto Sans + Noto Sans Devanagari, or Mukta/Hind as alternatives) for UI; an optional serif for temple names/headings on the public site.
- **Iconography:** single open-source line icon set (e.g., Lucide) plus a small custom set (darshan, queue, gate, footwear stand, prasad counter).
- **Motion:** 150–250 ms ease-out; respects `prefers-reduced-motion`.

## 3. Token architecture
`packages/design-tokens` → JSON source → generated outputs: CSS custom properties (light/dark/high-contrast), Tailwind v4 theme, React Native theme object. Categories: color (semantic, not raw), typography (scale + line heights per script), spacing (4-pt), radius, elevation, motion, z-index, breakpoints.

## 4. Key components (R1)
Provenance badge · Crowd level meter · Wait-time range · Slot picker (date strip + slot grid with crowd hints) · Hold countdown · Attendee editor · QR pass card · Scanner result screen (full-screen states) · Temple card · Fact block with source footer · Announcement banner · Empty/error/offline states · Console data table · Console form patterns · Confirmation dialog for destructive/safety actions.

## 5. Accessibility checklist (applies to all components)
Keyboard operable, visible focus, ARIA only where semantics insufficient, labels for icons, colour contrast ≥ 4.5:1 text / 3:1 UI, no information by colour alone, error messages linked to fields, live regions for countdowns/scan results, tested with TalkBack/VoiceOver (mobile) and NVDA (web).
