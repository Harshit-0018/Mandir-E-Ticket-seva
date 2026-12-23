# Temple directory review · Phase 9

The seed covers 100 real places and three demos. The 33 original records remain linked
to their previous evidence and translations. Supplemental government links establish
identity or locality, without certifying all earlier claims. The 67 new records each
have a tourism or government reference, a separate approximate coordinate reference,
and no native booking or live crowd claims. These are research records. No temple
endorsement is implied. Confirm daily access separately, particularly for heritage sites.

## Evidence and remaining review

- See [directory data](../apps/api/src/cli/directory-data.ts) for the new source pairs and
  [directory updates](../apps/api/src/cli/directory.ts) for all original references.
  English includes a short site-specific description. Hindi, Tamil and Telugu provide
  names and short location summaries, marked MACHINE. Locality names retain Latin text.
- Normal darshan windows follow [Omkareshwar](https://shriomkareshwar.org/Schedules.aspx)
  and [Pandharpur](https://vitthalrukminimandir.org/daily_schedule.php), excluding breaks.
  Check again before major festivals. Do not infer timings from aarti or meal hours.
- Facility evidence covers Deoghar, Somnath, Ambaji, Kashi, Vaishno Devi, Omkareshwar,
  Padmanabhaswamy and Vijayawada. Reconfirm on site before relying on accessibility services.
- Manually check Kamakhya, Sabarimala, Mahakaleshwar and Vaishno Devi redirects. Automated
  link checks were inconclusive. No redirect change without verified destinations.
- The [Nathdwara gateway photo](https://commons.wikimedia.org/wiki/File:Gateway_To_Temple,_Nathdwara.jpg)
  is 275 by 189, too small for the media contract. Keep the existing empty state until
  a suitable licensed photograph is available. Sheetla Mata in Gurugram also needs a positively identified photo.

## Visitor guidance

Phase 9C (ADR-077) adds sourced rail and airport options to 100 real profiles. Across the catalogue, 98 have credited photos, 50 have regular hours, 46 have festival highlights, 13 have facility lists, 10 have new visitor notes and four have separate aarti times. No change to booking authority.

See [travel and schedule sources](../apps/api/src/cli/visitor-data.ts) and [photo credits](../apps/api/src/cli/guide-photos.ts). Railway stations and airports are possible gateways. Some require substantial onward travel. Do not infer service availability, nearest distance or accessible transport. Festival names do not establish dates. Recheck holiday and seasonal exceptions directly with the temple. The 67 regional descriptions now include site-specific highlights on unchanged machine text.

## Publishing and quality control

Use the existing seed workflow, with no new jobs or external runtime calls. A working
draft is a reason to review a record manually. Never clear drafts to force a refresh.
After deployment, wait for background publication. Check the sitemap for the original 33 real slugs and page through 36 results including the three demos. Check that search
can reach later pages, all new records have both references, and none has a booking
action. Review new evidence before extending schedules or facility claims.
Use existing console revisions for corrections. Check hosting quotas before growth.

## Public directory visibility (ADR-078)

Directory visibility (ADR-078) keeps all 100 real profiles. The original 33 are public and the 67 Phase 9 additions start hidden. Three demos remain separate. In Console > Platform administration > Temples, a platform manager can show or hide one active real temple. Confirm the action and allow for cache refresh. Visibility changes do not grant booking authority.

Check all 100 profiles through the platform list. Public results initially include 33 real temples and three demos. Check each expansion URL for a 404. The coverage figures above describe the complete retained dataset.
