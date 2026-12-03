# Accessibility audit — M7 (2026-12-03)

Target: WCAG 2.2 AA on the core journeys (find a temple, read it, book, show the pass; temple staff: schedule, scan, crowd, reports). This records what is checked automatically on every change, what was checked once by hand, and what is still open.

## Checked automatically (CI, every pull request)
| Check | How | Where |
|---|---|---|
| axe-core rules for WCAG 2.0/2.1/2.2 A and AA | `expectAccessible()` in Playwright | every page of every E2E journey (M0–M7), English and Hindi, desktop and mobile size |
| Text contrast ≥ 4.5:1 for every text colour in light, dark and high-contrast themes | design-tokens unit tests | all tokens |
| Reflow at 320 px without sideways scrolling (1.4.10) | `performance-m7.spec.ts` | home, search, sign-in — English and Hindi |
| Keyboard: first Tab reaches "Skip to main content", Enter moves to the page (2.4.1, 2.1.1) | `performance-m7.spec.ts` | English and Hindi |
| Page language (3.1.1) and language of parts (3.1.2) | E2E asserts `<html lang="hi">` and `lang="en"` on English temple content inside Hindi pages | Hindi journey |
| Status messages announced (4.1.3) | `role="status"` / `aria-live` asserted through accessible-name queries | offline banner, booking timer, crowd updates, saved/deleted messages |
| Every form control has a visible label | Playwright `getByLabel` in every journey | all forms |

## Checked by hand in M7
- **Colour is never the only signal (1.4.1):** availability shows a word and a symbol (●, ◐, ○); crowd values show the data class in words; report crowd columns carry a text badge.
- **Target size (2.5.8):** navigation, chips and buttons are at least 44 × 44 CSS px (`min-h-11`/`min-h-12`).
- **Reduced motion:** loading skeletons stop pulsing with `prefers-reduced-motion`.
- **Dangerous actions are confirmed:** cancelling a booking (dialog) and deleting an account (type DELETE; button stays disabled until then).
- **Time limits (2.2.1):** the 10-minute booking hold shows a live countdown and the places can be held again after expiry.
- **Hindi rendering:** Devanagari uses the system Noto Sans/Serif Devanagari stack; no text is placed in images.

## Open items (not yet done)
- Screen-reader walkthroughs with NVDA (Windows) and TalkBack (Android) on a real device — needs a person; planned with the staging release (M8).
- Hindi strings were drafted by the engineering team; a native Hindi speaker should review tone and terms before public launch.
- Temple content is English-only; Hindi content needs the per-locale review workflow (ADR-024).
- The console is English-only.
