# Mobile screen audit · Phase 1

Reviewed the 13 interactive Expo routes and two return routes against the prior home (0c2647ac71c4).
The walkthrough used a local Expo web export at 390 × 844 with synthetic demo content and network
failures. Screenshots show selected states. The native keyboard, text scaling, VoiceOver, TalkBack,
camera, payment provider and OS return links still need device testing.

| Route | Finding | Decision |
| --- | --- | --- |
| Home / Temples | With the hero image unavailable, a blank area dominated the opening screen. The first result's name was below the fold. Up to 50 crowd lookups began together. | Phase 1 replaces the remote hero with original vector artwork, groups search and shortcuts, and shows six compact results per batch. |
| My bookings | The dated list makes the next pass easy to identify, but returning visitors had to find it through a tab. | Link to the next eligible booking from Home. Keep offline passes under Bookings. |
| Booking detail | In the missing-pass state, the simulated queue appears before the pass error. | In Phase 2, distinguish the entry pass and demo queue token on the visit screen. |
| Book darshan | The numbered steps and hold action are clear. A long introduction pushes the controls down. | Check the names form with the keyboard and large type before adjusting spacing. |
| Temple detail | Published information, today's opening status and booking compete with the demo notice. | Preserve the demo notice and pinned action. Check long names and the tab row with larger text. |
| Trip planner | The plan starts with temple selection. The date row scrolls horizontally. | Test discoverability of further dates and returning to a saved itinerary. |
| Best time | Network failure offers an explicit retry. | Use this recovery pattern for the forecast. |
| Crowd forecast | Network failure leaves a message without an inline retry. | Add a retry in a follow-up. Preserve source, freshness and simulation labels. |
| Festivals | Month and year controls share the first screen with the calendar. | Check touch targets and month visibility on small phones. |
| Narad ji | Welcome suggestions are accessible above the composer. | Test dictation and keyboard overlap with long multilingual replies on devices. |
| Account | Language preferences are below family and staff tools for a staff account. | Phase 1 exposes the same language choice from Home, including push-language sync. |
| Sign in | The header and body repeat the title. The email-first flow is clear. | Check OTP autofill and error recovery on device. |
| Staff scanner | Offline list preparation and manual entry are prominent. | Verify camera permission denial and offline sync on a gate phone. |
| Auth return | A direct cold open falls back to Home. | Test warm and cold Google sign-in on device. |
| Payment return | A direct cold open falls back to Home. | Test payment sandbox return and reconciliation separately. Never infer success from the link. |

## Next checkpoint

Use a small Android device and an iPhone with larger text. Check a first-time visitor, a signed-in
family and an offline return to a saved pass. Then evaluate the proposed Darshan Day view. Keep
the queue restricted to eligible demo bookings. No real temple or store release is part of Phase 1.
