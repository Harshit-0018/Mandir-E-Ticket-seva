# Design System (v1 — "Warm & vibrant")

**Status:** v1 chosen by the founder on 2026-12-07 from three mockups (calm & premium, warm & vibrant, modern & minimal) and applied to the website and console; the app picks up the colours through the shared tokens.
**Last updated:** 2026-12-07

## v1 at a glance
- **Colours (light):** deep temple brown `brand` #3A1408 for the header, hero and footer bands with cream text (`onBrand` #FFF4E6, `onBrandMuted` #FFD9B0); saffron `accent` #F29A2E with brown text for highlights, the Narad ji band and secondary actions; `accentSoft` #FFE7CC tiles; cream page #FFF9F2, white cards; vermilion `primary` #B83D0B for main buttons (5.7:1 with white). Dark and high-contrast themes have matching values. Every text pairing is checked for WCAG AA in `tokens.test.ts`.
- **Type:** Baloo 2 headings (Baloo Thambi 2 for Tamil), Hind body (Latin + Devanagari), Noto Sans Tamil body for Tamil. Self-hosted through Fontsource (no third-party requests; each file loads only for the scripts on the page).
- **Shape:** rounded cards (`rounded-2xl`, soft warm `shadow-card`, `shadow-lift` on hover), `rounded-xl` buttons and inputs with 2 px borders, pill chips.
- **Pages:** brown band header and footer; home hero band with a temple outline, the search card overlapping it, "Browse by deity" tiles, a saffron Narad ji band; temple pages open with a brown hero card (name, deities as saffron pills, official-booking button in saffron).
- **Unchanged rules:** crowd colours always with words and a shape; provenance on every figure; touch targets ≥ 44–48 px.
- Mockups: the "Mandir Darshan Seva — three design directions" design canvas (temple page and phone booking flow in v1).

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
